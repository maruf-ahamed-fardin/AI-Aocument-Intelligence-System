"""Excel / CSV parsing: every sheet, header-row detection, encoding/delimiter sniffing,
and direct mapping of invoice-shaped tables to invoices without the LLM."""
import csv
import io
import re
from dataclasses import dataclass, field
from pathlib import Path

import pandas as pd
from charset_normalizer import from_bytes

from app.pipeline.errors import CorruptedFileError, safe_reason


@dataclass
class Sheet:
    name: str
    frame: pd.DataFrame  # header applied, all values as strings (None for empty)
    header_row: int  # 0-based row index of the header in the original sheet


@dataclass
class MappedInvoice:
    fields: dict[str, str | None]
    line_items: list[dict[str, str | None]] = field(default_factory=list)
    source_rows: list[int] = field(default_factory=list)


COLUMN_SYNONYMS: dict[str, list[str]] = {
    "invoice_number": ["invoice number", "invoice no", "invoice #", "invoice num", "inv no", "inv #",
                       "invoice id", "inv number", "invoice", "bill no", "bill number", "document no"],
    "invoice_date": ["invoice date", "date", "inv date", "bill date", "issue date", "document date"],
    "supplier_name": ["supplier", "supplier name", "vendor", "vendor name", "seller", "from", "issuer"],
    "customer_name": ["customer", "customer name", "client", "client name", "buyer", "bill to", "sold to"],
    "subtotal": ["subtotal", "sub total", "net amount", "net", "amount before tax", "net total"],
    "tax": ["tax", "vat", "gst", "tax amount", "vat amount", "sales tax"],
    "total": ["total", "grand total", "total amount", "amount due", "invoice total", "gross amount",
              "total due", "invoice amount"],
    "currency": ["currency", "curr", "ccy"],
    "description": ["description", "item", "item description", "product", "service", "details", "particulars"],
    "quantity": ["quantity", "qty", "units", "hours"],
    "unit_price": ["unit price", "price", "rate", "unit cost", "price per unit"],
    "amount": ["amount", "line total", "line amount", "extended price", "line value"],
}
HEADER_FIELDS = ["invoice_number", "invoice_date", "supplier_name", "customer_name", "subtotal", "tax",
                 "total", "currency"]
LINE_FIELDS = ["description", "quantity", "unit_price", "amount"]


def read_spreadsheet(path: str | Path, file_type: str) -> list[Sheet]:
    path = Path(path)
    try:
        if file_type == "csv":
            raw_frames = {"CSV": _read_csv(path)}
        else:
            engine = "openpyxl" if file_type == "xlsx" else "calamine"
            raw_frames = pd.read_excel(path, sheet_name=None, header=None, dtype=object, engine=engine)
    except CorruptedFileError:
        raise
    except Exception as exc:
        raise CorruptedFileError(f"Could not read spreadsheet: {safe_reason(exc)}") from exc

    sheets = []
    for name, raw in raw_frames.items():
        raw = raw.dropna(how="all").dropna(axis=1, how="all")
        if raw.empty:
            continue
        raw = _strings(raw)
        hdr = detect_header_row(raw)
        frame = raw.iloc[hdr + 1:].copy()
        frame.columns = _unique_columns([_clean(raw.iloc[hdr, j]) for j in range(raw.shape[1])])
        frame = frame.dropna(how="all")  # index keeps the original 0-based sheet row numbers
        sheets.append(Sheet(name=str(name), frame=frame, header_row=int(raw.index[hdr])))
    if not sheets:
        raise CorruptedFileError("Spreadsheet contains no data")
    return sheets


def _read_csv(path: Path) -> pd.DataFrame:
    data = path.read_bytes()
    if not data.strip():
        raise CorruptedFileError("CSV file is empty")
    best = from_bytes(data[:256 * 1024]).best()
    encoding = best.encoding if best else "utf-8"
    text = data.decode(encoding, errors="replace").lstrip("﻿")
    try:
        delimiter = csv.Sniffer().sniff(text[:16384], delimiters=",;\t|").delimiter
    except csv.Error:
        delimiter = ","
    return pd.read_csv(io.StringIO(text), sep=delimiter, header=None, dtype=str, keep_default_na=False,
                       skip_blank_lines=True, on_bad_lines="warn", engine="python").replace("", None)


def _strings(df: pd.DataFrame) -> pd.DataFrame:
    """All cells as str, empty cells as None (pandas 3 would otherwise turn None back into NaN)."""
    return pd.DataFrame([[_cell_to_str(v) for v in row] for row in df.itertuples(index=False)],
                        columns=list(range(df.shape[1])), index=df.index, dtype=object)


