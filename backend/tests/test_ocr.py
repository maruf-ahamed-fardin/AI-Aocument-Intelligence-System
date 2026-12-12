"""OCR: image loading (incl. multi-page TIFF), preprocessing/deskew, Tesseract, vision fallback."""
import numpy as np
import pytest
from PIL import Image

from app.pipeline import ocr
from app.pipeline.errors import CorruptedFileError
from evaluation import synth


def _scan(invoice, rng, level="medium"):
    return synth.pdf_to_scans(synth.render_pdf(invoice), rng, level=level)


def test_multipage_tiff_frames(tmp, rng, fake):
    inv = next(i for i in (synth.make_invoice(rng, fake, n) for n in range(50)) if len(i.line_items) >= 2)
    pages = synth.pdf_to_scans(synth.render_pdf(inv, two_pages=True), rng)
    synth.save_scan(pages, tmp / "scan.tiff", "tiff")
    frames = ocr.load_image_frames(tmp / "scan.tiff")
    assert len(frames) == len(pages) == 2
    assert frames[0].ndim == 3


def test_corrupted_image_rejected(tmp):
    (tmp / "bad.png").write_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 50)
    with pytest.raises(CorruptedFileError):
        ocr.load_image_frames(tmp / "bad.png")


def test_deskew_recovers_rotation(invoice, rng):
    page = np.array(synth.pdf_to_scans(synth.render_pdf(invoice), rng, level="light")[0])
    rotated = np.array(Image.fromarray(page).rotate(4, expand=True, fillcolor=255))
    assert abs(ocr.estimate_skew(rotated)) > 2.5
    assert abs(ocr.estimate_skew(ocr.deskew(rotated))) < 1.0


def test_preprocess_output_is_binary(invoice, rng):
    img = np.array(_scan(invoice, rng)[0].convert("RGB"))
    out = ocr.preprocess(img)
    assert out.ndim == 2 and set(np.unique(out)) <= {0, 255}


@pytest.mark.skipif(not ocr.tesseract_available(), reason="Tesseract not installed (runs in Docker)")
def test_tesseract_reads_scanned_invoice(invoice, rng):
    img = np.array(_scan(invoice, rng, "light")[0].convert("RGB"))
    result = ocr.tesseract_ocr(ocr.preprocess(img))
    assert invoice.invoice_number.replace("-", "") in result.text.replace("-", "").replace(" ", "")
    assert result.confidence > 50


def test_vision_fallback_when_tesseract_missing(monkeypatch, use_llm, invoice, rng):
    monkeypatch.setattr(ocr, "tesseract_available", lambda: False)
    use_llm(responses=[{}], vision="INVOICE INV-1 Total 10.00")
    img = np.array(_scan(invoice, rng)[0].convert("RGB"))
    result = ocr.ocr_image(img)
    assert result.method == "vision" and "INV-1" in result.text


def test_no_ocr_engine_raises(monkeypatch, invoice, rng):
    monkeypatch.setattr(ocr, "tesseract_available", lambda: False)
    img = np.array(_scan(invoice, rng)[0].convert("RGB"))
    with pytest.raises(Exception, match="No OCR engine"):
        ocr.ocr_image(img)
