"""Run the real pipeline over the labeled dataset and measure it.

    python -m evaluation.run_eval --dataset evaluation/dataset --mode llm
    python -m evaluation.run_eval --dataset evaluation/dataset --mode heuristic   # regex baseline, no LLM

Every number in the report is measured here; nothing is estimated. Results go to
evaluation/results/<mode>/ (metrics.json, documents.csv, fields.csv)."""
import argparse
import csv
import hashlib
import json
import os
import statistics
import sys
import time
from collections import defaultdict
from decimal import Decimal
from pathlib import Path

FIELDS = ["invoice_number", "invoice_date", "supplier_name", "customer_name", "subtotal", "tax", "total", "currency"]
MONEY = {"subtotal", "tax", "total"}
EXPECTED_ISSUE = {"total_mismatch": "TOTAL_MISMATCH", "line_math": "LINE_ITEM_MATH",
                  "missing_customer": "MISSING_FIELD"}


def _setup_env(results: Path, mode: str) -> None:
    results.mkdir(parents=True, exist_ok=True)
    db = results / "eval.db"  # reused between runs so the LLM response cache survives
    os.environ["DATABASE_URL"] = f"sqlite:///{db.as_posix()}"
    os.environ["STORAGE_DIR"] = str(results / "storage")
    os.environ["CELERY_EAGER"] = "true"
    if mode == "heuristic":
        os.environ["LLM_ENABLED"] = "false"


def norm_name(s):
    from app.pipeline.normalize import supplier_key

    return supplier_key(s) if s else None


def field_correct(field: str, pred, truth) -> bool:
    if truth is None:
        return pred in (None, "")
    if pred in (None, ""):
        return False
    if field in MONEY:
        return abs(Decimal(str(pred)) - Decimal(truth)) <= Decimal("0.01")
    if field == "invoice_number":
        return "".join(c for c in str(pred).upper() if c.isalnum()) == "".join(c for c in truth.upper() if c.isalnum())
    if field in ("supplier_name", "customer_name"):
        return norm_name(str(pred)) == norm_name(truth)
    return str(pred).strip().upper() == str(truth).strip().upper()


def match_invoices(preds: list[dict], truths: list[dict]) -> list[tuple[dict | None, dict | None]]:
    """Pair predicted and true invoices by invoice number, then by order for the rest."""
    key = lambda n: "".join(c for c in (n or "").upper() if c.isalnum())  # noqa: E731
    pairs, used = [], set()
    for t in truths:
        hit = next((i for i, p in enumerate(preds) if i not in used and key(p["invoice_number"]) == key(t["invoice_number"])
                    and key(t["invoice_number"])), None)
        pairs.append([hit, t])
    rest = [i for i in range(len(preds)) if i not in {h for h, _ in pairs if h is not None}]
    for pair in pairs:
        if pair[0] is None and rest:
            pair[0] = rest.pop(0)
        if pair[0] is not None:
            used.add(pair[0])
    out = [(preds[h] if h is not None else None, t) for h, t in pairs]
    out += [(preds[i], None) for i in range(len(preds)) if i not in used]
    return out


def line_item_scores(pred_items: list[dict], true_items: list[dict]) -> tuple[int, int, int, int]:
    """Returns (true_positives, predicted, actual, amount_correct) matching on description."""
    from rapidfuzz import fuzz

    used, tp, amount_ok = set(), 0, 0
    for t in true_items:
        best, score = None, 0
        for j, p in enumerate(pred_items):
            if j in used:
                continue
            s = fuzz.token_set_ratio((p.get("description") or "").lower(), t["description"].lower())
            if s > score:
                best, score = j, s
        if best is not None and score >= 85:
            used.add(best)
            tp += 1
            if field_correct("total", pred_items[best].get("amount"), t["amount"]):
                amount_ok += 1
    return tp, len(pred_items), len(true_items), amount_ok


