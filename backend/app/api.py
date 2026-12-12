"""REST API routes."""
import hashlib
import re
from decimal import Decimal
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.db import get_db
from app.models import (
    CrossVerification, DocStatus, Document, Invoice, InvoiceStatus, Page, ValidationIssue,
)
from app.pipeline.crossverify import cross_verify
from app.pipeline.detect import detect_file_kind
from app.pipeline.errors import PipelineError
from app.schemas import (
    CrossVerifyIn, CrossVerifyOut, DocumentDetail, DocumentList, DocumentOut, InvoiceCorrection, InvoiceOut,
    PageOut, ResultsOut, SearchResponse, StatsOut, UploadResult,
)
from app.security import require_api_key
from app.services import processing
from app.services.review import apply_correction
from app.services.search import Filters, search

router = APIRouter(prefix="/api", dependencies=[Depends(require_api_key)])
CHUNK = 1024 * 1024


def enqueue(doc_id: str, background: BackgroundTasks) -> None:
    if get_settings().celery_eager:
        background.add_task(processing.process_document_inline, doc_id)
    else:
        from app.worker import process_document_task

        process_document_task.delay(doc_id)


def _safe_name(name: str) -> str:
    name = Path(name or "upload").name
    return re.sub(r"[^\w.\- ()]", "_", name)[:255] or "upload"


def _doc_out(db: Session, doc: Document, detail: bool = False) -> DocumentOut:
    inv_count = db.scalar(select(func.count()).select_from(Invoice).where(Invoice.document_id == doc.id)) or 0
    issue_count = db.scalar(select(func.count()).select_from(ValidationIssue).join(Invoice)
                            .where(Invoice.document_id == doc.id)) or 0
    cls = DocumentDetail if detail else DocumentOut
    out = cls.model_validate(doc)
    out.invoice_count, out.issue_count = inv_count, issue_count
    return out


def _get_doc(db: Session, doc_id: str) -> Document:
    doc = db.get(Document, doc_id)
    if doc is None:
        raise HTTPException(404, "Document not found")
    return doc


# ---------------- documents ----------------
@router.post("/documents", response_model=list[UploadResult], status_code=status.HTTP_202_ACCEPTED,
             summary="Upload one or more documents for processing")
async def upload_documents(background: BackgroundTasks, files: list[UploadFile] = File(...),
                           db: Session = Depends(get_db)):
    s = get_settings()
    if len(files) > s.max_files_per_upload:
        raise HTTPException(413, f"At most {s.max_files_per_upload} files per upload")
    limit = s.max_upload_mb * 1024 * 1024
    results: list[UploadResult] = []
    queued: list[str] = []
    for f in files:
        name = _safe_name(f.filename or "upload")
        buf = bytearray()
        too_big = False
        while chunk := await f.read(CHUNK):
            buf.extend(chunk)
            if len(buf) > limit:
                too_big = True
                break
        if too_big:
            results.append(UploadResult(filename=name, accepted=False, error=f"File exceeds {s.max_upload_mb} MB"))
            continue
        data = bytes(buf)
        try:
            kind = detect_file_kind(data, name)
        except PipelineError as exc:
            results.append(UploadResult(filename=name, accepted=False, error=str(exc)))
            continue
        sha = hashlib.sha256(data).hexdigest()
        dup = db.scalar(select(Document.id).where(Document.sha256 == sha).order_by(Document.created_at).limit(1))
        doc = Document(filename=name, stored_path="", file_type=kind.file_type, mime_type=kind.mime_type,
                       size_bytes=len(data), sha256=sha, duplicate_of_id=dup)
        db.add(doc)
        db.flush()
        path = s.storage_dir / f"{doc.id}{kind.extension}"
        path.write_bytes(data)
        doc.stored_path = str(path)
        processing.log_event(db, doc.id, "upload", "succeeded",
                             f"{kind.file_type}, {len(data)} bytes" + (f"; duplicate of {dup}" if dup else ""))
        results.append(UploadResult(filename=name, accepted=True, document_id=doc.id, file_type=kind.file_type,
                                    duplicate_of_id=dup))
        queued.append(doc.id)
    db.commit()
    for doc_id in queued:
        enqueue(doc_id, background)
    if not queued:
        raise HTTPException(400, detail=[r.model_dump() for r in results])
    return results


