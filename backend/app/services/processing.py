"""Document processing orchestration.

Three stages so large PDFs can be spread across workers:
  1. start_processing: open the file, store digital text, list pages that need OCR (in batches)
  2. ocr_pages:        OCR one batch of pages (many batches run in parallel)
  3. finalize:         split into invoices, extract, validate, detect duplicates, embed for search
Every stage is idempotent, so a job can be retried or re-run safely."""
import logging
import time
import traceback
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from sqlalchemy import delete, select, update

from app.config import get_settings
from app.db import session_scope
from app.models import (
    DocStatus, Document, Invoice, InvoiceStatus, LineItem, Page, ProcessingEvent, TextChunk, ValidationIssue,
)
from app.pipeline import ocr as ocr_mod
from app.pipeline.embed import chunk_text, embed_texts
from app.pipeline.errors import PipelineError, TransientError, safe_reason
from app.pipeline.extract import ExtractedInvoice, extract_invoice, from_spreadsheet
from app.pipeline.normalize import supplier_key
from app.pipeline.pdf import is_scanned, open_pdf, page_text, render_page
from app.pipeline.segment import segment_pages
from app.pipeline.spreadsheet import map_invoices, read_spreadsheet, sheet_to_text
from app.pipeline.validate import needs_review, validate_invoice

log = logging.getLogger(__name__)
SPREADSHEET_TYPES = {"xlsx", "xls", "csv"}
LLM_CONCURRENCY = 4


def log_event(db, doc_id: str, step: str, status: str, message: str | None = None,
              duration_ms: int | None = None, attempt: int = 1) -> None:
    db.add(ProcessingEvent(document_id=doc_id, step=step, status=status, message=message,
                           duration_ms=duration_ms, attempt=attempt))


def _set_progress(db, doc_id: str, progress: float) -> None:
    db.execute(update(Document).where(Document.id == doc_id).values(progress=round(min(progress, 100.0), 1)))


def fail_document(doc_id: str, exc: BaseException, step: str) -> None:
    msg = safe_reason(exc)
    log.warning("Document %s failed at %s: %s", doc_id, step, msg)
    with session_scope() as db:
        doc = db.get(Document, doc_id)
        if doc is None:
            return
        doc.status = DocStatus.failed.value
        doc.error = f"{step}: {msg}"
        detail = msg if isinstance(exc, (PipelineError, TransientError)) else \
            msg + "\n" + "".join(traceback.format_exception_only(type(exc), exc)).strip()
        log_event(db, doc_id, step, "failed", detail, attempt=doc.attempts)


def reset_document(db, doc: Document) -> None:
    """Clear previous results so the document can be processed again."""
    db.execute(delete(Invoice).where(Invoice.document_id == doc.id))
    db.execute(delete(Page).where(Page.document_id == doc.id))
    db.execute(delete(TextChunk).where(TextChunk.document_id == doc.id))
    doc.status = DocStatus.queued.value
    doc.progress = 0.0
    doc.pages_done = 0
    doc.error = None
    doc.processing_ms = None


