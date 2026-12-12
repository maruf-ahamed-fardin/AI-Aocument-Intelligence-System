"""Synthetic invoice generator with ground truth.

Produces digital PDFs (3 layouts, US and European number formats), "scanned" versions
(rendered to images with rotation, blur, noise and JPEG artefacts), multi-invoice PDFs,
Excel/CSV ledgers, and deliberately broken files. Every file comes with its expected values."""
import io
import random
from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import numpy as np
import pymupdf
from faker import Faker
from PIL import Image, ImageFilter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

CENT = Decimal("0.01")
CURRENCIES = [("USD", "$"), ("EUR", "€"), ("GBP", "£"), ("BDT", "BDT"), ("INR", "INR")]
PRODUCTS = [
    "Consulting services", "Cloud hosting (monthly)", "Office chairs", "Laptop stand", "Printer toner",
    "Software licence", "Maintenance contract", "Network switch 24-port", "Training workshop", "Delivery charge",
    "A4 paper (box)", "Website redesign", "Security audit", "Data backup service", "USB-C cables",
    "Monitor 27 inch", "Translation services", "Cleaning services", "Catering", "Legal advice (hours)",
]


@dataclass
class SynthInvoice:
    invoice_number: str
    invoice_date: date
    supplier_name: str
    supplier_address: str
    customer_name: str
    customer_address: str
    currency: str
    symbol: str
    line_items: list[dict]
    subtotal: Decimal
    tax_rate: Decimal
    tax: Decimal
    total: Decimal
    number_format: str = "us"   # us: 1,234.56  eu: 1.234,56
    date_format: str = "iso"
    layout: int = 0
    injected_error: str | None = None
    missing: list[str] = field(default_factory=list)

    def truth(self) -> dict:
        """Expected extraction output (what is printed on the document)."""
        t = {
            "invoice_number": self.invoice_number,
            "invoice_date": self.invoice_date.isoformat(),
            "supplier_name": self.supplier_name,
            "customer_name": self.customer_name,
            "subtotal": f"{self.subtotal:.2f}",
            "tax": f"{self.tax:.2f}",
            "total": f"{self.total:.2f}",
            "currency": self.currency,
            "line_items": [{k: (f"{v:.2f}" if isinstance(v, Decimal) and k != "quantity" else
                                (str(v) if isinstance(v, (int, Decimal)) else v))
                            for k, v in li.items()} for li in self.line_items],
            "injected_error": self.injected_error,
        }
        for m in self.missing:
            t[m] = None
        return t


def fmt_money(v: Decimal, style: str) -> str:
    s = f"{v:,.2f}"
    if style == "eu":
        s = s.replace(",", "X").replace(".", ",").replace("X", ".")
    return s


def fmt_date(d: date, style: str) -> str:
    return {
        "iso": d.isoformat(),
        "long": d.strftime("%d %B %Y"),
        "us_long": d.strftime("%B %d, %Y"),
        "dmy": d.strftime("%d/%m/%Y") if d.day > 12 else d.strftime("%d %b %Y"),
        "dot": d.strftime("%d.%m.%Y") if d.day > 12 else d.strftime("%d-%b-%Y"),
    }[style]


def make_invoice(rng: random.Random, fake: Faker, idx: int, error: str | None = None) -> SynthInvoice:
    cur, sym = rng.choice(CURRENCIES)
    n_items = rng.randint(1, 7)
    items = []
    for desc in rng.sample(PRODUCTS, n_items):
        qty = rng.choice([1, 1, 2, 3, 4, 5, 10, 12, 20])
        price = Decimal(rng.randint(500, 250000)) / 100
        amount = (price * qty).quantize(CENT, ROUND_HALF_UP)
        items.append({"description": desc, "quantity": qty, "unit_price": price, "amount": amount})
    subtotal = sum((i["amount"] for i in items), Decimal(0))
    rate = Decimal(rng.choice(["0", "5", "7.5", "10", "15", "20"]))
    tax = (subtotal * rate / 100).quantize(CENT, ROUND_HALF_UP)
    total = subtotal + tax
    prefix = rng.choice(["INV", "INV-", "IN", "BL", "F"])
    number = f"{prefix}{rng.randint(2024, 2026)}-{idx:05d}" if "-" not in prefix else f"{prefix}{rng.randint(10000, 99999)}"
    inv = SynthInvoice(
        invoice_number=number,
        invoice_date=date(2026, 1, 1) + timedelta(days=rng.randint(0, 330)),
        supplier_name=fake.company(), supplier_address=fake.address().replace("\n", ", "),
        customer_name=fake.company(), customer_address=fake.address().replace("\n", ", "),
        currency=cur, symbol=sym, line_items=items, subtotal=subtotal, tax_rate=rate, tax=tax, total=total,
        number_format="eu" if cur == "EUR" and rng.random() < 0.7 else "us",
        date_format=rng.choice(["iso", "long", "us_long", "dmy", "dot"]),
        layout=rng.randint(0, 2), injected_error=error,
    )
    if error == "total_mismatch":
        inv.total = inv.total + Decimal(rng.choice(["10.00", "1.00", "100.00"]))
    elif error == "line_math":
        li = inv.line_items[0]
        li["amount"] = li["amount"] + Decimal("5.00")
        inv.subtotal = sum((i["amount"] for i in inv.line_items), Decimal(0))
        inv.tax = (inv.subtotal * rate / 100).quantize(CENT, ROUND_HALF_UP)
        inv.total = inv.subtotal + inv.tax
    elif error == "missing_customer":
        inv.missing.append("customer_name")
    return inv


