# AI Document Intelligence System: Assignment Breakdown

Prepared 12 December 2026. Source: `Ai Engineer Task 1.3.pdf`.

## 1. What they actually want

This is a 5-day take-home for an AI Engineer role. They want a full working product, not a notebook or a single LLM call:

**Upload anything → extract text (OCR if needed) → AI pulls invoice fields → validate the maths → store in a database → search → a human reviews and corrects it in a web UI.**

The scenario: a company gets thousands of financial documents a day (invoices, receipts, scanned PDFs, images, Excel, CSV), and some PDFs run to about 1000 pages. Staff currently do four things by hand:

1. Read the invoice details
2. Check the maths
3. Type the data into internal systems
4. Cross-check documents: PDF against PDF, and PDF against Excel

### What is really being graded

| Phrase in the brief | What it means |
| --- | --- |
| "without inventing values" | They are testing whether you can stop LLM hallucination. Missing data must come back as `null`, never a guess. |
| "actual measured metrics", "actual extraction accuracy" | Real accuracy measured against a labeled dataset. No made-up numbers. Many candidates skip this. |
| "~1000 pages" | Scale. 1000 pages cannot go through one synchronous request: you need background jobs, page-level parallelism and progress tracking. |
| "pdf-pdf / pdf-excel cross verification" | Appears only in the scenario, not in the 7 tasks. A hidden requirement; doing it sets you apart. |
| "poor image quality, corrupted files" | Failure handling: never crash, record why a file failed, allow reprocessing. |
| "explain their design decisions" | Your reasoning counts as much as the code. |
| "performance, scalability, reliability, security" | Retries, idempotent jobs, file validation, auth and rate limits. |

### Deliverables (due in 5 days)

1. Git repository with source code
2. README and setup instructions
3. Architecture diagram and database schema
4. Working backend API and frontend
5. PDF, image, Excel and CSV processing pipelines
6. Automated tests and test results
7. Evaluation report with actual measured metrics
8. Recorded walkthrough of the working application
9. AI prompts and disclosure of AI-assisted development

## 2. How to build it

Recommended: an all-Python backend (FastAPI + Celery workers), PostgreSQL with pgvector, and a Next.js frontend, all started with one `docker-compose` command. The brief allows alternatives as long as the choices are explained.

### Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Backend API | Python + FastAPI | OCR, pandas and LLM SDKs are all Python. NestJS plus a Python worker means two languages and more glue. |
| Background jobs | Celery (or RQ / Dramatiq) + Redis | Python equivalent of BullMQ: retries, progress, horizontal workers. |
| Database | PostgreSQL + pgvector | One database for metadata, full-text search and vector search. Fewer moving parts. |
| File storage | Local volume or MinIO (S3-compatible) | Shows it is cloud-ready. |
| PDF text | PyMuPDF (fast) + pdfplumber (tables) | |
| OCR | Tesseract, or PaddleOCR / docTR (more accurate), with OpenCV preprocessing | |
| Spreadsheets | pandas + openpyxl (xlsx), xlrd (xls), CSV with encoding/delimiter detection | |
| LLM | Claude / OpenAI / Gemini with structured JSON output | |
| Embeddings | bge-small or all-MiniLM locally (free), or an API | |
| Frontend | Next.js + Tailwind (+ shadcn/ui) | |
| Deployment | docker-compose | Essential on Windows: Tesseract and Poppler are painful to install natively. |

### Architecture

The UI talks only to the API. The API stores files, writes to Postgres and puts jobs on the Redis queue; workers do the slow OCR, parsing, LLM and validation work and write results back.

```mermaid
flowchart LR
    UI[Next.js UI] --> API[FastAPI]
    API --> DB[(PostgreSQL + pgvector)]
    API --> Q[Redis queue]
    API --> FS[File storage: MinIO / disk]
    Q --> W[Workers: OCR / parse / LLM / validate / embed]
    W --> DB
    W --> FS
```

### Task 1: Document processing