@router.get("/documents", response_model=DocumentList, summary="List documents with filters")
def list_documents(status_: str | None = Query(None, alias="status"), file_type: str | None = None,
                   q: str | None = Query(None, description="filename contains"),
                   limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0),
                   db: Session = Depends(get_db)):
    stmt = select(Document)
    if status_:
        stmt = stmt.where(Document.status == status_)
    if file_type:
        stmt = stmt.where(Document.file_type == file_type)
    if q:
        stmt = stmt.where(Document.filename.ilike(f"%{q}%"))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    docs = db.scalars(stmt.order_by(Document.created_at.desc()).limit(limit).offset(offset)).all()
    return DocumentList(items=[_doc_out(db, d) for d in docs], total=total)


@router.get("/documents/{doc_id}", response_model=DocumentDetail, summary="Processing status and history")
def get_document(doc_id: str, db: Session = Depends(get_db)):
    return _doc_out(db, _get_doc(db, doc_id), detail=True)


@router.get("/documents/{doc_id}/results", response_model=ResultsOut, summary="Extracted invoices")
def get_results(doc_id: str, db: Session = Depends(get_db)):
    doc = _get_doc(db, doc_id)
    invoices = db.scalars(select(Invoice).where(Invoice.document_id == doc_id)
                          .options(selectinload(Invoice.line_items), selectinload(Invoice.issues),
                                   selectinload(Invoice.corrections))
                          .order_by(Invoice.invoice_index)).all()
    return ResultsOut(document=_doc_out(db, doc), invoices=[InvoiceOut.model_validate(i) for i in invoices])


@router.get("/documents/{doc_id}/pages", response_model=list[PageOut], summary="Extracted text per page/sheet")
def get_pages(doc_id: str, db: Session = Depends(get_db)):
    _get_doc(db, doc_id)
    return db.scalars(select(Page).where(Page.document_id == doc_id).order_by(Page.page_number)).all()


@router.get("/documents/{doc_id}/file", summary="Download the original file")
def get_file(doc_id: str, db: Session = Depends(get_db)):
    doc = _get_doc(db, doc_id)
    path = Path(doc.stored_path)
    if not path.exists():
        raise HTTPException(404, "File missing from storage")
    return FileResponse(path, media_type=doc.mime_type, filename=doc.filename, content_disposition_type="inline")


@router.post("/documents/{doc_id}/reprocess", response_model=DocumentOut, status_code=202,
             summary="Re-run processing (e.g. after a failure)")
def reprocess(doc_id: str, background: BackgroundTasks, db: Session = Depends(get_db)):
    doc = _get_doc(db, doc_id)
    if doc.status in (DocStatus.queued.value, DocStatus.processing.value) and doc.progress < 100:
        raise HTTPException(409, "Document is already being processed")
    processing.reset_document(db, doc)
    processing.log_event(db, doc.id, "reprocess", "info", "Reprocessing requested")
    db.commit()
    enqueue(doc.id, background)
    return _doc_out(db, doc)


@router.post("/jobs/reprocess-failed", response_model=list[str], status_code=202,
             summary="Re-queue every failed document")
def reprocess_failed(background: BackgroundTasks, db: Session = Depends(get_db)):
    docs = db.scalars(select(Document).where(Document.status == DocStatus.failed.value)).all()
    for doc in docs:
        processing.reset_document(db, doc)
        processing.log_event(db, doc.id, "reprocess", "info", "Bulk reprocess of failed jobs")
    db.commit()
    for doc in docs:
        enqueue(doc.id, background)
    return [d.id for d in docs]


# ---------------- invoices ----------------
@router.get("/invoices/{invoice_id}", response_model=InvoiceOut)
def get_invoice(invoice_id: str, db: Session = Depends(get_db)):
    inv = db.get(Invoice, invoice_id)
    if inv is None:
        raise HTTPException(404, "Invoice not found")
    return inv