# ---------------- PDF rendering ----------------
def _draw_invoice(c: canvas.Canvas, inv: SynthInvoice, page_label: str | None = None,
                  items: list[dict] | None = None, show_totals: bool = True) -> None:
    W, H = A4
    m = lambda v: fmt_money(v, inv.number_format)  # noqa: E731
    cur_label = inv.symbol if inv.layout != 1 else inv.currency
    items = inv.line_items if items is None else items
    y = H - 25 * mm
    if inv.layout == 0:
        c.setFont("Helvetica-Bold", 16); c.drawString(20 * mm, y, inv.supplier_name)
        c.setFont("Helvetica", 9); c.drawString(20 * mm, y - 6 * mm, inv.supplier_address[:90])
        c.setFont("Helvetica-Bold", 22); c.drawRightString(W - 20 * mm, y, "INVOICE")
        c.setFont("Helvetica", 10)
        c.drawRightString(W - 20 * mm, y - 8 * mm, f"Invoice No: {inv.invoice_number}")
        c.drawRightString(W - 20 * mm, y - 13 * mm, f"Invoice Date: {fmt_date(inv.invoice_date, inv.date_format)}")
        y -= 30 * mm
        if "customer_name" not in inv.missing:
            c.setFont("Helvetica-Bold", 10); c.drawString(20 * mm, y, "Bill To:")
            c.setFont("Helvetica", 10); c.drawString(20 * mm, y - 5 * mm, inv.customer_name)
            c.setFont("Helvetica", 9); c.drawString(20 * mm, y - 10 * mm, inv.customer_address[:90])
    elif inv.layout == 1:
        c.setFillColor(colors.HexColor("#1f3a5f")); c.rect(0, H - 40 * mm, W, 40 * mm, fill=1, stroke=0)
        c.setFillColor(colors.white)
        c.setFont("Helvetica-Bold", 20); c.drawString(20 * mm, H - 20 * mm, "Tax Invoice")
        c.setFont("Helvetica", 11); c.drawString(20 * mm, H - 28 * mm, inv.supplier_name)
        c.setFillColor(colors.black)
        y = H - 52 * mm
        c.setFont("Helvetica", 10)
        c.drawString(20 * mm, y, f"Invoice #: {inv.invoice_number}")
        c.drawString(20 * mm, y - 5 * mm, f"Date of issue: {fmt_date(inv.invoice_date, inv.date_format)}")
        c.drawString(20 * mm, y - 10 * mm, f"Currency: {inv.currency}")
        if "customer_name" not in inv.missing:
            c.drawString(110 * mm, y, "Customer:")
            c.setFont("Helvetica-Bold", 10); c.drawString(110 * mm, y - 5 * mm, inv.customer_name)
        c.setFont("Helvetica", 9); c.drawString(20 * mm, y - 18 * mm, f"Supplier address: {inv.supplier_address[:80]}")
    else:
        c.setFont("Helvetica", 9); c.drawString(20 * mm, y + 5 * mm, inv.supplier_address[:90])
        c.setFont("Times-Bold", 18); c.drawString(20 * mm, y - 4 * mm, inv.supplier_name.upper())
        c.setFont("Times-Roman", 11)
        c.drawString(20 * mm, y - 14 * mm, f"INVOICE NUMBER {inv.invoice_number}")
        c.drawString(110 * mm, y - 14 * mm, f"DATE {fmt_date(inv.invoice_date, inv.date_format)}")
        if "customer_name" not in inv.missing:
            c.drawString(20 * mm, y - 22 * mm, f"Sold to: {inv.customer_name}")
        y -= 10 * mm
    if page_label:
        c.setFont("Helvetica", 8); c.drawRightString(W - 20 * mm, 12 * mm, page_label)

    # table
    y = H - 100 * mm
    c.setFont("Helvetica-Bold", 10)
    cols = [20 * mm, 115 * mm, 140 * mm, 170 * mm]
    heads = ["Description", "Qty", "Unit Price", "Amount"]
    c.drawString(cols[0], y, heads[0])
    for x, h in zip(cols[1:], heads[1:]):
        c.drawRightString(x + 15 * mm, y, h)
    c.line(20 * mm, y - 2 * mm, W - 20 * mm, y - 2 * mm)
    c.setFont("Helvetica", 10)
    for li in items:
        y -= 7 * mm
        c.drawString(cols[0], y, li["description"])
        c.drawRightString(cols[1] + 15 * mm, y, str(li["quantity"]))
        c.drawRightString(cols[2] + 15 * mm, y, m(li["unit_price"]))
        c.drawRightString(cols[3] + 15 * mm, y, m(li["amount"]))
    if not show_totals:
        c.setFont("Helvetica-Oblique", 9); c.drawString(20 * mm, y - 10 * mm, "Continued on next page")
        return
    y -= 6 * mm
    c.line(110 * mm, y, W - 20 * mm, y)
    rows = [("Subtotal", inv.subtotal), (f"Tax ({inv.tax_rate}%)" if inv.layout != 2 else f"VAT {inv.tax_rate}%", inv.tax)]
    c.setFont("Helvetica", 10)
    for label, val in rows:
        y -= 6 * mm
        c.drawString(115 * mm, y, label)
        c.drawRightString(W - 20 * mm, y, f"{cur_label} {m(val)}")
    y -= 8 * mm
    c.setFont("Helvetica-Bold", 12)
    c.drawString(115 * mm, y, "Total Due" if inv.layout == 0 else "TOTAL")
    c.drawRightString(W - 20 * mm, y, f"{cur_label} {m(inv.total)}")
    c.setFont("Helvetica", 8)
    c.drawString(20 * mm, 20 * mm, "Payment terms: 30 days. Thank you for your business.")


