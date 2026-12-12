"""Digital PDF text extraction with repair for damaged files."""
import logging
from pathlib import Path

import numpy as np
import pikepdf
import pymupdf

from app.config import get_settings
from app.pipeline.errors import CorruptedFileError, safe_reason

log = logging.getLogger(__name__)
pymupdf.TOOLS.mupdf_display_errors(False)


def open_pdf(path: str | Path) -> pymupdf.Document:
    """Open a PDF; if MuPDF cannot read it, try to repair it with qpdf (pikepdf)."""
    path = Path(path)
    try:
        doc = pymupdf.open(path)
        if doc.page_count == 0:
            raise ValueError("no pages")
    except Exception as first_error:
        log.info("MuPDF could not open %s (%s); trying repair", path.name, first_error)
        doc = _repair(path, first_error)

    if doc.needs_pass and not doc.authenticate(""):
        raise CorruptedFileError("PDF is password-protected")
    if doc.page_count > get_settings().max_pages:
        raise CorruptedFileError(f"PDF has {doc.page_count} pages; the limit is {get_settings().max_pages}")
    return doc


def _repair(path: Path, first_error: Exception) -> pymupdf.Document:
    repaired = path.with_suffix(".repaired.pdf")
    try:
        with pikepdf.open(path) as pdf:
            pdf.save(repaired)
        doc = pymupdf.open(repaired)
        if doc.page_count == 0:
            raise ValueError("no pages after repair")
        return doc
    except pikepdf.PasswordError as exc:
        raise CorruptedFileError("PDF is password-protected") from exc
    except Exception as exc:
        raise CorruptedFileError(f"Corrupted PDF that could not be repaired: {safe_reason(first_error)}") from exc


def page_text(doc: pymupdf.Document, index: int) -> str:
    return doc[index].get_text("text", sort=True).strip()


def is_scanned(text: str) -> bool:
    return len(text.strip()) < get_settings().min_text_chars_per_page


def render_page(doc: pymupdf.Document, index: int, dpi: int | None = None) -> np.ndarray:
    """Render a page to an RGB numpy array for OCR."""
    dpi = dpi or get_settings().ocr_dpi
    pix = doc[index].get_pixmap(dpi=dpi, colorspace=pymupdf.csRGB, alpha=False)
    return np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3).copy()
