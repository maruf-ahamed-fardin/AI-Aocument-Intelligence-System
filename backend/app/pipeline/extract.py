"""Invoice field extraction: Gemini structured output + normalisation + grounding check.

Grounding: every value the model returns must be found in the source text. Values that are not
found are dropped (set to null) and flagged, so the system never stores an invented value."""
import logging
import re
from dataclasses import dataclass, field
from decimal import Decimal
from functools import lru_cache
from pathlib import Path

from pydantic import BaseModel, Field
from rapidfuzz import fuzz

from app.config import get_settings
from app.pipeline import llm as llm_mod
from app.pipeline.normalize import (
    amounts_in_text, normalize_currency, normalize_invoice_number, normalize_text, parse_amount, parse_date,
)
from app.pipeline.segment import find_invoice_number
from app.pipeline.spreadsheet import MappedInvoice

log = logging.getLogger(__name__)

PROMPT_DIR = Path(__file__).resolve().parents[2] / "prompts"
TEXT_FIELDS = ["invoice_number", "invoice_date", "supplier_name", "customer_name", "currency"]
MONEY_FIELDS = ["subtotal", "tax", "total"]
ALL_FIELDS = TEXT_FIELDS[:4] + MONEY_FIELDS + ["currency"]


# ---------- schema sent to Gemini ----------
class LLMField(BaseModel):
    value: str | None = Field(description="Value exactly as printed, or null if absent")
    confidence: float = Field(description="0.0-1.0")
    evidence: str | None = Field(description="Short exact quote from the text containing the value")


class LLMLineItem(BaseModel):
    description: str | None
    quantity: str | None
    unit_price: str | None
    amount: str | None


class LLMInvoice(BaseModel):
    is_invoice: bool
    invoice_number: LLMField
    invoice_date: LLMField
    supplier_name: LLMField
    customer_name: LLMField
    subtotal: LLMField
    tax: LLMField
    total: LLMField
    currency: LLMField
    line_items: list[LLMLineItem]


# ---------- normalised result ----------
@dataclass
class ExtractedInvoice:
    values: dict = field(default_factory=dict)        # typed values (str / Decimal / None)
    raw_values: dict = field(default_factory=dict)    # strings as found
    confidence: dict = field(default_factory=dict)    # field -> 0..1
    evidence: dict = field(default_factory=dict)      # field -> quote
    line_items: list[dict] = field(default_factory=list)
    method: str = "llm"
    flags: list[dict] = field(default_factory=list)   # pre-validation findings (ungrounded, unparseable...)


@lru_cache
def extraction_prompt() -> str:
    return (PROMPT_DIR / "extraction.md").read_text(encoding="utf-8")


