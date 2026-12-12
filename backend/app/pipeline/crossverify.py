"""Cross-verification of two documents (PDF vs PDF, PDF vs Excel/CSV).

Invoices on both sides are matched by normalised invoice number (falling back to supplier + total),
then each field and the line items are compared."""
from decimal import Decimal

from rapidfuzz import fuzz

from app.config import get_settings
from app.pipeline.normalize import supplier_key

COMPARE_FIELDS = ["invoice_date", "supplier_name", "customer_name", "subtotal", "tax", "total", "currency"]
MONEY = {"subtotal", "tax", "total"}
TEXTUAL = {"supplier_name", "customer_name"}


def _num_key(n: str | None) -> str:
    return "".join(ch for ch in (n or "").upper() if ch.isalnum()).lstrip("0")


def _as_str(v) -> str | None:
    if v is None:
        return None
    if isinstance(v, Decimal):
        return f"{v:.2f}"
    return str(v)


def compare_values(field: str, a, b) -> str:
    """Returns match | mismatch | missing_left | missing_right | both_missing."""
    if a in (None, "") and b in (None, ""):
        return "both_missing"
    if a in (None, ""):
        return "missing_left"
    if b in (None, ""):
        return "missing_right"
    if field in MONEY:
        return "match" if abs(Decimal(a) - Decimal(b)) <= get_settings().amount_tolerance else "mismatch"
    if field in TEXTUAL:
        ka, kb = supplier_key(str(a)), supplier_key(str(b))
        return "match" if ka == kb or fuzz.token_set_ratio(ka, kb) >= 90 else "mismatch"
    return "match" if str(a).strip().upper() == str(b).strip().upper() else "mismatch"


def compare_line_items(left: list[dict], right: list[dict]) -> list[dict]:
    results, used = [], set()
    for li in left:
        best, best_score = None, 0
        for j, ri in enumerate(right):
            if j in used:
                continue
            score = fuzz.token_set_ratio((li.get("description") or "").lower(), (ri.get("description") or "").lower())
            if score > best_score:
                best, best_score = j, score
        if best is not None and best_score >= 70:
            used.add(best)
            ri = right[best]
            diffs = {k: [_as_str(li.get(k)), _as_str(ri.get(k))] for k in ("quantity", "unit_price", "amount")
                     if compare_values("total", li.get(k), ri.get(k)) == "mismatch"}
            results.append({"description": li.get("description"), "status": "mismatch" if diffs else "match",
                            "differences": diffs})
        else:
            results.append({"description": li.get("description"), "status": "missing_right", "differences": {}})
    for j, ri in enumerate(right):
        if j not in used:
            results.append({"description": ri.get("description"), "status": "missing_left", "differences": {}})
    return results


def cross_verify(left: list[dict], right: list[dict]) -> dict:
    """left/right: invoice dicts with invoice_number, the COMPARE_FIELDS and line_items."""
    right_by_num = {}
    for r in right:
        k = _num_key(r.get("invoice_number"))
        if k:
            right_by_num.setdefault(k, r)
    matched_right: set[int] = set()
    pairs = []
    for l in left:
        r = right_by_num.get(_num_key(l.get("invoice_number")))
        how = "invoice_number"
        if r is None:  # fallback: same supplier and same total
            for cand in right:
                if id(cand) in matched_right:
                    continue
                if (l.get("total") is not None and compare_values("total", l.get("total"), cand.get("total")) == "match"
                        and compare_values("supplier_name", l.get("supplier_name"), cand.get("supplier_name")) == "match"):
                    r, how = cand, "supplier_and_total"
                    break
        if r is None or id(r) in matched_right:
            pairs.append({"invoice_number": l.get("invoice_number"), "status": "missing_right",
                          "left_invoice_id": l.get("id"), "right_invoice_id": None, "fields": [],
                          "line_items": []})
            continue
        matched_right.add(id(r))
        fields = []
        for f in COMPARE_FIELDS:
            st = compare_values(f, l.get(f), r.get(f))
            if st != "both_missing":
                fields.append({"field": f, "left": _as_str(l.get(f)), "right": _as_str(r.get(f)), "status": st})
        lines = compare_line_items(l.get("line_items") or [], r.get("line_items") or []) \
            if l.get("line_items") and r.get("line_items") else []
        bad = any(x["status"] == "mismatch" for x in fields) or any(x["status"] != "match" for x in lines)
        pairs.append({"invoice_number": l.get("invoice_number"), "matched_by": how,
                      "status": "mismatch" if bad else "match",
                      "left_invoice_id": l.get("id"), "right_invoice_id": r.get("id"),
                      "fields": fields, "line_items": lines})
    for r in right:
        if id(r) not in matched_right:
            pairs.append({"invoice_number": r.get("invoice_number"), "status": "missing_left",
                          "left_invoice_id": None, "right_invoice_id": r.get("id"), "fields": [], "line_items": []})
    summary = {
        "left_invoices": len(left), "right_invoices": len(right),
        "matched": sum(1 for p in pairs if p["status"] in ("match", "mismatch")),
        "matches": sum(1 for p in pairs if p["status"] == "match"),
        "mismatches": sum(1 for p in pairs if p["status"] == "mismatch"),
        "missing_in_right": sum(1 for p in pairs if p["status"] == "missing_right"),
        "missing_in_left": sum(1 for p in pairs if p["status"] == "missing_left"),
    }
    status = "match" if summary["mismatches"] == 0 and summary["missing_in_right"] == 0 \
        and summary["missing_in_left"] == 0 else "mismatch"
    return {"status": status, "summary": summary, "pairs": pairs}