# ---------------- stage 1 ----------------
def start_processing(doc_id: str) -> list[list[int]] | None:
    """Returns batches of page numbers that need OCR ([] if none), or None if the document failed."""
    settings = get_settings()
    t0 = time.perf_counter()
    try:
        with session_scope() as db:
            doc = db.get(Document, doc_id)
            if doc is None:
                return None
            doc.attempts += 1
            doc.status = DocStatus.processing.value
            doc.error = None
            doc.updated_at = datetime.now(timezone.utc)
            db.execute(delete(Page).where(Page.document_id == doc_id))
            log_event(db, doc_id, "ingest", "started", f"{doc.file_type} file, {doc.size_bytes} bytes",
                      attempt=doc.attempts)
            file_type, path = doc.file_type, doc.stored_path

        need_ocr: list[int] = []
        pages: list[Page] = []
        if file_type == "pdf":
            pdf = open_pdf(path)
            for i in range(pdf.page_count):
                text = page_text(pdf, i)
                scanned = is_scanned(text)
                pages.append(Page(document_id=doc_id, page_number=i + 1, method="text" if not scanned else "pending",
                                  text="" if scanned else text, needs_ocr=scanned))
                if scanned:
                    need_ocr.append(i + 1)
            count = pdf.page_count
            pdf.close()
        elif file_type == "image":
            frames = ocr_mod.load_image_frames(path)
            count = len(frames)
            for i in range(count):
                pages.append(Page(document_id=doc_id, page_number=i + 1, method="pending", text="", needs_ocr=True))
                need_ocr.append(i + 1)
        elif file_type in SPREADSHEET_TYPES:
            sheets = read_spreadsheet(path, file_type)
            count = len(sheets)
            for i, sh in enumerate(sheets, start=1):
                pages.append(Page(document_id=doc_id, page_number=i, sheet_name=sh.name, method="spreadsheet",
                                  text=sheet_to_text(sh)))
        else:
            raise PipelineError(f"Unsupported file type {file_type}")

        with session_scope() as db:
            db.add_all(pages)
            doc = db.get(Document, doc_id)
            doc.page_count = count
            doc.pages_done = count - len(need_ocr)
            doc.progress = 5 + 65 * doc.pages_done / max(count, 1)
            ms = int((time.perf_counter() - t0) * 1000)
            log_event(db, doc_id, "ingest", "succeeded",
                      f"{count} page(s)/sheet(s); {len(need_ocr)} need OCR", ms, attempt=doc.attempts)
        size = settings.page_batch_size
        return [need_ocr[i:i + size] for i in range(0, len(need_ocr), size)]
    except Exception as exc:
        fail_document(doc_id, exc, "ingest")
        return None


# ---------------- stage 2 ----------------
def ocr_pages(doc_id: str, page_numbers: list[int]) -> None:
    """OCR a batch of pages. A page that fails is recorded as failed; the batch carries on."""
    t0 = time.perf_counter()
    with session_scope() as db:
        doc = db.get(Document, doc_id)
        if doc is None:
            return
        file_type, path = doc.file_type, doc.stored_path

    frames = ocr_mod.load_image_frames(path) if file_type == "image" else None
    pdf = open_pdf(path) if file_type == "pdf" else None
    results: dict[int, tuple[str, float | None, str]] = {}
    failures = 0
    for n in page_numbers:
        try:
            image = frames[n - 1] if frames is not None else render_page(pdf, n - 1)
            r = ocr_mod.ocr_image(image)
            results[n] = (r.text, r.confidence, r.method)
        except Exception as exc:
            failures += 1
            log.warning("OCR failed for %s page %s: %s", doc_id, n, exc)
            results[n] = ("", None, "failed")
    if pdf is not None:
        pdf.close()

    with session_scope() as db:
        for n, (text, conf, method) in results.items():
            db.execute(update(Page).where(Page.document_id == doc_id, Page.page_number == n)
                       .values(text=text, ocr_confidence=conf, method=method))
        db.execute(update(Document).where(Document.id == doc_id)
                   .values(pages_done=Document.pages_done + len(page_numbers)))
        doc = db.get(Document, doc_id)
        db.refresh(doc)
        _set_progress(db, doc_id, 5 + 65 * doc.pages_done / max(doc.page_count or 1, 1))
        methods = {m for _, _, m in results.values()}
        log_event(db, doc_id, "ocr", "succeeded" if failures == 0 else "failed",
                  f"pages {page_numbers[0]}-{page_numbers[-1]} via {', '.join(sorted(methods))}"
                  + (f"; {failures} page(s) failed" if failures else ""),
                  int((time.perf_counter() - t0) * 1000), attempt=doc.attempts)