def _clean(v) -> str | None:
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return None
    return v if isinstance(v, str) else str(v)


def _cell_to_str(v) -> str | None:
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return None
    if isinstance(v, pd.Timestamp):
        return v.date().isoformat()
    if hasattr(v, "isoformat") and not isinstance(v, str):
        return v.isoformat()[:10]
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    s = str(v).strip()
    return s or None


def _is_number(s: str | None) -> bool:
    return isinstance(s, str) and bool(s) and bool(re.fullmatch(r"[-+(]?[\d.,\s]+\)?%?", s))


def detect_header_row(raw: pd.DataFrame, scan: int = 25) -> int:
    """The header is the first row (within `scan`) that is mostly filled with non-numeric text
    and is followed by data. Title rows above the table are skipped."""
    ncols = raw.shape[1]
    best, best_score = 0, -1.0
    for i in range(min(scan, len(raw))):
        row = [v for v in map(_clean, raw.iloc[i].tolist()) if v is not None]
        if len(row) < max(2, int(ncols * 0.5)):
            continue
        texty = sum(1 for v in row if not _is_number(v))
        known = sum(1 for v in row if _canonical(v) is not None)
        score = texty / len(row) + known * 0.5 + len(row) / ncols * 0.25
        if score > best_score:
            best, best_score = i, score
        if known >= 2:
            return i
    return best


def _unique_columns(cols: list) -> list[str]:
    seen: dict[str, int] = {}
    out = []
    for j, c in enumerate(cols):
        name = str(c).strip() if c is not None else f"column_{j + 1}"
        if name in seen:
            seen[name] += 1
            name = f"{name}_{seen[name]}"
        else:
            seen[name] = 0
        out.append(name)
    return out


def _canonical(col: str | None) -> str | None:
    if not col:
        return None
    c = re.sub(r"[_\-]+", " ", str(col).lower())
    c = re.sub(r"[^a-z0-9# ]", "", c).strip()
    c = re.sub(r"\s+", " ", c)
    for key, names in COLUMN_SYNONYMS.items():
        if c in names:
            return key
    return None


def column_map(frame: pd.DataFrame) -> dict[str, str]:
    """canonical field -> actual column name (first match wins)."""
    mapping: dict[str, str] = {}
    for col in frame.columns:
        key = _canonical(col)
        if key and key not in mapping:
            mapping[key] = col
    # 'amount' as the only money column on an invoice-level sheet means total
    if "amount" in mapping and "total" not in mapping and "description" not in mapping:
        mapping["total"] = mapping.pop("amount")
    return mapping


def map_invoices(sheet: Sheet) -> list[MappedInvoice] | None:
    """Map a sheet straight to invoices when its columns are recognisable. Returns None otherwise.

    Two shapes are handled:
    - one row per invoice (invoice_number + total columns), e.g. a ledger;
    - one row per line item with an invoice_number column, grouped into invoices.
    """
    cmap = column_map(sheet.frame)
    if "invoice_number" not in cmap or not ({"total", "amount", "subtotal"} & cmap.keys()):
        return None
    has_lines = "description" in cmap and ("amount" in cmap or "unit_price" in cmap)
    invoices: dict[str, MappedInvoice] = {}
    order: list[str] = []
    for idx, series in sheet.frame.iterrows():
        row = {k: _clean(v) for k, v in series.items()}
        number = row.get(cmap["invoice_number"])
        if not number:
            continue
        number = str(number).strip()
        if number not in invoices:
            fields = {f: (row.get(cmap[f]) if f in cmap else None) for f in HEADER_FIELDS}
            invoices[number] = MappedInvoice(fields=fields)
            order.append(number)
        inv = invoices[number]
        inv.source_rows.append(int(idx) + 1)  # 1-based row number in the sheet
        for f in HEADER_FIELDS:  # fill blanks from later rows of the same invoice
            if not inv.fields.get(f) and f in cmap and row.get(cmap[f]):
                inv.fields[f] = row.get(cmap[f])
        if has_lines:
            inv.line_items.append({f: (row.get(cmap[f]) if f in cmap else None) for f in LINE_FIELDS})
    return [invoices[n] for n in order] or None


def sheet_to_text(sheet: Sheet, max_rows: int = 5000) -> str:
    """Plain-text rendering used for search, embeddings and LLM fallback."""
    lines = [f"Sheet: {sheet.name}", " | ".join(str(c) for c in sheet.frame.columns)]
    for _, row in sheet.frame.head(max_rows).iterrows():
        lines.append(" | ".join(_clean(v) or "" for v in row.tolist()))
    return "\n".join(lines)
