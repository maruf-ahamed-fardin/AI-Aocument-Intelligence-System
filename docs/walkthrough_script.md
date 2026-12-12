# Walkthrough recording script (about 8 minutes)

Before recording: `docker compose up --build`, open http://localhost:3000, and have these files from
`backend/evaluation/dataset/` ready (run `python -m evaluation.generate_dataset --profile small` in `backend/` first):
`digital_07_total_mismatch.pdf`, `scan_01_heavy.png`, `multi_05_invoices.pdf`, `ledger_0.xlsx`,
`broken_encrypted.pdf`.

1. **Problem and architecture (1 min).** Show `docs/architecture.md`: API, Redis queue, OCR workers,
   PostgreSQL + pgvector, Gemini. One sentence on why: OCR and LLM work never blocks the API; OCR scales by
   adding workers.
2. **Upload (1 min).** Drag all five files onto the dashboard at once. Point out the live progress bars and
   that the encrypted PDF fails with a clear reason instead of crashing.
3. **Scanned image (1 min).** Open `scan_01_heavy.png`: original next to the extracted fields; switch to
   "Extracted text" to show OCR output and which engine read it; show confidence colours and evidence quotes.
4. **Multi-invoice PDF (45 s).** Open `multi_05_invoices.pdf`: one PDF split into 5 invoices with page ranges.
5. **Validation and correction (1.5 min).** Open `digital_07_total_mismatch.pdf`: the TOTAL_MISMATCH error.
   Correct the total, save: the error disappears, the correction appears in the audit history, the
   document status changes. Show "Approve".
6. **No invented values (45 s).** Show `backend/prompts/extraction.md` and the grounding check
   (`extract.py: is_grounded`); mention the test that feeds invented values and checks they are removed.
7. **Search (1 min).** Search "office chairs" in hybrid mode; then a filter-only search by supplier or
   amount range; show the keyword vs semantic modes.
8. **Cross-verification (45 s).** Upload `demo_crossverify/invoices.pdf` and `demo_crossverify/ledger.xlsx`,
   then compare them: one invoice matches, one has a different total in the ledger, and one ledger invoice
   has no PDF.
9. **Tests and evaluation (1 min).** Show `docs/test_results.txt` and `docs/evaluation_report.md`; state the
   measured numbers and their limits (synthetic templates, small dataset due to the free-tier quota).
10. **API (15 s).** Show http://localhost:8000/docs.
