"""File type detection from magic bytes (never trust the extension alone)."""
import csv
import io
import zipfile
from dataclasses import dataclass

from charset_normalizer import from_bytes

from app.pipeline.errors import CorruptedFileError, UnsupportedFileError

OLE_MAGIC = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
MAX_XLSX_UNCOMPRESSED = 500 * 1024 * 1024  # zip-bomb guard
MAX_XLSX_RATIO = 200


@dataclass(frozen=True)
class FileKind:
    file_type: str  # pdf | image | xlsx | xls | csv
    mime_type: str
    extension: str


def detect_file_kind(data: bytes, filename: str = "") -> FileKind:
    if not data:
        raise CorruptedFileError("File is empty")
    head = data[:16]
    name = filename.lower()

    if head.startswith(b"%PDF") or b"%PDF-" in data[:1024]:
        return FileKind("pdf", "application/pdf", ".pdf")
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return FileKind("image", "image/png", ".png")
    if head.startswith(b"\xff\xd8\xff"):
        return FileKind("image", "image/jpeg", ".jpg")
    if head.startswith(b"II*\x00") or head.startswith(b"MM\x00*"):
        return FileKind("image", "image/tiff", ".tiff")
    if head.startswith(b"PK\x03\x04"):
        _check_xlsx(data)
        return FileKind("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xlsx")
    if head.startswith(OLE_MAGIC):
        # OLE2 container: legacy .xls (also used by .doc; we only accept it as a spreadsheet).
        if name.endswith(".doc") or name.endswith(".ppt"):
            raise UnsupportedFileError("Legacy Word/PowerPoint files are not supported")
        return FileKind("xls", "application/vnd.ms-excel", ".xls")
    if _looks_like_csv(data, name):
        return FileKind("csv", "text/csv", ".csv")
    raise UnsupportedFileError(
        "Unsupported file type. Accepted: PDF, JPG, PNG, TIFF, XLSX, XLS, CSV"
    )


def _check_xlsx(data: bytes) -> None:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            names = zf.namelist()
            if not any(n.startswith("xl/") for n in names):
                raise UnsupportedFileError("ZIP file is not an Excel workbook")
            total = sum(i.file_size for i in zf.infolist())
            if total > MAX_XLSX_UNCOMPRESSED or total > MAX_XLSX_RATIO * max(len(data), 1):
                raise CorruptedFileError("Workbook expands too much (possible zip bomb)")
    except zipfile.BadZipFile as exc:
        raise CorruptedFileError(f"Corrupted XLSX archive: {exc}") from exc


def _looks_like_csv(data: bytes, name: str) -> bool:
    sample = data[:64 * 1024]
    if b"\x00" in sample and not (sample.startswith(b"\xff\xfe") or sample.startswith(b"\xfe\xff")):
        return False  # binary
    best = from_bytes(sample).best()
    if best is None:
        return False
    text = str(best)
    if name.endswith((".csv", ".tsv", ".txt")):
        return True
    try:
        csv.Sniffer().sniff(text[:8192], delimiters=",;\t|")
        return text.count("\n") >= 1
    except csv.Error:
        return False
