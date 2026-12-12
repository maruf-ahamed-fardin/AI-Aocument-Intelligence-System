"""Manual corrections: apply reviewer edits, keep an audit trail, re-run validation."""
import json
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Correction, DocStatus, Document, Invoice, InvoiceStatus, LineItem, ValidationIssue
from app.pipeline.normalize import (
    normalize_currency, normalize_invoice_number, normalize_text, parse_amount, parse_date,
)
from app.pipeline.validate import needs_review, validate_invoice
from app.schemas import InvoiceCorrection
from app.services.processing import duplicate_issues

EDITABLE = {"invoice_number", "invoice_date", "supplier_name", "customer_name", "subtotal", "tax", "total",
            "currency"}
# Extraction-time flags that stay until the field they concern is corrected.
STICKY = {"UNGROUNDED_VALUE", "AMBIGUOUS_CURRENCY", "UNKNOWN_CURRENCY", "INVALID_NUMBER", "DUPLICATE_FILE"}


def _parse_field(field: str, value: str | None):
    if value is None or str(value).strip() == "":
        return None
    if field in ("subtotal", "tax", "total"):
        v = parse_amount(value)
        if v is None:
            raise HTTPException(422, f"'{value}' is not a valid amount for {field}")
        return v
    if field == "invoice_date":
        v = parse_date(value)
        if v is None:
            raise HTTPException(422, f"'{value}' is not a valid date (use YYYY-MM-DD)")
        return v
    if field == "currency":
        code, _ = normalize_currency(value)
        if code is None:
            raise HTTPException(422, f"'{value}' is not a known currency code")
        return code
    if field == "invoice_number":
        return normalize_invoice_number(value)
    return normalize_text(value)


def _as_text(v) -> str | None:
    if v is None:
        return None
    if isinstance(v, Decimal):
        return f"{v:.2f}"
    return str(v)


def _line_dicts(inv: Invoice) -> list[dict]:
    return [{"position": li.position, "description": li.description, "quantity": li.quantity,
             "unit_price": li.unit_price, "amount": li.amount} for li in inv.line_items]


def apply_correction(db: Session, inv: Invoice, body: InvoiceCorrection) -> Invoice:
    unknown = set(body.fields) - EDITABLE
    if unknown:
        raise HTTPException(422, f"Fields cannot be edited: {sorted(unknown)}")
    corrected_fields: set[str] = set()
    conf = dict(inv.field_confidence or {})
    evidence = dict(inv.evidence or {})

    for field, raw in body.fields.items():
        new = _parse_field(field, raw)
        old = getattr(inv, field)
        if _as_text(old) == _as_text(new):
            continue
        setattr(inv, field, new)
        db.add(Correction(invoice_id=inv.id, field=field, old_value=_as_text(old), new_value=_as_text(new),
                          reviewer=body.reviewer))
        conf[field] = 1.0
        evidence[field] = "manual correction"
        corrected_fields.add(field)

    if body.line_items is not None:
        old_lines = [{k: _as_text(v) for k, v in d.items()} for d in _line_dicts(inv)]
        new_items = []
        for pos, li in enumerate(body.line_items, start=1):
            item = LineItem(position=pos, description=normalize_text(li.description))
            for k in ("quantity", "unit_price", "amount"):
                raw = getattr(li, k)
                val = parse_amount(raw) if raw not in (None, "") else None
                if raw not in (None, "") and val is None:
                    raise HTTPException(422, f"Line {pos}: '{raw}' is not a valid number for {k}")
                setattr(item, k, val)
            new_items.append(item)
        new_lines = [{"position": i.position, "description": i.description, "quantity": _as_text(i.quantity),
                      "unit_price": _as_text(i.unit_price), "amount": _as_text(i.amount)} for i in new_items]
        if new_lines != old_lines:
            inv.line_items = new_items
            db.add(Correction(invoice_id=inv.id, field="line_items", old_value=json.dumps(old_lines),
                              new_value=json.dumps(new_lines), reviewer=body.reviewer))
            corrected_fields.add("line_items")

    inv.field_confidence = conf
    inv.evidence = evidence
    if corrected_fields:
        inv.corrected = True
    db.flush()

    # Re-validate
    values = {f: getattr(inv, f) for f in EDITABLE}
    kept = [{"code": i.code, "field": i.field, "severity": i.severity, "message": i.message}
            for i in inv.issues
            if i.code in STICKY and not (i.field in corrected_fields or
                                         (i.field or "").startswith("line_items") and "line_items" in corrected_fields)]
    issues = kept + [i.as_dict() for i in validate_invoice(values, _line_dicts(inv), conf)]
    issues += duplicate_issues(db, inv.document_id, inv.invoice_number, inv.supplier_name)
    inv.issues = [ValidationIssue(**i) for i in issues]

    if body.approve:
        inv.status = InvoiceStatus.approved.value
        db.add(Correction(invoice_id=inv.id, field="status", old_value=None, new_value="approved",
                          reviewer=body.reviewer))
    else:
        inv.status = InvoiceStatus.needs_review.value if needs_review(issues) else InvoiceStatus.ok.value
    db.flush()
    _refresh_document_status(db, inv.document_id)
    return inv


def _refresh_document_status(db: Session, doc_id: str) -> None:
    doc = db.get(Document, doc_id)
    statuses = list(db.scalars(select(Invoice.status).where(Invoice.document_id == doc_id)))
    if doc and doc.status in (DocStatus.completed.value, DocStatus.needs_review.value) and statuses:
        doc.status = DocStatus.needs_review.value if InvoiceStatus.needs_review.value in statuses \
            else DocStatus.completed.value
