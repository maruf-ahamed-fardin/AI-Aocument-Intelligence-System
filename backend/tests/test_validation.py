"""Validation rules and cross-verification."""
from datetime import date
from decimal import Decimal as D

from app.pipeline.crossverify import cross_verify
from app.pipeline.validate import needs_review, validate_invoice


def _good():
    values = {"invoice_number": "INV-1", "invoice_date": "2026-03-01", "supplier_name": "Acme Ltd",
              "customer_name": "Beta", "subtotal": D("100.00"), "tax": D("15.00"), "total": D("115.00"),
              "currency": "USD"}
    lines = [{"position": 1, "description": "A", "quantity": D("2"), "unit_price": D("25.00"), "amount": D("50.00")},
             {"position": 2, "description": "B", "quantity": D("1"), "unit_price": D("50.00"), "amount": D("50.00")}]
    return values, lines


def codes(issues):
    return {i.code for i in issues}


def test_valid_invoice_has_no_issues():
    v, li = _good()
    issues = validate_invoice(v, li, {k: 0.95 for k in v}, today=date(2026, 6, 1))
    assert issues == [] and not needs_review(issues)


def test_missing_required_fields():
    v, li = _good()
    v["invoice_number"] = None
    v["customer_name"] = None
    issues = validate_invoice(v, li, today=date(2026, 6, 1))
    by_field = {(i.field, i.severity) for i in issues if i.code == "MISSING_FIELD"}
    assert ("invoice_number", "error") in by_field and ("customer_name", "warning") in by_field
    assert needs_review(issues)


def test_total_mismatch():
    v, li = _good()
    v["total"] = D("125.00")
    assert "TOTAL_MISMATCH" in codes(validate_invoice(v, li, today=date(2026, 6, 1)))


def test_rounding_within_tolerance_is_ok():
    v, li = _good()
    v["total"] = D("115.01")
    assert "TOTAL_MISMATCH" not in codes(validate_invoice(v, li, today=date(2026, 6, 1)))


def test_line_item_math_and_subtotal_mismatch():
    v, li = _good()
    li[0]["amount"] = D("55.00")
    c = codes(validate_invoice(v, li, today=date(2026, 6, 1)))
    assert {"LINE_ITEM_MATH", "LINE_ITEMS_SUBTOTAL_MISMATCH"} <= c


def test_line_items_vs_total_without_subtotal():
    v, li = _good()
    v.update(subtotal=None, tax=None, total=D("90.00"))
    assert "LINE_ITEMS_TOTAL_MISMATCH" in codes(validate_invoice(v, li, today=date(2026, 6, 1)))


def test_future_and_implausible_values():
    v, li = _good()
    v["invoice_date"] = "2027-01-01"
    v["tax"] = D("60.00")
    v["total"] = D("160.00")
    c = codes(validate_invoice(v, li, today=date(2026, 6, 1)))
    assert {"FUTURE_DATE", "TAX_RATE_IMPLAUSIBLE"} <= c


def test_negative_and_low_confidence():
    v, li = _good()
    conf = {k: 0.95 for k in v}
    conf["supplier_name"] = 0.3
    v.update(subtotal=D("-100.00"), tax=D("-15.00"), total=D("-115.00"))
    issues = validate_invoice(v, [], conf, today=date(2026, 6, 1))
    assert {"NEGATIVE_AMOUNT", "LOW_CONFIDENCE"} <= codes(issues)
    assert needs_review(issues)


# ---------- cross verification ----------
def _inv(num, total, supplier="Acme Ltd", date_="2026-03-01", lines=None):
    return {"id": num, "invoice_number": num, "invoice_date": date_, "supplier_name": supplier,
            "customer_name": "Beta", "subtotal": None, "tax": None, "total": D(total), "currency": "USD",
            "line_items": lines or []}


def test_cross_verify_match_and_mismatch():
    left = [_inv("INV-1", "100.00"), _inv("INV-2", "200.00"), _inv("INV-3", "50.00")]
    right = [_inv("inv 1", "100.00", supplier="ACME LIMITED"), _inv("INV-2", "210.00"), _inv("INV-9", "1.00")]
    r = cross_verify(left, right)
    by_num = {p["invoice_number"]: p for p in r["pairs"]}
    assert by_num["INV-1"]["status"] == "match"
    assert by_num["INV-2"]["status"] == "mismatch"
    assert any(f["field"] == "total" and f["status"] == "mismatch" for f in by_num["INV-2"]["fields"])
    assert by_num["INV-3"]["status"] == "missing_right"
    assert by_num["INV-9"]["status"] == "missing_left"
    assert r["status"] == "mismatch"
    assert r["summary"]["matches"] == 1 and r["summary"]["mismatches"] == 1


def test_cross_verify_line_items():
    a = [{"description": "Office chairs", "quantity": D("2"), "unit_price": D("10"), "amount": D("20")}]
    b = [{"description": "office chairs", "quantity": D("3"), "unit_price": D("10"), "amount": D("30")}]
    r = cross_verify([_inv("X1", "20.00", lines=a)], [_inv("X1", "20.00", lines=b)])
    assert r["pairs"][0]["status"] == "mismatch"
    assert r["pairs"][0]["line_items"][0]["differences"]["quantity"] == ["2.00", "3.00"]