- Detect file type from magic bytes, not the extension. Enforce size limits. Compute a SHA-256 hash to catch exact duplicate files.
- For each PDF page, decide digital vs scanned: if PyMuPDF finds fewer than about 50 characters on a page, treat it as scanned. Real PDFs are often mixed.
- Scanned pages and images: render at 300 DPI → OpenCV preprocessing (grayscale, deskew, denoise, adaptive threshold) → OCR. Keep the OCR confidence scores.
- TIFF: loop over every frame (multi-page TIFFs exist).
- Excel: read all sheets and detect the header row (real sheets have titles and blank rows above the table). CSV: detect encoding with `charset-normalizer` and delimiter with `csv.Sniffer`.
- Corrupted files: try repair with `pikepdf`. Catch encrypted PDFs, empty files and zip bombs in xlsx. Mark the file `FAILED` with the reason; never crash.

### Hidden step: splitting big PDFs

A 1000-page PDF is almost certainly many invoices joined together, so the system must detect where each invoice starts. Use heuristics (an "Invoice No" header, a new invoice number, a "page 1 of N" pattern) plus a cheap LLM check per page. This is one of the hardest parts and the brief never mentions it.

### Task 2: AI extraction

- Pydantic schema where every field is nullable and carries `value`, `confidence`, `source_page` and an `evidence` snippet.
- LLM structured output or tool calling at temperature 0. The prompt says: "If not present, return null. Never guess."
- **Grounding check** (a differentiator): after extraction, confirm each value really appears in the source text. If not, set it to null or flag it. This directly proves "without inventing values".
- Normalization: `Decimal` for money (never float); handle `1.234,56` vs `1,234.56`; ISO dates; currency symbols to ISO codes (`$` is ambiguous, so flag it).
- Spreadsheets with clear columns can often be mapped without the LLM: cheaper and fully accurate.

### Task 3: Validation

Validation runs as rules in plain code, not the LLM:

- Required fields missing
- Values that don't parse as numbers, or negative numbers
- Each line item: `qty × unit_price ≈ line_total`
- `Σ line_totals ≈ subtotal`
- `subtotal + tax ≈ total` (tolerance ±0.01)
- Tax rate is plausible
- Date is valid and not in the future
- Duplicates: same file hash, same supplier + invoice number, or fuzzy (same supplier + total + date)
- Any error or low-confidence field → status `NEEDS_REVIEW`

### Cross-verification (from the scenario)

- **PDF vs Excel:** match invoice numbers between extracted invoices and spreadsheet rows (for example a ledger or purchase report), compare total, date and supplier, and report mismatches.
- **PDF vs PDF:** for example invoice vs purchase order or delivery note, or two copies of the same invoice. Compare fields and line items.

