"""Turn raw strings into typed values: money as Decimal, ISO dates, ISO currency codes."""
import re
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

CURRENCY_SYMBOLS = {
    "€": "EUR", "£": "GBP", "¥": "JPY", "₹": "INR", "৳": "BDT", "₩": "KRW", "₽": "RUB",
    "₺": "TRY", "₫": "VND", "₱": "PHP", "฿": "THB", "₦": "NGN", "₪": "ILS", "zł": "PLN",
}
AMBIGUOUS_SYMBOLS = {"$": "USD", "kr": "SEK", "R": "ZAR", "Fr": "CHF"}
CURRENCY_WORDS = {
    "dollar": "USD", "dollars": "USD", "euro": "EUR", "euros": "EUR", "pound": "GBP", "pounds": "GBP",
    "taka": "BDT", "tk": "BDT", "rupee": "INR", "rupees": "INR", "yen": "JPY", "us$": "USD", "usd$": "USD",
    "a$": "AUD", "au$": "AUD", "c$": "CAD", "ca$": "CAD", "s$": "SGD", "hk$": "HKD", "nz$": "NZD",
}
ISO_CURRENCIES = {
    "USD", "EUR", "GBP", "JPY", "CNY", "INR", "BDT", "AUD", "CAD", "CHF", "SEK", "NOK", "DKK", "PLN",
    "CZK", "HUF", "RON", "BGN", "TRY", "RUB", "ZAR", "BRL", "MXN", "ARS", "CLP", "COP", "PEN", "SGD",
    "HKD", "NZD", "KRW", "TWD", "THB", "MYR", "IDR", "PHP", "VND", "PKR", "LKR", "NPR", "AED", "SAR",
    "QAR", "KWD", "BHD", "OMR", "EGP", "NGN", "KES", "GHS", "MAD", "ILS", "UAH",
}

_AMOUNT_CHARS = re.compile(r"[^\d,.\-()]")
AMOUNT_IN_TEXT = re.compile(r"(?<![\w.])-?\(?\d{1,3}(?:[ ,.' ]\d{3})*(?:[.,]\d{1,4})?\)?(?![\w])|(?<![\w.])-?\d+(?:[.,]\d{1,4})?(?![\w])")


def parse_amount(value) -> Decimal | None:
    """Parse '1,234.56', '1.234,56', '€ 99', '(12.00)', '1 234,5' ... into Decimal. None if not a number."""
    if value is None:
        return None
    if isinstance(value, (int, Decimal)):
        return Decimal(value)
    if isinstance(value, float):
        return Decimal(str(value))
    s = str(value).strip()
    if not s:
        return None
    negative = s.startswith("-") or (s.startswith("(") and s.endswith(")")) or s.endswith("-")
    s = s.replace(" ", " ").replace("'", "")
    s = re.sub(r"(?<=\d) (?=\d{3}\b)", "", s)  # '1 234' thousands separator
    s = _AMOUNT_CHARS.sub("", s).replace("(", "").replace(")", "").replace("-", "")
    if not s or not re.search(r"\d", s):
        return None
    last_dot, last_comma = s.rfind("."), s.rfind(",")
    if last_dot >= 0 and last_comma >= 0:
        if last_comma > last_dot:  # 1.234,56
            s = s.replace(".", "").replace(",", ".")
        else:  # 1,234.56
            s = s.replace(",", "")
    elif last_comma >= 0:
        decimals = len(s) - last_comma - 1
        if s.count(",") == 1 and decimals in (1, 2):  # 12,5 / 12,50 -> decimal comma
            s = s.replace(",", ".")
        else:  # 1,234 / 1,234,567 -> thousands
            s = s.replace(",", "")
    elif s.count(".") > 1:  # 1.234.567
        s = s.replace(".", "")
    # A single dot is always read as a decimal point ('1.234' -> 1.234).
    try:
        d = Decimal(s)
    except InvalidOperation:
        return None
    return -d if negative else d


def amounts_in_text(text: str) -> set[Decimal]:
    """Every number in the text, read both with and without space as a thousands separator
    ('3 251,04' may be qty 3 + price 251,04, or 3251.04)."""
    found: set[Decimal] = set()
    for m in AMOUNT_IN_TEXT.finditer(text):
        token = m.group(0)
        pieces = [token] + (token.split() if " " in token or " " in token else [])
        for piece in pieces:
            d = parse_amount(piece)
            if d is not None:
                found.add(abs(d).quantize(Decimal("0.01")))
    return found


_DATE_FORMATS = [
    "%Y-%m-%d", "%Y/%m/%d", "%Y.%m.%d", "%d %B %Y", "%d %b %Y", "%B %d %Y", "%b %d %Y",
    "%d-%b-%Y", "%d-%B-%Y", "%d-%b-%y", "%Y%m%d", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M:%S",
]


def parse_date(value, day_first: bool = True) -> str | None:
    """Return ISO yyyy-mm-dd or None. Numeric dd/mm vs mm/dd uses day_first unless unambiguous."""
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    s = str(value).strip().replace(",", " ")
    s = re.sub(r"(\d)(st|nd|rd|th)\b", r"\1", s, flags=re.I)
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"^(mon|tue|wed|thu|fri|sat|sun)[a-z]* ", "", s, flags=re.I)
    if not s:
        return None
    for fmt in _DATE_FORMATS:
        try:
            return datetime.strptime(s, fmt).date().isoformat()
        except ValueError:
            continue
    m = re.fullmatch(r"(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})", s)
    if m:
        a, b, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if y < 100:
            y += 2000
        if a > 12:
            d, mo = a, b
        elif b > 12:
            mo, d = a, b
        else:
            d, mo = (a, b) if day_first else (b, a)
        try:
            return date(y, mo, d).isoformat()
        except ValueError:
            return None
    return None


def normalize_currency(value, context: str = "") -> tuple[str | None, bool]:
    """Return (ISO code or None, ambiguous). '$' alone maps to USD but is flagged ambiguous."""
    if value is None and not context:
        return None, False
    s = str(value or "").strip()
    up = s.upper()
    if up in ISO_CURRENCIES:
        return up, False
    m = re.search(r"\b([A-Z]{3})\b", up)
    if m and m.group(1) in ISO_CURRENCIES:
        return m.group(1), False
    low = s.lower()
    for word, code in CURRENCY_WORDS.items():
        if low == word or re.search(rf"(?<![a-z]){re.escape(word)}(?![a-z])", low):
            return code, False
    for sym, code in CURRENCY_SYMBOLS.items():
        if sym in s:
            return code, False
    for sym, code in AMBIGUOUS_SYMBOLS.items():
        if s == sym or (sym == "$" and "$" in s):
            return code, True
    if context and not s:
        return normalize_currency(context)
    return None, False


def normalize_text(value) -> str | None:
    if value is None:
        return None
    s = re.sub(r"\s+", " ", str(value)).strip()
    return s or None


def normalize_invoice_number(value) -> str | None:
    s = normalize_text(value)
    if not s:
        return None
    return s.strip(" #:.").upper() or None


def supplier_key(name: str | None) -> str:
    """Normalised supplier name for duplicate detection."""
    if not name:
        return ""
    s = name.casefold()  # casefold: "GEISSLER" == "Geißler"
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    s = re.sub(r"\b(inc|llc|ltd|limited|gmbh|co|corp|corporation|company|plc|pvt|private|sa|ag|bv)\b", " ", s)
    return re.sub(r"\s+", " ", s).strip()