# ---------------- stage 3 ----------------
def _extract_all(doc: Document, pages: list[Page]) -> list[tuple[ExtractedInvoice, int, int, str | None]]:
    items: list[tuple[ExtractedInvoice, int, int, str | None]] = []
    if doc.file_type in SPREADSHEET_TYPES:
        sheets = read_spreadsheet(doc.stored_path, doc.file_type)
        # A workbook often has a header sheet (one row per invoice) and a line-item sheet keyed by
        # invoice number: rows with the same number across sheets are one invoice.
        merged: dict[str, tuple] = {}
        order: list[str] = []
        texts: dict[str, list[str]] = {}
        for i, sh in enumerate(sheets, start=1):
            text = sheet_to_text(sh)
            mapped = map_invoices(sh)
            if not mapped:
                ex = extract_invoice(text)
                if ex is not None:
                    items.append((ex, i, i, sh.name))
                continue
            for m in mapped:
                key = str(m.fields.get("invoice_number")).strip().upper()
                if key not in merged:
                    merged[key] = (m, i, i, sh.name)
                    order.append(key)
                    texts[key] = [text]
                    continue
                base, p0, _, names = merged[key]
                for f, v in m.fields.items():
                    if not base.fields.get(f) and v:
                        base.fields[f] = v
                if not base.line_items and m.line_items:
                    base.line_items = m.line_items
                base.source_rows.extend(m.source_rows)
                merged[key] = (base, p0, i, names if sh.name in names else f"{names}, {sh.name}")
                texts[key].append(text)
        for key in order:
            m, p0, p1, names = merged[key]
            items.append((from_spreadsheet(m, "\n".join(texts[key])), p0, p1, names))
        return items

    segments = segment_pages([(p.page_number, p.text) for p in pages if p.text.strip()])
    if not segments:
        return items
    with ThreadPoolExecutor(max_workers=LLM_CONCURRENCY) as pool:
        results = list(pool.map(lambda s: extract_invoice(s.text), segments))
    for seg, ex in zip(segments, results):
        if ex is not None:
            items.append((ex, seg.page_start, seg.page_end, None))
    return items


def finalize(doc_id: str) -> None:
    t0 = time.perf_counter()
    try:
        with session_scope() as db:
            doc = db.get(Document, doc_id)
            if doc is None or doc.status == DocStatus.failed.value:
                return
            pages = list(db.scalars(select(Page).where(Page.document_id == doc_id).order_by(Page.page_number)))
            failed_pages = [p.page_number for p in pages if p.method == "failed"]
            if pages and len(failed_pages) == len(pages):
                raise PipelineError("Text could not be read from any page (OCR failed)")
            log_event(db, doc_id, "extract", "started", attempt=doc.attempts)
            _set_progress(db, doc_id, 72)
            doc_snapshot = Document(id=doc.id, file_type=doc.file_type, stored_path=doc.stored_path)
            duplicate_of = doc.duplicate_of_id
            attempt = doc.attempts

        extracted = _extract_all(doc_snapshot, pages)

        with session_scope() as db:
            db.execute(delete(Invoice).where(Invoice.document_id == doc_id))
            any_review = False
            batch_keys: dict[tuple[str, str], int] = {}
            for idx, (ex, p0, p1, sheet) in enumerate(extracted):
                issues = [dict(f) for f in ex.flags]
                issues += [i.as_dict() for i in validate_invoice(ex.values, ex.line_items, ex.confidence)]
                issues += duplicate_issues(db, doc_id, ex.values.get("invoice_number"),
                                           ex.values.get("supplier_name"), batch_keys, idx)
                if duplicate_of:
                    issues.append({"code": "DUPLICATE_FILE", "field": None, "severity": "error",
                                   "message": f"The same file was already uploaded (document {duplicate_of})"})
                review = needs_review(issues)
                any_review |= review
                inv = Invoice(document_id=doc_id, invoice_index=idx, page_start=p0, page_end=p1, sheet_name=sheet,
                              extraction_method=ex.method, field_confidence=ex.confidence, evidence=ex.evidence,
                              raw_values=ex.raw_values,
                              status=InvoiceStatus.needs_review.value if review else InvoiceStatus.ok.value,
                              **{k: ex.values.get(k) for k in ("invoice_number", "invoice_date", "supplier_name",
                                                               "customer_name", "subtotal", "tax", "total",
                                                               "currency")})
                inv.line_items = [LineItem(position=li["position"], description=li.get("description"),
                                           quantity=li.get("quantity"), unit_price=li.get("unit_price"),
                                           amount=li.get("amount")) for li in ex.line_items]
                inv.issues = [ValidationIssue(**i) for i in issues]
                db.add(inv)
            n_issues = sum(len(ex.flags) for ex, *_ in extracted)
            log_event(db, doc_id, "extract", "succeeded",
                      f"{len(extracted)} invoice(s) extracted; {n_issues} extraction flag(s)",
                      int((time.perf_counter() - t0) * 1000), attempt=attempt)
            _set_progress(db, doc_id, 88)

        t1 = time.perf_counter()
        _index_for_search(doc_id, pages)

        with session_scope() as db:
            doc = db.get(Document, doc_id)
            log_event(db, doc_id, "index", "succeeded", None, int((time.perf_counter() - t1) * 1000), attempt=attempt)
            if not extracted:
                doc.status = DocStatus.needs_review.value
                doc.error = "No invoice data found in this document"
            else:
                doc.status = DocStatus.needs_review.value if any_review else DocStatus.completed.value
            if failed_pages:
                log_event(db, doc_id, "ocr", "info", f"Unreadable page(s): {failed_pages}", attempt=attempt)
            doc.progress = 100.0
            created = doc.created_at if doc.created_at.tzinfo else doc.created_at.replace(tzinfo=timezone.utc)
            doc.processing_ms = int((datetime.now(timezone.utc) - created).total_seconds() * 1000)
            log_event(db, doc_id, "complete", "succeeded", f"status={doc.status}", attempt=attempt)
    except TransientError:
        raise  # let the worker retry
    except Exception as exc:
        fail_document(doc_id, exc, "extract")


