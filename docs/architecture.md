# Architecture

## Components

```mermaid
flowchart LR
    U[User / browser] --> FE[Next.js frontend :3000]
    FE -->|REST, X-API-Key| API[FastAPI :8000]
    API -->|metadata, results, search| PG[(PostgreSQL 17 + pgvector)]
    API -->|original files| FS[(File storage volume)]
    API -->|enqueue job| R[(Redis broker)]
    R --> WD[Celery worker: default queue<br/>ingest, extract, validate, index]
    R --> WO[Celery workers: ocr queue<br/>scale horizontally]
    WD -->|chord: fan out page batches| R
    WO --> FS
    WO --> PG
    WD --> PG
    WD -->|structured extraction, embeddings| G[Gemini API]
    WO -->|vision OCR fallback| G
```

* **API** never does slow work. It validates and stores the upload, writes a `documents` row and enqueues a job.
* **Workers** run the pipeline. OCR runs on its own queue (`ocr`) because it is CPU-bound;
  extraction and orchestration run on `default` because LLM calls are I/O-bound.
  `docker compose up --scale worker-ocr=4` adds OCR capacity without touching anything else.
* **PostgreSQL** holds everything: metadata, page text, invoices, issues, audit log, and the search
  index (GIN full-text index + pgvector HNSW index). One database instead of a separate vector store
  keeps operations simple and lets search filters join directly with invoice fields.

## Processing pipeline

```mermaid
flowchart TD
    A[Upload] --> B{Magic-byte type check<br/>size limit, SHA-256}
    B -- rejected --> X[400 with reason]
    B -- PDF / image / sheet --> C[Stage 1: ingest]
    C -->|PDF| C1[Text layer per page<br/>< 50 chars = scanned]
    C -->|image| C2[Frames incl. multi-page TIFF]
    C -->|xlsx/xls/csv| C3[All sheets, header-row detection,<br/>encoding + delimiter sniffing]
    C1 --> D[Stage 2: OCR batches of 20 pages<br/>in parallel workers]
    C2 --> D
    D --> D1[OpenCV: grayscale, upscale, denoise,<br/>deskew, adaptive threshold]
    D1 --> D2[Tesseract]
    D2 -- confidence < 60 or missing --> D3[Gemini vision transcription]
    D2 --> E
    D3 --> E
    C1 -- digital pages --> E[Stage 3: finalize]
    C3 --> E
    E --> E1[Split pages into invoices<br/>'Page k of N', invoice-number changes]
    E1 --> E2[Gemini structured output<br/>nullable fields, confidence, evidence]
    C3 -- recognised columns --> E3[Direct column mapping, no LLM]
    E2 --> F[Normalise: Decimal money, ISO dates, ISO currency]
    E3 --> F
    F --> G[Grounding check: every value must<br/>appear in the source text, else null + flag]
    G --> H[Validation rules + duplicate detection]
    H --> I[Chunk + embed pages for search]
    I --> J{Any error or<br/>review warning?}
    J -- yes --> K[needs_review]
    J -- no --> L[completed]
```

### Why these choices

| Decision | Reason |
| --- | --- |
| Python + FastAPI instead of NestJS | OCR (Tesseract, OpenCV), PDF (PyMuPDF), spreadsheets (pandas) and the Gemini SDK are Python. One language avoids a Node API + Python worker split. |
| Celery + Redis instead of BullMQ | The Python equivalent: retries with backoff, `acks_late` redelivery if a worker dies, chords for fan-out/fan-in. |
| Page-level OCR batches (chord) | A 1000-page scanned PDF becomes 50 independent jobs, so throughput scales with the number of OCR workers. Progress is updated as each batch lands. |
| Tesseract first, Gemini vision as fallback | Tesseract is free and local; the fallback handles very poor scans and keeps the system usable where Tesseract is not installed. The page records which engine produced its text. |
| Numbers kept as printed by the LLM, parsed in code | The model copies strings; code turns them into `Decimal`. This avoids float errors and lets the grounding check compare against the source. |
| Grounding check | The brief says "without inventing values". Prompting alone is not a guarantee, so any value that cannot be found in the document text is discarded and flagged. |
| Validation in code, not the LLM | Arithmetic checks must be deterministic and explainable to a reviewer. |
| Spreadsheet column mapping without LLM | Structured rows are copied exactly, which is cheaper, faster and 100% faithful; the LLM is only used for sheets with unrecognised layouts. |
| PostgreSQL + pgvector | One store for relational data, full-text and vector search; hybrid search uses reciprocal rank fusion. |
| LLM response cache (by hash of model + prompt + text) | Reprocessing a document does not pay for the same LLM call twice. |

## Reliability

* Every stage is idempotent: it deletes and rewrites its own outputs, so retries and reprocessing are safe.
* Transient LLM errors (429/5xx/timeouts) retry with exponential backoff inside the client and again at the task level.
* A page that cannot be OCR'd is marked `failed` and the rest of the document continues; a document fails only if no page is readable.
* Broken files (truncated, encrypted, random bytes, empty, wrong type) end as `failed` or `rejected` with a readable reason, and are listed in processing history. `POST /api/documents/{id}/reprocess` and `POST /api/jobs/reprocess-failed` retry them.
* Workers use `acks_late` + `reject_on_worker_lost`, so a crashed worker's job is redelivered.

## Security

* File type from magic bytes, not the extension; uploads are size-limited and streamed; stored under a UUID name (no user-controlled paths).
* Zip-bomb guard for XLSX, decompression-bomb guard for images, page limit for PDFs, `defusedxml` for spreadsheet XML.
* Encrypted PDFs are rejected rather than cracked; no macros are ever executed (pandas/openpyxl only read values).
* Optional API key (`X-API-Key`, constant-time comparison), per-client rate limiting, restrictive CORS, security headers.
* The backend container runs as an unprivileged user; secrets come from `.env`, never from code.
* Parameterised SQL only (SQLAlchemy); the full-text query uses `websearch_to_tsquery`, which is safe for user input.
* **Data privacy:** document text is sent to the Gemini API for extraction. For data that must not leave the company, set `LLM_ENABLED=false` (regex extraction + Tesseract) or replace `app/pipeline/llm.py` with a self-hosted model; the rest of the pipeline is unchanged.

Known limits: the rate limiter is in-memory per API process (move to Redis behind several replicas);
the frontend API key is visible to the browser, so it protects the demo deployment, not a public one
(a real deployment would put SSO/OAuth in front).