@router.patch("/invoices/{invoice_id}", response_model=InvoiceOut, summary="Manual correction / approval")
def correct_invoice(invoice_id: str, body: InvoiceCorrection, db: Session = Depends(get_db)):
    inv = db.get(Invoice, invoice_id)
    if inv is None:
        raise HTTPException(404, "Invoice not found")
    apply_correction(db, inv, body)
    db.commit()
    db.refresh(inv)
    return inv


# ---------------- search ----------------
@router.get("/search", response_model=SearchResponse, summary="Keyword, semantic or hybrid search")
def search_documents(q: str | None = None, mode: str = Query("hybrid", pattern="^(keyword|semantic|hybrid)$"),
                     supplier: str | None = None, customer: str | None = None, status_: str | None = Query(
                         None, alias="status"), currency: str | None = None, file_type: str | None = None,
                     date_from: str | None = None, date_to: str | None = None,
                     min_total: Decimal | None = None, max_total: Decimal | None = None,
                     limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0),
                     db: Session = Depends(get_db)):
    filters = Filters(supplier=supplier, customer=customer, status=status_, currency=currency, file_type=file_type,
                      date_from=date_from, date_to=date_to, min_total=min_total, max_total=max_total)
    hits, total, model = search(db, q, mode, filters, limit, offset)
    return SearchResponse(query=q, mode=mode, embedding_model=model, total=total, items=hits)


# ---------------- cross verification ----------------
def _invoice_dicts(db: Session, doc_id: str) -> list[dict]:
    invs = db.scalars(select(Invoice).where(Invoice.document_id == doc_id)
                      .options(selectinload(Invoice.line_items))).all()
    return [{"id": i.id, "invoice_number": i.invoice_number, "invoice_date": i.invoice_date,
             "supplier_name": i.supplier_name, "customer_name": i.customer_name, "subtotal": i.subtotal,
             "tax": i.tax, "total": i.total, "currency": i.currency,
             "line_items": [{"description": li.description, "quantity": li.quantity, "unit_price": li.unit_price,
                             "amount": li.amount} for li in i.line_items]} for i in invs]


@router.post("/cross-verify", response_model=CrossVerifyOut, summary="Compare two processed documents")
def cross_verify_documents(body: CrossVerifyIn, db: Session = Depends(get_db)):
    left, right = _get_doc(db, body.left_document_id), _get_doc(db, body.right_document_id)
    for d in (left, right):
        if d.status not in (DocStatus.completed.value, DocStatus.needs_review.value):
            raise HTTPException(409, f"Document {d.filename} is not processed yet (status {d.status})")
    result = cross_verify(_invoice_dicts(db, left.id), _invoice_dicts(db, right.id))
    cv = CrossVerification(left_document_id=left.id, right_document_id=right.id, status=result["status"],
                           summary=result["summary"], result=result)
    db.add(cv)
    db.commit()
    return CrossVerifyOut.model_validate(cv, from_attributes=True)


@router.get("/cross-verify", response_model=list[CrossVerifyOut], summary="Previous cross-verifications")
def list_cross_verifications(limit: int = Query(20, ge=1, le=100), db: Session = Depends(get_db)):
    rows = db.scalars(select(CrossVerification).order_by(CrossVerification.created_at.desc()).limit(limit)).all()
    return [CrossVerifyOut.model_validate(r, from_attributes=True) for r in rows]


# ---------------- stats ----------------
@router.get("/stats", response_model=StatsOut)
def stats(db: Session = Depends(get_db)):
    by_status = dict(db.execute(select(Document.status, func.count()).group_by(Document.status)).all())
    by_type = dict(db.execute(select(Document.file_type, func.count()).group_by(Document.file_type)).all())
    return StatsOut(
        documents=sum(by_status.values()), by_status=by_status, by_type=by_type,
        invoices=db.scalar(select(func.count()).select_from(Invoice)) or 0,
        invoices_needing_review=db.scalar(select(func.count()).select_from(Invoice)
                                          .where(Invoice.status == InvoiceStatus.needs_review.value)) or 0,
        open_issues=db.scalar(select(func.count()).select_from(ValidationIssue).join(Invoice)
                              .where(Invoice.status == InvoiceStatus.needs_review.value)) or 0,
        avg_processing_ms=db.scalar(select(func.avg(Document.processing_ms))
                                    .where(Document.processing_ms.is_not(None))),
    )