### Task 4: REST API

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/documents` | Multi-file upload |
| GET | `/documents` | List with filters |
| GET | `/documents/{id}` | Status, progress %, errors |
| GET | `/documents/{id}/results` | Extracted data |
| PATCH | `/invoices/{id}` | Manual correction, written to an audit log |
| POST | `/documents/{id}/reprocess` | Retry a failed job |
| GET | `/search` | `q`, `mode=keyword\|semantic`, supplier, date range, min total |
| POST | `/cross-verify` | Compare documents |

Add API-key or JWT auth, rate limiting, and the OpenAPI page FastAPI generates for free.

### Task 5: Database

| Table | Holds |
| --- | --- |
| `documents` | File, hash, type, status, page count |
| `pages` | Text, OCR confidence, method |
| `processing_jobs` / `processing_history` | Each step, timings, errors, retry count |
| `invoices` | Extracted fields plus confidence |
| `line_items` | One row per invoice line |
| `validation_issues` | Rule, severity, message |
| `corrections` | Who changed what, old value → new value |
| `text_chunks` | Embedding `vector(384)` plus `tsvector` |
| `cross_verifications` | Matched documents and mismatches |

Search: Postgres full-text search plus SQL filters for keywords; pgvector for semantic search; optionally combined as hybrid search.

### Task 6: Frontend

- **Upload:** drag-and-drop, multiple files
- **Documents list:** live progress via polling or SSE, status badges
- **Detail view:** PDF or image viewer side by side with editable extracted fields; validation errors in red, low-confidence fields in yellow
- **Search** page

### Task 7: Testing and evaluation

- pytest unit tests for each parser, the validators and the API endpoints, plus failure cases: corrupted PDF, empty file, wrong extension, password-protected file, LLM timeout. Mock the LLM in unit tests.
- **Labeled dataset:** generate 50–100 synthetic invoices with code (reportlab / Faker), which gives ground-truth JSON automatically. Make "scanned" versions (render to image, add blur, rotation, noise) and Excel/CSV versions. Add public data: SROIE, CORD, FATURA (Kaggle / HuggingFace).
- Report field-level accuracy (exact match after normalization), line-item precision and recall, processing time per page (p50 / p95), success and failure rates, broken down by file type.

## 3. What you'll need

- Docker Desktop (essential on Windows), Python 3.11+, Node 20+, Git
- An LLM API key and some budget. For 1000-page tests, use a cheap fast model for page classification and a stronger one for extraction.
- Sample documents: generated synthetically, plus public datasets
- Screen-recording software (OBS or Loom) for the walkthrough
- Mermaid or draw.io for the architecture diagram and ER diagram

## 4. Difficulties and risks

The biggest risk is scope: this is weeks of work done properly, so a working end-to-end system beats a perfect half-system.

| Risk | Why it is hard | Mitigation |
| --- | --- | --- |
| Scope vs 5 days | Seven tasks plus nine deliverables | Get the pipeline working end to end before polishing the UI |
| 1000-page PDFs | Tesseract takes about 1–3 s per page, so one worker needs 20–50 minutes | Page-level jobs across parallel workers; stream pages instead of loading everything into memory |
| Splitting big PDFs into invoices | Not mentioned in the brief; boundaries are ambiguous | Heuristics plus a cheap per-page LLM check |
| Line items from scanned tables | Hardest extraction; accuracy will be lowest | Report it honestly in the evaluation |
| Hallucination and number formats | European decimals, currency symbols, OCR mix-ups like 0/O and 1/l | Grounding check, normalization, nullable fields |
| No labeled data given | Accuracy cannot be measured without ground truth | Synthetic invoice generator plus SROIE / CORD / FATURA |
| Vague cross-verification | Brief doesn't say what is compared with what | Ask, or state the assumption in the README |
| Windows setup | Tesseract, Poppler and Celery (no official Windows support) | Run everything in Docker |
| LLM cost and rate limits | Many pages, many calls | Cache by file hash, retries with backoff |
| Data privacy | Financial documents sent to an external LLM API | Mention it and a local-model option in the README |
| AI disclosure | Claude Code is being used | Disclose honestly; keep the extraction prompts in a `prompts/` folder |

## 5. 5-day plan

| Day | Work |
| --- | --- |
| 1 | docker-compose (API, worker, Postgres, Redis, MinIO), database schema, upload endpoint, parsers for all file types, digital/scanned detection |
| 2 | OCR with preprocessing, big-PDF splitting, LLM extraction with schema and grounding, normalization |
| 3 | Validation rules, duplicates, cross-verification, search (full-text + pgvector), correction and reprocess APIs |
| 4 | Next.js frontend: upload, progress, detail / review / edit, search |
| 5 | Tests, synthetic dataset and evaluation script with real metrics, README, diagrams, walkthrough video, AI disclosure |

## 6. Questions to ask the company

- [ ] What exactly should cross-verification compare: invoice vs purchase order, or invoice vs a ledger spreadsheet?
- [ ] Is an LLM API key provided, or is there a budget?
- [ ] Are cloud OCR services (AWS Textract, Azure Document Intelligence) allowed, or must OCR be self-built?
- [ ] Can they share any sample documents?
