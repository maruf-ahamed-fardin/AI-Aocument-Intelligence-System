"""Deterministic validation rules (plain code, not the LLM)."""
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal

from app.config import get_settings

REQUIRED_ERROR = ["invoice_number", "invoice_date", "supplier_name", "total"]
REQUIRED_WARNING = ["customer_name", "currency"]
KEY_FIELDS = ["invoice_number", "invoice_date", "supplier_name", "customer_name", "subtotal", "tax", "total",
              "currency"]
REVIEW_WARNINGS = {"LOW_CONFIDENCE", "UNGROUNDED_VALUE", "AMBIGUOUS_CURRENCY", "UNKNOWN_CURRENCY",
                   "TAX_RATE_IMPLAUSIBLE", "MISSING_FIELD"}


@dataclass
class Issue:
    code: str
    field: str | None
    severity: str  # error | warning
    message: str

    def as_dict(self) -> dict:
        return {"code": self.code, "field": self.field, "severity": self.severity, "message": self.message}


def _fmt(d: Decimal | None) -> str:
    return "-" if d is None else f"{d:,.2f}"


def validate_invoice(values: dict, line_items: list[dict], confidence: dict | None = None,
                     today: date | None = None) -> list[Issue]:
    s = get_settings()
    tol = s.amount_tolerance
    confidence = confidence or {}
    today = today or date.today()
    issues: list[Issue] = []

    # 1. Missing fields
    for f in REQUIRED_ERROR:
        if values.get(f) in (None, ""):
            issues.append(Issue("MISSING_FIELD", f, "error", f"Required field '{f}' is missing"))
    for f in REQUIRED_WARNING:
        if values.get(f) in (None, ""):
            issues.append(Issue("MISSING_FIELD", f, "warning", f"Field '{f}' is missing"))

    subtotal, tax, total = values.get("subtotal"), values.get("tax"), values.get("total")

    # 2. Numeric sanity
    for f, v in (("subtotal", subtotal), ("tax", tax), ("total", total)):
        if v is not None and v < 0:
            issues.append(Issue("NEGATIVE_AMOUNT", f, "warning", f"{f} is negative ({_fmt(v)}); credit note?"))
    if total is not None and total == 0:
        issues.append(Issue("ZERO_TOTAL", "total", "warning", "Total is zero"))

    # 3. Line item arithmetic: qty x unit price = amount
    for li in line_items:
        q, p, a = li.get("quantity"), li.get("unit_price"), li.get("amount")
        if q is not None and p is not None and a is not None:
            expected = (q * p).quantize(Decimal("0.01"))
            if abs(expected - a) > tol:
                issues.append(Issue("LINE_ITEM_MATH", f"line_items[{li.get('position')}]", "error",
                                    f"Line {li.get('position')}: {q} x {_fmt(p)} = {_fmt(expected)}, "
                                    f"but amount is {_fmt(a)}"))

    # 4. Line items vs subtotal (or vs total when there is no subtotal and no tax)
    amounts = [li["amount"] for li in line_items if li.get("amount") is not None]
    if amounts and len(amounts) == len(line_items):
        items_sum = sum(amounts, Decimal(0))
        line_tol = tol * max(1, len(amounts))
        if subtotal is not None:
            if abs(items_sum - subtotal) > line_tol:
                issues.append(Issue("LINE_ITEMS_SUBTOTAL_MISMATCH", "subtotal", "error",
                                    f"Line items add up to {_fmt(items_sum)}, but subtotal is {_fmt(subtotal)}"))
        elif total is not None and tax in (None, Decimal(0)):
            if abs(items_sum - total) > line_tol:
                issues.append(Issue("LINE_ITEMS_TOTAL_MISMATCH", "total", "error",
                                    f"Line items add up to {_fmt(items_sum)}, but total is {_fmt(total)}"))

    # 5. Subtotal + tax = total
    if subtotal is not None and total is not None:
        expected = subtotal + (tax or Decimal(0))
        if abs(expected - total) > tol:
            issues.append(Issue("TOTAL_MISMATCH", "total", "error",
                                f"Subtotal {_fmt(subtotal)} + tax {_fmt(tax or Decimal(0))} = {_fmt(expected)}, "
                                f"but total is {_fmt(total)}"))
    if tax is not None and subtotal not in (None, Decimal(0)) and tax > 0:
        rate = tax / subtotal
        if rate > Decimal("0.35"):
            issues.append(Issue("TAX_RATE_IMPLAUSIBLE", "tax", "warning",
                                f"Tax is {rate:.0%} of subtotal, which is unusually high"))
    if tax is not None and total is not None and total > 0 and tax > total:
        issues.append(Issue("TAX_EXCEEDS_TOTAL", "tax", "error", "Tax is larger than the total"))

    # 6. Dates
    d = values.get("invoice_date")
    if d:
        try:
            parsed = date.fromisoformat(d)
            if parsed > today + timedelta(days=1):
                issues.append(Issue("FUTURE_DATE", "invoice_date", "error", f"Invoice date {d} is in the future"))
            elif parsed.year < 2000:
                issues.append(Issue("IMPLAUSIBLE_DATE", "invoice_date", "warning", f"Invoice date {d} is very old"))
        except ValueError:
            issues.append(Issue("INVALID_DATE", "invoice_date", "error", f"'{d}' is not a valid date"))

    # 7. Confidence
    for f in KEY_FIELDS:
        c = confidence.get(f)
        if values.get(f) not in (None, "") and c is not None and c < s.low_confidence_threshold:
            issues.append(Issue("LOW_CONFIDENCE", f, "warning", f"Low extraction confidence for {f} ({c:.2f})"))
    return issues


def needs_review(issues: list[dict] | list[Issue]) -> bool:
    for i in issues:
        d = i.as_dict() if isinstance(i, Issue) else i
        if d["severity"] == "error" or d["code"] in REVIEW_WARNINGS:
            return True
    return False