def _squash(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip().lower()


def _alnum(s: str) -> str:
    return re.sub(r"[^A-Za-z0-9]", "", s).upper()


def is_grounded(fieldname: str, raw: str, source: str, amounts: set[Decimal] | None = None) -> bool:
    if not raw:
        return True
    if fieldname in MONEY_FIELDS or fieldname in ("quantity", "unit_price", "amount"):
        val = parse_amount(raw)
        if val is None:
            return False
        amounts = amounts if amounts is not None else amounts_in_text(source)
        return abs(val).quantize(Decimal("0.01")) in amounts
    if fieldname == "invoice_number":
        return _alnum(raw) in _alnum(source)
    if fieldname == "currency":
        code, _ = normalize_currency(raw)
        src = source.upper()
        return raw.strip().upper() in src or (code is not None and code in src) or \
            any(sym in source for sym in ("$", "€", "£", "¥", "₹", "৳") if sym in raw)
    # dates and names: tolerant match (OCR noise, line breaks)
    return fuzz.partial_ratio(_squash(raw), _squash(source)) >= 88


def build_invoice(raw: dict, confidence: dict, evidence: dict, line_items: list[dict], source: str,
                  method: str, check_grounding: bool = True) -> ExtractedInvoice:
    """Normalise raw strings into typed values and drop anything not supported by the source text."""
    out = ExtractedInvoice(method=method)
    amounts = amounts_in_text(source) if check_grounding else None
    for f in ALL_FIELDS:
        rv = normalize_text(raw.get(f))
        conf = float(confidence.get(f, 0.0) or 0.0) if rv else 0.0
        if rv and check_grounding and not is_grounded(f, rv, source, amounts):
            out.flags.append({"code": "UNGROUNDED_VALUE", "field": f, "severity": "warning",
                              "message": f"Model returned '{rv}' for {f}, but it does not appear in the document; "
                                         "value discarded"})
            rv, conf = None, 0.0
        out.raw_values[f] = rv
        out.confidence[f] = round(conf, 3)
        if evidence.get(f) and rv:
            out.evidence[f] = str(evidence[f])[:200]

        if f in MONEY_FIELDS:
            val = parse_amount(rv) if rv else None
            if rv and val is None:
                out.flags.append({"code": "INVALID_NUMBER", "field": f, "severity": "error",
                                  "message": f"'{rv}' is not a valid amount"})
            out.values[f] = val
        elif f == "invoice_date":
            val = parse_date(rv) if rv else None
            if rv and val is None:
                out.flags.append({"code": "INVALID_DATE", "field": f, "severity": "error",
                                  "message": f"'{rv}' is not a recognisable date"})
            out.values[f] = val
        elif f == "currency":
            code, ambiguous = normalize_currency(rv) if rv else (None, False)
            if rv and code is None:
                out.flags.append({"code": "UNKNOWN_CURRENCY", "field": f, "severity": "warning",
                                  "message": f"Currency '{rv}' is not a known ISO code"})
            if ambiguous:
                out.flags.append({"code": "AMBIGUOUS_CURRENCY", "field": f, "severity": "warning",
                                  "message": f"'{rv}' is used by several currencies; assumed {code}"})
                out.confidence[f] = min(out.confidence[f], 0.5)
            out.values[f] = code
        elif f == "invoice_number":
            out.values[f] = normalize_invoice_number(rv)
        else:
            out.values[f] = rv

    for pos, li in enumerate(line_items, start=1):
        item = {"position": pos, "description": normalize_text(li.get("description"))}
        for k in ("quantity", "unit_price", "amount"):
            rv = normalize_text(li.get(k))
            if rv and check_grounding and not is_grounded(k, rv, source, amounts):
                out.flags.append({"code": "UNGROUNDED_VALUE", "field": f"line_items[{pos}].{k}",
                                  "severity": "warning",
                                  "message": f"Line {pos} {k} '{rv}' not found in the document; value discarded"})
                rv = None
            item[k] = parse_amount(rv) if rv else None
        if item["description"] or item["amount"] is not None:
            out.line_items.append(item)
    return out


def extract_with_llm(text: str) -> ExtractedInvoice | None:
    """Returns None when the model says the text is not an invoice."""
    settings = get_settings()
    client = llm_mod.get_llm()
    if client is None:
        raise RuntimeError("LLM not configured")
    if len(text) > settings.llm_max_input_chars:
        # keep the head (header fields) and the tail (totals)
        half = settings.llm_max_input_chars // 2
        text = text[:half] + "\n...[middle omitted]...\n" + text[-half:]
    data = client.generate_json(extraction_prompt(), "DOCUMENT TEXT:\n" + text, LLMInvoice)
    parsed = LLMInvoice.model_validate(data)
    if not parsed.is_invoice and parsed.total.value is None and parsed.invoice_number.value is None:
        return None
    raw, conf, ev = {}, {}, {}
    for f in ALL_FIELDS:
        fv: LLMField = getattr(parsed, f)
        raw[f], conf[f], ev[f] = fv.value, fv.confidence, fv.evidence
    items = [li.model_dump() for li in parsed.line_items]
    return build_invoice(raw, conf, ev, items, text, method="llm")


# ---------- regex baseline (used when no LLM is configured, and as an evaluation baseline) ----------
_NUM = r"([-(]?[\d][\d.,' ]*\d|\d)"
_DATE_TOKEN = r"(\d{1,4}[/\-.]\d{1,2}[/\-.]\d{2,4}|\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9},?\s+\d{4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})"


def _last(pattern: str, text: str) -> str | None:
    matches = re.findall(pattern, text, flags=re.IGNORECASE | re.MULTILINE)
    if not matches:
        return None
    m = matches[-1]
    return m if isinstance(m, str) else m[-1]


def extract_heuristic(text: str) -> ExtractedInvoice:
    raw: dict[str, str | None] = {f: None for f in ALL_FIELDS}
    raw["invoice_number"] = find_invoice_number(text)
    raw["invoice_date"] = _last(rf"(?:invoice\s*date|date\s*of\s*issue|issue\s*date|date)\s*[:\-]?\s*{_DATE_TOKEN}", text)
    raw["subtotal"] = _last(rf"sub\s*-?\s*total[^\d\n-]*{_NUM}", text)
    raw["tax"] = _last(rf"^(?!.*(?:id|reg|number|no\.)).*?\b(?:tax|vat|gst)\b(?:[^\d\n]*\d+(?:\.\d+)?\s*%)?[^\d\n]*{_NUM}\s*$", text)
    raw["total"] = _last(rf"(?<!sub)(?<!sub )(?<!sub-)\b(?:grand\s+)?total(?:\s+(?:due|amount|payable))?\b[^\d\n-]*{_NUM}", text)
    m = re.search(r"\b(USD|EUR|GBP|BDT|INR|JPY|AUD|CAD|CHF|SGD|AED)\b", text)
    raw["currency"] = m.group(1) if m else next((s for s in ("€", "£", "৳", "₹", "¥", "$") if s in text), None)
    m = re.search(r"(?:bill(?:ed)?\s*to|customer|sold\s*to)\s*[:\-]?\s*\n?\s*([^\n]{3,80})", text, re.IGNORECASE)
    raw["customer_name"] = m.group(1).strip() if m else None
    for line in text.splitlines():
        s = line.strip()
        if len(s) > 2 and not re.search(r"invoice|bill|date|page|tax|receipt|\d{3,}", s, re.IGNORECASE):
            raw["supplier_name"] = s
            break
    conf = {f: (0.5 if raw[f] else 0.0) for f in ALL_FIELDS}
    return build_invoice(raw, conf, {}, [], text, method="heuristic")


def from_spreadsheet(mapped: MappedInvoice, source_text: str) -> ExtractedInvoice:
    """Spreadsheet rows are already structured: values are copied, not generated, so no grounding needed."""
    conf = {f: (1.0 if mapped.fields.get(f) else 0.0) for f in ALL_FIELDS}
    ev = {f: f"rows {mapped.source_rows[0]}-{mapped.source_rows[-1]}" for f in ALL_FIELDS if mapped.fields.get(f)}
    return build_invoice(mapped.fields, conf, ev, mapped.line_items, source_text, method="spreadsheet",
                         check_grounding=False)


def extract_invoice(text: str) -> ExtractedInvoice | None:
    """Use Gemini when configured, otherwise the regex baseline."""
    if llm_mod.get_llm() is not None:
        return extract_with_llm(text)
    return extract_heuristic(text)
