"""Celery task wiring: process -> parallel OCR batches (chord) -> finalize, run eagerly."""
import hashlib

from app.config import get_settings
from app.db import session_scope
from app.models import Document
from app.pipeline import ocr
from evaluation import synth
from tests.conftest import llm_response_for


def test_celery_chord_pipeline(monkeypatch, use_llm, tmp, rng, fake):
    import app.worker as worker

    inv = next(i for i in (synth.make_invoice(rng, fake, n) for n in range(50)) if len(i.line_items) >= 2)
    pages = synth.pdf_to_scans(synth.render_pdf(inv, two_pages=True), rng)
    path = tmp / "scan.tiff"
    synth.save_scan(pages, path, "tiff")

    monkeypatch.setattr(ocr, "tesseract_available", lambda: False)
    monkeypatch.setattr(get_settings(), "page_batch_size", 1)  # 2 pages -> 2 parallel OCR tasks
    page_text = f"INVOICE Invoice No: {inv.invoice_number}\nTotal {synth.fmt_money(inv.total, inv.number_format)}"
    use_llm(responses=[llm_response_for(inv)], vision=page_text)
    worker.celery_app.conf.task_always_eager = True

    data = path.read_bytes()
    with session_scope() as db:
        doc = Document(filename="scan.tiff", stored_path=str(path), file_type="image", mime_type="image/tiff",
                       size_bytes=len(data), sha256=hashlib.sha256(data).hexdigest())
        db.add(doc)
        db.flush()
        doc_id = doc.id

    worker.process_document_task.delay(doc_id)

    with session_scope() as db:
        doc = db.get(Document, doc_id)
        assert doc.page_count == 2 and doc.pages_done == 2 and doc.progress == 100
        assert [p.method for p in doc.pages] == ["vision", "vision"]
        ocr_events = [e for e in doc.events if e.step == "ocr"]
        assert len(ocr_events) == 2  # one per batch
        assert doc.invoices and doc.invoices[0].invoice_number == inv.invoice_number
