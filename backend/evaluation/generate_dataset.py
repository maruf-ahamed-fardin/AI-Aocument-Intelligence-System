"""Generate the labeled evaluation dataset.

    python -m evaluation.generate_dataset --out evaluation/dataset --seed 2026

Writes the files plus labels.json: {filename: {"category", "file_type", "expect": "success"|"failure",
"invoices": [ground truth...]}}. Deterministic for a given seed."""
import argparse
import json
import random
import shutil
from pathlib import Path

from faker import Faker

from evaluation import synth

FIXTURES = Path(__file__).resolve().parents[1] / "tests" / "fixtures"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="evaluation/dataset")
    ap.add_argument("--seed", type=int, default=2026)
    ap.add_argument("--profile", choices=["full", "small"], default="full",
                    help="small fits the Gemini free tier (~20 requests/day per model)")
    args = ap.parse_args()
    small = args.profile == "small"
    n_clean, n_scans, n_multi, n_large, n_sheet = (7, 6, 5, 0, 3) if small else (17, 12, 8, 40, 5)

    out = Path(args.out)
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    rng = random.Random(args.seed)
    Faker.seed(args.seed)
    fake = Faker(["en_US", "en_GB", "de_DE"])
    labels: dict[str, dict] = {}
    counter = iter(range(1, 100000))

    def new(error=None):
        return synth.make_invoice(rng, fake, next(counter), error)

    def label(name, category, file_type, invoices, expect="success", has_lines=True):
        truths = [i.truth() for i in invoices]
        if not has_lines:  # the file does not contain line items, so none are expected
            for t in truths:
                t["line_items"] = []
        labels[name] = {"category": category, "file_type": file_type, "expect": expect, "invoices": truths}

    # 1. Digital PDFs: 17 clean + 3 with injected errors
    errors = [None] * n_clean + ["total_mismatch", "line_math", "missing_customer"]
    for k, err in enumerate(errors):
        inv = new(err)
        name = f"digital_{k:02d}{'_' + err if err else ''}.pdf"
        synth.render_pdf(inv, out / name, two_pages=(k % 6 == 5))
        label(name, "digital_pdf", "pdf", [inv])

    # 2. Scanned documents (images and image-only PDFs) with increasing degradation
    scans = [("png", "light"), ("png", "medium"), ("png", "medium"), ("png", "heavy"),
             ("jpg", "light"), ("jpg", "medium"), ("jpg", "heavy"),
             ("tiff", "medium"), ("tiff", "medium"),
             ("pdf", "light"), ("pdf", "medium"), ("pdf", "heavy")]
    if small:  # one of each format, mixed degradation
        scans = [("png", "light"), ("png", "heavy"), ("jpg", "medium"), ("tiff", "medium"), ("pdf", "light"),
                 ("pdf", "heavy")][:n_scans]
    for k, (fmt, level) in enumerate(scans):
        inv = new()
        two = fmt in ("tiff", "pdf") and k % 2 == 0 and len(inv.line_items) >= 2
        pages = synth.pdf_to_scans(synth.render_pdf(inv, two_pages=two), rng, level=level)
        name = f"scan_{k:02d}_{level}.{fmt}"
        synth.save_scan(pages, out / name, fmt)
        label(name, f"scanned_{'pdf' if fmt == 'pdf' else 'image'}", "pdf" if fmt == "pdf" else "image", [inv])

    # 3. Multi-invoice PDFs (segmentation)
    multi = [new() for _ in range(n_multi)]
    synth.render_multi_pdf(multi, out / f"multi_{n_multi:02d}_invoices.pdf", rng)
    label(f"multi_{n_multi:02d}_invoices.pdf", "multi_invoice_pdf", "pdf", multi)
    if n_large:
        large = [new() for _ in range(n_large)]
        synth.render_multi_pdf(large, out / f"multi_{n_large}_invoices.pdf", rng)
        label(f"multi_{n_large}_invoices.pdf", "multi_invoice_pdf", "pdf", large)

    # 4. Spreadsheets
    for k in range(2):
        invs = [new() for _ in range(n_sheet)]
        synth.write_ledger_xlsx(invs, out / f"ledger_{k}.xlsx")
        label(f"ledger_{k}.xlsx", "spreadsheet", "xlsx", invs)
    invs = [new() for _ in range(n_sheet)]
    synth.write_ledger_csv(invs, out / "ledger_us.csv", delimiter=",", encoding="utf-8")
    label("ledger_us.csv", "spreadsheet", "csv", invs, has_lines=False)
    invs = [new() for _ in range(n_sheet)]
    synth.write_ledger_csv(invs, out / "ledger_eu.csv", delimiter=";", encoding="cp1252")
    label("ledger_eu.csv", "spreadsheet", "csv", invs, has_lines=False)
    shutil.copy(FIXTURES / "ledger.xls", out / "ledger_legacy.xls")
    labels["ledger_legacy.xls"] = {"category": "spreadsheet", "file_type": "xls", "expect": "success", "invoices": [
        {"invoice_number": "XLS-1001", "invoice_date": "2026-03-05", "supplier_name": "Alpha Supplies Ltd",
         "customer_name": "Beta Corp", "subtotal": "100.00", "tax": "15.00", "total": "115.00", "currency": "USD",
         "line_items": [], "injected_error": None},
        {"invoice_number": "XLS-1002", "invoice_date": "2026-03-07", "supplier_name": "Gamma Traders",
         "customer_name": "Delta LLC", "subtotal": "250.50", "tax": "0.00", "total": "250.50", "currency": "EUR",
         "line_items": [], "injected_error": None}]}

    # 5. Broken files: must fail cleanly with a clear reason
    base = synth.render_pdf(new())
    synth.write_truncated_pdf(base, out / "broken_truncated.pdf")
    label("broken_truncated.pdf", "broken", "pdf", [], expect="failure_or_repair")
    synth.write_garbage_pdf(out / "broken_garbage.pdf", rng)
    label("broken_garbage.pdf", "broken", "pdf", [], expect="failure")
    synth.write_encrypted_pdf(base, out / "broken_encrypted.pdf")
    label("broken_encrypted.pdf", "broken", "pdf", [], expect="failure")
    (out / "broken_empty.pdf").write_bytes(b"")
    label("broken_empty.pdf", "broken", "pdf", [], expect="failure")
    (out / "broken_not_a_pdf.pdf").write_bytes(b"MZ\x90\x00" + bytes(rng.getrandbits(8) for _ in range(2000)))
    label("broken_not_a_pdf.pdf", "broken", "pdf", [], expect="failure")
    (out / "broken_image.png").write_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 64)
    label("broken_image.png", "broken", "image", [], expect="failure")

    # 6. Demo pair for cross-verification (not part of the labeled evaluation): the ledger lists the
    #    PDF's invoices, one with a different total, plus one invoice that has no PDF.
    demo = out / "demo_crossverify"
    demo.mkdir()
    pair = [new() for _ in range(3)]
    synth.render_multi_pdf(pair[:2], demo / "invoices.pdf", rng)
    pair[1].total += 25
    synth.write_ledger_xlsx(pair, demo / "ledger.xlsx")

    (out / "labels.json").write_text(json.dumps(labels, indent=2), encoding="utf-8")
    n_inv = sum(len(v["invoices"]) for v in labels.values())
    print(f"Wrote {len(labels)} files with {n_inv} labeled invoices to {out}")


if __name__ == "__main__":
    main()