def duplicate_issues(db, doc_id: str, number: str | None, supplier_name: str | None,
                     batch_keys: dict | None = None, idx: int = 0) -> list[dict]:
    """DUPLICATE_INVOICE when the same supplier + invoice number exists in another document
    (or twice in this one, tracked through batch_keys)."""
    if not number:
        return []
    skey = supplier_key(supplier_name)
    out = []
    key = (number, skey)
    if batch_keys is not None:
        if key in batch_keys:
            out.append({"code": "DUPLICATE_INVOICE", "field": "invoice_number", "severity": "error",
                        "message": f"Invoice {number} appears more than once in this document"})
        batch_keys[key] = idx
    others = db.scalars(select(Invoice).where(Invoice.invoice_number == number, Invoice.document_id != doc_id))
    for other in others:
        if supplier_key(other.supplier_name) == skey:
            out.append({"code": "DUPLICATE_INVOICE", "field": "invoice_number", "severity": "error",
                        "message": f"Invoice {number} from this supplier was already processed "
                                   f"(document {other.document_id})"})
            break
    return out


def _index_for_search(doc_id: str, pages: list[Page]) -> None:
    rows = []
    for p in pages:
        for ci, chunk in enumerate(chunk_text(p.text)):
            rows.append((p.page_number, ci, chunk))
    vectors, model = embed_texts([r[2] for r in rows]) if rows else ([], None)
    with session_scope() as db:
        db.execute(delete(TextChunk).where(TextChunk.document_id == doc_id))
        db.add_all(TextChunk(document_id=doc_id, page_number=pn, chunk_index=ci, content=c, embedding=v,
                             embedding_model=model) for (pn, ci, c), v in zip(rows, vectors))


# ---------------- inline runner ----------------
def process_document_inline(doc_id: str) -> None:
    """Run all stages in this process (tests, evaluation, CELERY_EAGER mode)."""
    batches = start_processing(doc_id)
    if batches is None:
        return
    for b in batches:
        try:
            ocr_pages(doc_id, b)
        except Exception as exc:
            fail_document(doc_id, exc, "ocr")
            return
    try:
        finalize(doc_id)
    except TransientError as exc:
        fail_document(doc_id, exc, "extract")