def pct(a, b):
    return round(100.0 * a / b, 1) if b else None


def _llm_stats() -> dict | None:
    """API calls vs cache hits: timings only reflect model latency when cache_hits is 0."""
    from app.pipeline import llm as llm_mod

    client = llm_mod.get_llm()
    return dict(client.stats) if client is not None else None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dataset", default="evaluation/dataset")
    ap.add_argument("--mode", choices=["llm", "heuristic"], default="llm")
    ap.add_argument("--results", default="evaluation/results")
    ap.add_argument("--only", default=None, help="comma-separated categories to run")
    ap.add_argument("--fresh", action="store_true",
                    help="clear the LLM response cache first, so timings include real model latency")
    args = ap.parse_args()

    dataset = Path(args.dataset).resolve()
    results = Path(args.results).resolve() / args.mode
    _setup_env(results, args.mode)
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

    from app.config import get_settings
    from app.db import init_db, session_scope
    from app.models import Document, Invoice
    from app.pipeline.detect import detect_file_kind
    from app.pipeline.errors import PipelineError
    from app.pipeline.ocr import tesseract_available
    from app.services.processing import process_document_inline

    init_db()
    from app.db import Base, engine
    with engine.begin() as conn:  # fresh results, keep llm_cache (re-runs don't pay twice)
        for table in reversed(Base.metadata.sorted_tables):
            if table.name != "llm_cache" or args.fresh:
                conn.execute(table.delete())
    settings = get_settings()
    labels = json.loads((dataset / "labels.json").read_text(encoding="utf-8"))
    only = set(args.only.split(",")) if args.only else None
    # Interleave categories so a run cut short by API quota still covers every file type.
    by_category: dict[str, list[str]] = defaultdict(list)
    for name, meta in labels.items():
        by_category[meta["category"]].append(name)
    order, queues = [], [list(v) for v in by_category.values()]
    while any(queues):
        for qu in queues:
            if qu:
                order.append(qu.pop(0))
    labels = {n: labels[n] for n in order}
    not_evaluated: list[dict] = []

    doc_rows, field_rows = [], []
    field_hits = defaultdict(lambda: [0, 0])            # field -> [correct, total]
    field_hits_by_cat = defaultdict(lambda: [0, 0])     # (category, field) -> [correct, total]
    inv_found = inv_expected = inv_spurious = 0
    li_tp = li_pred = li_true = li_amount = 0
    validation = {"injected": 0, "detected": 0, "clean": 0, "clean_flagged": 0, "clean_flag_reasons": defaultdict(int)}
    ocr_methods = defaultdict(int)
    started = time.perf_counter()

    for name, meta in labels.items():
        if only and meta["category"] not in only:
            continue
        path = dataset / name
        data = path.read_bytes()
        t0 = time.perf_counter()
        row = {"file": name, "category": meta["category"], "expect": meta["expect"], "pages": 0,
               "status": None, "error": None, "seconds": None, "invoices_expected": len(meta["invoices"]),
               "invoices_found": 0}
        try:
            kind = detect_file_kind(data, name)
        except PipelineError as exc:  # rejected at upload, as the API would
            row.update(status="rejected", error=str(exc), seconds=round(time.perf_counter() - t0, 3))
            doc_rows.append(row)
            print(f"{name:34s} rejected: {exc}")
            continue
        stored = Path(settings.storage_dir) / f"{hashlib.sha256(name.encode()).hexdigest()[:16]}{kind.extension}"
        stored.write_bytes(data)
        with session_scope() as db:
            doc = Document(filename=name, stored_path=str(stored), file_type=kind.file_type, mime_type=kind.mime_type,
                           size_bytes=len(data), sha256=hashlib.sha256(data).hexdigest() + name)
            db.add(doc)
            db.flush()
            doc_id = doc.id
        process_document_inline(doc_id)
        elapsed = time.perf_counter() - t0

        with session_scope() as db:
            doc = db.get(Document, doc_id)
            for p in doc.pages:
                ocr_methods[p.method] += 1
            preds = []
            for inv in doc.invoices:
                d = {f: getattr(inv, f) for f in FIELDS}
                d["line_items"] = [{"description": li.description, "amount": li.amount} for li in inv.line_items]
                d["issues"] = [(i.code, i.field) for i in inv.issues]
                d["status"] = inv.status
                preds.append(d)
            row.update(status=doc.status, error=doc.error, pages=doc.page_count or 0, seconds=round(elapsed, 3),
                       invoices_found=len(preds))
        if row["status"] == "failed" and "quota" in (row["error"] or "").lower():
            not_evaluated.append({"file": name, "category": meta["category"], "error": row["error"][:160]})
            print(f"{name:34s} NOT EVALUATED (LLM quota exhausted)")
            continue
        doc_rows.append(row)
        print(f"{name:34s} {row['status']:12s} {elapsed:6.1f}s  invoices {len(preds)}/{len(meta['invoices'])}"
              + (f"  [{row['error']}]" if row["error"] else ""))

        if not meta["invoices"]:
            continue
        inv_expected += len(meta["invoices"])
        for pred, truth in match_invoices(preds, meta["invoices"]):
            if truth is None:
                inv_spurious += 1
                continue
            if pred is None:
                for f in FIELDS:  # a missed invoice counts as wrong on every field
                    field_hits[f][1] += 1
                    field_hits_by_cat[(meta["category"], f)][1] += 1
                    field_rows.append({"file": name, "invoice": truth["invoice_number"], "field": f,
                                       "truth": truth[f], "predicted": None, "correct": False})
                continue
            inv_found += 1
            for f in FIELDS:
                ok = field_correct(f, pred[f], truth[f])
                field_hits[f][0] += ok
                field_hits[f][1] += 1
                field_hits_by_cat[(meta["category"], f)][0] += ok
                field_hits_by_cat[(meta["category"], f)][1] += 1
                field_rows.append({"file": name, "invoice": truth["invoice_number"], "field": f,
                                   "truth": truth[f], "predicted": None if pred[f] is None else str(pred[f]),
                                   "correct": ok})
            if truth["line_items"]:
                tp, np_, nt, amt = line_item_scores(pred["line_items"], truth["line_items"])
                li_tp, li_pred, li_true, li_amount = li_tp + tp, li_pred + np_, li_true + nt, li_amount + amt
            codes = {c for c, _ in pred["issues"]}
            if truth.get("injected_error"):
                validation["injected"] += 1
                expected = EXPECTED_ISSUE[truth["injected_error"]]
                hit = expected in codes and (expected != "MISSING_FIELD" or ("MISSING_FIELD", "customer_name") in pred["issues"])
                validation["detected"] += hit
            else:
                validation["clean"] += 1
                if pred["status"] == "needs_review":
                    validation["clean_flagged"] += 1
                    for c, fld in pred["issues"]:
                        if c != "DUPLICATE_INVOICE":
                            validation["clean_flag_reasons"][f"{c}:{fld}"] += 1

    total_time = time.perf_counter() - started
    # ---------- aggregate ----------
    processed = [r for r in doc_rows if r["expect"] == "success"]
    ok_docs = [r for r in processed if r["status"] in ("completed", "needs_review")]
    broken = [r for r in doc_rows if r["expect"] != "success"]
    clean_fail = [r for r in broken if r["status"] in ("failed", "rejected")]
    repaired = [r for r in broken if r["expect"] == "failure_or_repair" and r["status"] in ("completed", "needs_review")]
    unexpected_fail = [r for r in processed if r["status"] in ("failed", "rejected")]
    secs = [r["seconds"] for r in ok_docs]
    per_page = [r["seconds"] / r["pages"] for r in ok_docs if r["pages"]]
    by_cat = defaultdict(list)
    for r in ok_docs:
        by_cat[r["category"]].append(r)

    def q(vals, p):
        if not vals:
            return None
        vals = sorted(vals)
        return round(vals[min(len(vals) - 1, int(round(p * (len(vals) - 1))))], 2)

    fields_total = [sum(v[0] for v in field_hits.values()), sum(v[1] for v in field_hits.values())]
    metrics = {
        "mode": args.mode,
        "llm_model": settings.gemini_model if args.mode == "llm" else None,
        "ocr_engine": ("tesseract" if tesseract_available() else "none") +
                      (" + gemini vision fallback" if args.mode == "llm" and settings.ocr_vision_fallback else ""),
        "dataset": {"files_evaluated": len(doc_rows), "labeled_invoices_evaluated": inv_expected,
                    "pages": sum(r["pages"] for r in doc_rows), "files_in_dataset": len(labels)},
        "not_evaluated_quota": not_evaluated,
        "documents": {
            "expected_to_succeed": len(processed), "succeeded": len(ok_docs),
            "success_rate_pct": pct(len(ok_docs), len(processed)),
            "unexpected_failures": [{"file": r["file"], "error": r["error"]} for r in unexpected_fail],
            "failure_rate_pct": pct(len(unexpected_fail), len(processed)),
            "broken_files": len(broken), "broken_failed_cleanly": len(clean_fail), "broken_repaired": len(repaired),
            "broken_handled_pct": pct(len(clean_fail) + len(repaired), len(broken)),
        },
        "invoice_detection": {"expected": inv_expected, "found": inv_found, "spurious": inv_spurious,
                              "recall_pct": pct(inv_found, inv_expected),
                              "precision_pct": pct(inv_found, inv_found + inv_spurious)},
        "field_accuracy_pct": {f: pct(*field_hits[f]) for f in FIELDS},
        "overall_field_accuracy_pct": pct(*fields_total),
        "field_accuracy_by_category_pct": {
            cat: {f: pct(*field_hits_by_cat[(cat, f)]) for f in FIELDS}
            for cat in sorted({c for c, _ in field_hits_by_cat})},
        "line_items": {"precision_pct": pct(li_tp, li_pred), "recall_pct": pct(li_tp, li_true),
                       "amount_accuracy_pct": pct(li_amount, li_tp), "true_items": li_true},
        "validation": {"injected_errors": validation["injected"], "detected": validation["detected"],
                       "detection_rate_pct": pct(validation["detected"], validation["injected"]),
                       "clean_invoices": validation["clean"], "clean_flagged_for_review": validation["clean_flagged"],
                       "false_review_rate_pct": pct(validation["clean_flagged"], validation["clean"]),
                       "false_review_reasons": dict(validation["clean_flag_reasons"])},
        "timing_seconds": {
            "total_run": round(total_time, 1),
            "per_document_p50": q(secs, 0.5), "per_document_p95": q(secs, 0.95),
            "per_page_p50": q(per_page, 0.5), "per_page_p95": q(per_page, 0.95),
            "per_document_mean_by_category": {c: round(statistics.mean(r["seconds"] for r in rs), 2)
                                              for c, rs in sorted(by_cat.items())},
        },
        "pages_by_method": dict(ocr_methods),
        "llm_requests": _llm_stats(),
    }
    (results / "metrics.json").write_text(json.dumps(metrics, indent=2, default=str), encoding="utf-8")
    with open(results / "documents.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=list(doc_rows[0].keys()))
        w.writeheader()
        w.writerows(doc_rows)
    with open(results / "fields.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=["file", "invoice", "field", "truth", "predicted", "correct"])
        w.writeheader()
        w.writerows(field_rows)
    print(json.dumps({k: metrics[k] for k in ("documents", "invoice_detection", "overall_field_accuracy_pct",
                                              "field_accuracy_pct", "line_items", "validation", "timing_seconds")},
                     indent=2, default=str))


if __name__ == "__main__":
    main()
