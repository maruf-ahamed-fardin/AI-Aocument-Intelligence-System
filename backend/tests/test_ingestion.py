"""Document processing: type detection, digital PDFs, corrupted/encrypted files, spreadsheets."""
import pytest

from app.pipeline.detect import detect_file_kind
from app.pipeline.errors import CorruptedFileError, UnsupportedFileError
from app.pipeline.pdf import is_scanned, open_pdf, page_text
from app.pipeline.spreadsheet import column_map, map_invoices, read_spreadsheet
from evaluation import synth
from tests.conftest import FIXTURES


# ---------- type detection ----------
@pytest.mark.parametrize("head,expected", [
    (b"%PDF-1.7 rest", "pdf"),
    (b"\x89PNG\r\n\x1a\n....", "image"),
    (b"\xff\xd8\xff\xe0....", "image"),
    (b"II*\x00....", "image"),
    (b"MM\x00*....", "image"),
])
def test_detects_by_magic_bytes(head, expected):
    assert detect_file_kind(head + b"\x00" * 100, "whatever.bin").file_type == expected


def test_extension_is_not_trusted():
    with pytest.raises(UnsupportedFileError):
        detect_file_kind(b"MZ\x90\x00 executable" + b"\x00" * 200, "invoice.pdf")


def test_empty_file_rejected():
    with pytest.raises(CorruptedFileError):
        detect_file_kind(b"", "empty.pdf")


def test_csv_and_xlsx_detected(tmp, invoice):
    synth.write_ledger_xlsx([invoice], tmp / "l.xlsx")
    assert detect_file_kind((tmp / "l.xlsx").read_bytes(), "l.xlsx").file_type == "xlsx"
    assert detect_file_kind(b"a,b,c\n1,2,3\n", "data.csv").file_type == "csv"
    assert detect_file_kind((FIXTURES / "ledger.xls").read_bytes(), "ledger.xls").file_type == "xls"


def test_zip_that_is_not_excel_rejected():
    import io
    import zipfile

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("readme.txt", "hello")
    with pytest.raises(UnsupportedFileError):
        detect_file_kind(buf.getvalue(), "x.xlsx")


# ---------- PDFs ----------
def test_digital_pdf_text_extracted(tmp, invoice):
    synth.render_pdf(invoice, tmp / "inv.pdf")
    doc = open_pdf(tmp / "inv.pdf")
    text = page_text(doc, 0)
    assert invoice.invoice_number in text
    assert not is_scanned(text)


def test_multipage_pdf(tmp, rng, fake):
    invs = [synth.make_invoice(rng, fake, i) for i in range(4)]
    ranges = synth.render_multi_pdf(invs, tmp / "multi.pdf", rng)
    doc = open_pdf(tmp / "multi.pdf")
    assert doc.page_count == ranges[-1][1]


def test_scanned_pdf_detected_as_needing_ocr(tmp, rng, invoice):
    pages = synth.pdf_to_scans(synth.render_pdf(invoice), rng)
    synth.save_scan(pages, tmp / "scan.pdf", "pdf")
    doc = open_pdf(tmp / "scan.pdf")
    assert is_scanned(page_text(doc, 0))


def test_truncated_pdf_is_repaired_or_rejected_cleanly(tmp, invoice):
    synth.write_truncated_pdf(synth.render_pdf(invoice), tmp / "trunc.pdf")
    try:
        doc = open_pdf(tmp / "trunc.pdf")
        assert doc.page_count >= 1  # repaired
    except CorruptedFileError as exc:
        assert "Corrupted" in str(exc)


def test_garbage_pdf_rejected(tmp, rng):
    synth.write_garbage_pdf(tmp / "garbage.pdf", rng)
    with pytest.raises(CorruptedFileError):
        open_pdf(tmp / "garbage.pdf")


def test_encrypted_pdf_rejected(tmp, invoice):
    synth.write_encrypted_pdf(synth.render_pdf(invoice), tmp / "locked.pdf")
    with pytest.raises(CorruptedFileError, match="password"):
        open_pdf(tmp / "locked.pdf")


# ---------- spreadsheets ----------
def test_xlsx_all_sheets_and_header_detection(tmp, rng, fake):
    invs = [synth.make_invoice(rng, fake, i) for i in range(3)]
    synth.write_ledger_xlsx(invs, tmp / "ledger.xlsx")
    sheets = read_spreadsheet(tmp / "ledger.xlsx", "xlsx")
    assert [s.name for s in sheets] == ["Invoices", "Line items"]
    assert sheets[0].header_row == 3  # two title rows + blank row skipped
    assert "Invoice No" in sheets[0].frame.columns
    mapped = map_invoices(sheets[0])
    assert [m.fields["invoice_number"] for m in mapped] == [i.invoice_number for i in invs]
    assert mapped[0].fields["total"] is not None


def test_line_item_sheet_grouped_by_invoice(tmp, rng, fake):
    invs = [synth.make_invoice(rng, fake, i) for i in range(2)]
    synth.write_ledger_xlsx(invs, tmp / "ledger.xlsx")
    lines = read_spreadsheet(tmp / "ledger.xlsx", "xlsx")[1]
    cmap = column_map(lines.frame)
    assert {"invoice_number", "description", "quantity", "unit_price", "amount"} <= cmap.keys()


def test_semicolon_cp1252_csv(tmp, rng, fake):
    invs = [synth.make_invoice(rng, fake, i) for i in range(3)]
    synth.write_ledger_csv(invs, tmp / "eu.csv", delimiter=";", encoding="cp1252")
    sheets = read_spreadsheet(tmp / "eu.csv", "csv")
    mapped = map_invoices(sheets[0])
    assert len(mapped) == 3
    assert mapped[0].fields["supplier_name"] == invs[0].supplier_name


def test_legacy_xls(tmp):
    sheets = read_spreadsheet(FIXTURES / "ledger.xls", "xls")
    mapped = map_invoices(sheets[0])
    assert [m.fields["invoice_number"] for m in mapped] == ["XLS-1001", "XLS-1002"]


def test_empty_csv_rejected(tmp):
    (tmp / "empty.csv").write_bytes(b"   \n")
    with pytest.raises(CorruptedFileError):
        read_spreadsheet(tmp / "empty.csv", "csv")
