"""AI extraction: normalisation, grounding (no invented values), segmentation, heuristic baseline."""
from decimal import Decimal

import pytest

from app.pipeline.extract import extract_heuristic, extract_with_llm, is_grounded
from app.pipeline.normalize import normalize_currency, parse_amount, parse_date
from app.pipeline.pdf import open_pdf, page_text
from app.pipeline.segment import find_invoice_number, segment_pages
from evaluation import synth
from tests.conftest import llm_field, llm_response_for


@pytest.mark.parametrize("raw,expected", [
    ("1,234.56", "1234.56"), ("1.234,56", "1234.56"), ("€ 99", "99"), ("(12.00)", "-12.00"),
    ("1 234,50", "1234.50"), ("12,5", "12.5"), ("1,234", "1234"), ("USD 1,000,000.00", "1000000.00"),
    ("abc", None), ("", None),
])
def test_parse_amount(raw, expected):
    got = parse_amount(raw)
    assert (None if got is None else got) == (None if expected is None else Decimal(expected))


@pytest.mark.parametrize("raw,expected", [
    ("2026-03-05", "2026-03-05"), ("05 March 2026", "2026-03-05"), ("March 5, 2026", "2026-03-05"),
    ("25/03/2026", "2026-03-25"), ("03/25/2026", "2026-03-25"), ("25.03.2026", "2026-03-25"),
    ("5th Mar 2026", "2026-03-05"), ("31/02/2026", None), ("not a date", None),
])
def test_parse_date(raw, expected):
    assert parse_date(raw) == expected


def test_currency_normalisation():
    assert normalize_currency("€") == ("EUR", False)
    assert normalize_currency("usd") == ("USD", False)
    assert normalize_currency("$") == ("USD", True)  # ambiguous
    assert normalize_currency("Taka") == ("BDT", False)
    assert normalize_currency("XYZ") == (None, False)


def test_grounding_rules():
    src = "Invoice No: INV-2026-001\nSupplier Acme GmbH\nTotal Due EUR 1.234,56\nQty 3 251,04"
    assert is_grounded("total", "1,234.56", src)       # same number, other format
    assert not is_grounded("total", "9,999.00", src)
    assert is_grounded("invoice_number", "INV 2026 001", src)
    assert is_grounded("supplier_name", "ACME GMBH", src)
    assert not is_grounded("supplier_name", "Globex Corporation", src)
    assert is_grounded("unit_price", "251,04", src)     # not swallowed into '3 251,04'


def test_llm_extraction_perfect(use_llm, tmp, invoice):
    text = page_text(open_pdf(_pdf(tmp, invoice)), 0)
    use_llm(responses=[llm_response_for(invoice)])
    ex = extract_with_llm(text)
    t = invoice.truth()
    assert ex.values["invoice_number"] == t["invoice_number"]
    assert ex.values["invoice_date"] == t["invoice_date"]
    assert ex.values["total"] == Decimal(t["total"])
    assert ex.values["currency"] == invoice.currency or ex.values["currency"] == "USD"
    assert len(ex.line_items) == len(invoice.line_items)
    assert not [f for f in ex.flags if f["code"] == "UNGROUNDED_VALUE"]


def test_hallucinated_values_are_discarded(use_llm, tmp, invoice):
    """The model 'invents' a customer and a total that are not in the text: both must become null."""
    text = page_text(open_pdf(_pdf(tmp, invoice)), 0)
    use_llm(responses=[llm_response_for(invoice, customer_name=llm_field("Imaginary Holdings PLC"),
                                        total=llm_field("987,654.32"))])
    ex = extract_with_llm(text)
    assert ex.values["customer_name"] is None
    assert ex.values["total"] is None
    codes = {(f["code"], f["field"]) for f in ex.flags}
    assert ("UNGROUNDED_VALUE", "customer_name") in codes and ("UNGROUNDED_VALUE", "total") in codes


def test_missing_values_stay_null(use_llm, tmp, invoice):
    text = page_text(open_pdf(_pdf(tmp, invoice)), 0)
    use_llm(responses=[llm_response_for(invoice, tax=llm_field(None, 0.0, None))])
    ex = extract_with_llm(text)
    assert ex.values["tax"] is None and ex.confidence["tax"] == 0.0


def test_not_an_invoice_returns_none(use_llm):
    none = llm_field(None, 0.0, None)
    use_llm(responses=[{"is_invoice": False, **{f: none for f in (
        "invoice_number", "invoice_date", "supplier_name", "customer_name", "subtotal", "tax", "total",
        "currency")}, "line_items": []}])
    assert extract_with_llm("Terms and conditions. Payment within 30 days.") is None


def test_heuristic_baseline(tmp, invoice):
    text = page_text(open_pdf(_pdf(tmp, invoice)), 0)
    ex = extract_heuristic(text)
    assert ex.values["invoice_number"] == invoice.invoice_number
    assert ex.values["total"] == invoice.total
    assert ex.method == "heuristic"


def test_find_invoice_number_variants():
    assert find_invoice_number("Invoice No: INV2026-00012") == "INV2026-00012"
    assert find_invoice_number("INVOICE NUMBER F2025-00003 DATE 2026") == "F2025-00003"
    assert find_invoice_number("Invoice #: BL-55555") == "BL-55555"
    assert find_invoice_number("Invoice Date: 2026-01-01") is None
    assert find_invoice_number("Thank you for your business") is None


def test_segmentation_of_multi_invoice_pdf(tmp, rng, fake):
    invs = [synth.make_invoice(rng, fake, i) for i in range(6)]
    ranges = synth.render_multi_pdf(invs, tmp / "multi.pdf", rng)
    doc = open_pdf(tmp / "multi.pdf")
    pages = [(i + 1, page_text(doc, i)) for i in range(doc.page_count)]
    segs = segment_pages(pages)
    assert [(s.page_start, s.page_end) for s in segs] == ranges
    assert [s.invoice_number_hint for s in segs] == [i.invoice_number for i in invs]


def _pdf(tmp, inv):
    p = tmp / "inv.pdf"
    synth.render_pdf(inv, p)
    return p


def test_supplier_key_casefold():
    from app.pipeline.normalize import supplier_key

    assert supplier_key("GEISSLER GmbH") == supplier_key("Geißler")