def render_pdf(inv: SynthInvoice, path: Path | None = None, two_pages: bool = False) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    _draw_pages(c, inv, two_pages)
    c.save()
    data = buf.getvalue()
    if path:
        Path(path).write_bytes(data)
    return data


def _draw_pages(c: canvas.Canvas, inv: SynthInvoice, two_pages: bool) -> None:
    if two_pages and len(inv.line_items) >= 2:
        half = len(inv.line_items) // 2
        _draw_invoice(c, inv, "Page 1 of 2", inv.line_items[:half], show_totals=False)
        c.showPage()
        _draw_invoice(c, inv, "Page 2 of 2", inv.line_items[half:], show_totals=True)
    else:
        _draw_invoice(c, inv, "Page 1 of 1")
    c.showPage()


def render_multi_pdf(invoices: list[SynthInvoice], path: Path, rng: random.Random) -> list[tuple[int, int]]:
    """Several invoices in one PDF (some spanning two pages). Returns page ranges."""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    ranges, page = [], 1
    for inv in invoices:
        two = rng.random() < 0.3 and len(inv.line_items) >= 2
        _draw_pages(c, inv, two)
        n = 2 if two else 1
        ranges.append((page, page + n - 1))
        page += n
    c.save()
    Path(path).write_bytes(buf.getvalue())
    return ranges


# ---------------- scans ----------------
def degrade(img: Image.Image, rng: random.Random, level: str = "medium") -> Image.Image:
    angle = {"light": 0.7, "medium": 1.8, "heavy": 3.5}[level] * (rng.random() * 2 - 1)
    img = img.convert("L").rotate(angle, resample=Image.BICUBIC, expand=True, fillcolor=255)
    blur = {"light": 0.3, "medium": 0.7, "heavy": 1.1}[level]
    img = img.filter(ImageFilter.GaussianBlur(blur))
    arr = np.asarray(img).astype(np.float32)
    sigma = {"light": 4, "medium": 10, "heavy": 18}[level]
    arr += np.random.default_rng(rng.randint(0, 10**6)).normal(0, sigma, arr.shape)
    arr = arr * {"light": 0.98, "medium": 0.93, "heavy": 0.88}[level] + 8  # greyish paper
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    out = io.BytesIO()
    img.save(out, format="JPEG", quality={"light": 85, "medium": 60, "heavy": 40}[level])
    return Image.open(io.BytesIO(out.getvalue())).convert("L")


