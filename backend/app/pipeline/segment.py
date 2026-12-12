"""Split a multi-page document into invoices (a 1000-page PDF is usually many invoices joined)."""
import re
from dataclasses import dataclass

INVOICE_NO = re.compile(  # [ \t] not \s: label and number must be on the same line
    r"\b(?:invoice|inv|bill)[ \t]*(?P<label>no\.?|number|num\.?|#|id)?[ \t]*(?P<colon>[:#.])?[ \t]*"
    r"(?P<num>(?=[A-Z0-9\-/]*\d)[A-Z0-9][A-Z0-9\-/]{2,30})\b",
    re.IGNORECASE,
)
PAGE_OF = re.compile(r"\bpage\s+(\d{1,4})\s*(?:of|/)\s*(\d{1,4})\b", re.IGNORECASE)
NOT_NUMBERS = {"DATE", "NUMBER", "TOTAL", "TO", "NO"}


@dataclass
class Segment:
    page_start: int  # 1-based, inclusive
    page_end: int
    invoice_number_hint: str | None
    text: str


def find_invoice_number(text: str) -> str | None:
    """Invoice number from the header area. Labelled matches ('Invoice No: X', 'Invoice #X')
    win over bare ones ('INVOICE X')."""
    bare = None
    for m in INVOICE_NO.finditer(text[:3000]):
        num = m.group("num").strip("-/").upper()
        if num in NOT_NUMBERS or not any(ch.isdigit() for ch in num):
            continue
        if m.group("label") or m.group("colon"):
            return num
        bare = bare or num
    return bare


def page_position(text: str) -> tuple[int, int] | None:
    m = PAGE_OF.search(text)
    if not m:
        return None
    return int(m.group(1)), int(m.group(2))


def segment_pages(pages: list[tuple[int, str]]) -> list[Segment]:
    """pages: [(page_number, text)] in order. Rules, in priority order:
    - 'Page k of N' with k > 1 continues the current invoice; k == 1 starts a new one;
    - a different invoice number than the current one starts a new invoice;
    - a page with no clues (blank, terms, continuation) belongs to the current invoice."""
    segments: list[Segment] = []
    cur: dict | None = None

    def close():
        if cur is not None:
            segments.append(Segment(cur["start"], cur["end"], cur["number"], "\n\n".join(cur["texts"])))

    for number, text in pages:
        inv_no = find_invoice_number(text)
        pos = page_position(text)
        start_new = cur is None
        if not start_new:
            if pos is not None:
                start_new = pos[0] == 1
            elif inv_no is not None:
                start_new = cur["number"] is not None and inv_no != cur["number"]
        if start_new:
            close()
            cur = {"start": number, "end": number, "number": inv_no, "texts": [text]}
        else:
            cur["end"] = number
            cur["texts"].append(text)
            if cur["number"] is None and inv_no:
                cur["number"] = inv_no
    close()
    # Drop segments with no text at all (blank separator pages at the start).
    return [s for s in segments if s.text.strip()] or segments