def pdf_to_scans(pdf_bytes: bytes, rng: random.Random, dpi: int = 200, level: str = "medium") -> list[Image.Image]:
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    pages = []
    for p in doc:
        pix = p.get_pixmap(dpi=dpi, colorspace=pymupdf.csGRAY)
        img = Image.frombytes("L", (pix.width, pix.height), pix.samples)
        pages.append(degrade(img, rng, level))
    return pages


def save_scan(pages: list[Image.Image], path: Path, fmt: str) -> None:
    path = Path(path)
    if fmt == "pdf":  # image-only PDF, like a scanner produces
        pages[0].save(path, format="PDF", save_all=True, append_images=pages[1:], resolution=200)
    elif fmt == "tiff":
        pages[0].save(path, format="TIFF", save_all=True, append_images=pages[1:], compression="tiff_lzw")
    elif fmt == "png":
        pages[0].save(path, format="PNG")
    else:
        pages[0].save(path, format="JPEG", quality=80)


# ---------------- spreadsheets ----------------
def write_ledger_xlsx(invoices: list[SynthInvoice], path: Path) -> None:
    import pandas as pd

    head = pd.DataFrame([{
        "Invoice No": i.invoice_number, "Invoice Date": i.invoice_date.isoformat(), "Vendor": i.supplier_name,
        "Customer": None if "customer_name" in i.missing else i.customer_name,
        "Subtotal": float(i.subtotal), "VAT": float(i.tax), "Total": float(i.total), "Currency": i.currency,
    } for i in invoices])
    lines = pd.DataFrame([{
        "Invoice Number": i.invoice_number, "Description": li["description"], "Qty": li["quantity"],
        "Unit Price": float(li["unit_price"]), "Line Total": float(li["amount"]),
    } for i in invoices for li in i.line_items])
    with pd.ExcelWriter(path, engine="openpyxl") as xw:
        # Title rows above the table to exercise header detection.
        pd.DataFrame([["Accounts payable ledger"], ["Exported 2026-12-01"]]).to_excel(
            xw, sheet_name="Invoices", header=False, index=False)
        head.to_excel(xw, sheet_name="Invoices", startrow=3, index=False)
        lines.to_excel(xw, sheet_name="Line items", index=False)


def write_ledger_csv(invoices: list[SynthInvoice], path: Path, delimiter: str = ";",
                     encoding: str = "cp1252") -> None:
    rows = ["Invoice Number;Date;Supplier;Customer;Net Amount;Tax;Grand Total;Currency".replace(";", delimiter)]
    style = "eu" if delimiter == ";" else "us"  # European CSVs use ';' and decimal commas
    for i in invoices:
        vals = [i.invoice_number, fmt_date(i.invoice_date, "iso"), i.supplier_name,
                "" if "customer_name" in i.missing else i.customer_name,
                fmt_money(i.subtotal, style), fmt_money(i.tax, style), fmt_money(i.total, style), i.currency]
        vals = [f'"{v}"' if delimiter in v or '"' in v else v for v in vals]
        rows.append(delimiter.join(vals))
    Path(path).write_bytes(("\n".join(rows) + "\n").encode(encoding, errors="replace"))


# ---------------- broken files ----------------
def write_truncated_pdf(pdf_bytes: bytes, path: Path) -> None:
    Path(path).write_bytes(pdf_bytes[: len(pdf_bytes) // 3])


def write_garbage_pdf(path: Path, rng: random.Random) -> None:
    Path(path).write_bytes(b"%PDF-1.7\n" + bytes(rng.getrandbits(8) for _ in range(4000)))


def write_encrypted_pdf(pdf_bytes: bytes, path: Path) -> None:
    import pikepdf

    with pikepdf.open(io.BytesIO(pdf_bytes)) as pdf:
        pdf.save(path, encryption=pikepdf.Encryption(owner="owner-secret", user="user-secret", R=6))
