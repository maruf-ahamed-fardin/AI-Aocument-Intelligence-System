# Database schema

PostgreSQL 17 with the `pgvector` extension. Tables are defined in `backend/app/models.py` and created
by `app.db.init_db()` at startup. The full DDL is in [`schema.sql`](schema.sql), generated from the models.

```mermaid
erDiagram
    documents ||--o{ pages : "has"
    documents ||--o{ processing_events : "history"
    documents ||--o{ invoices : "contains"
    documents ||--o{ text_chunks : "indexed as"
    invoices ||--o{ line_items : "has"
    invoices ||--o{ validation_issues : "flagged with"
    invoices ||--o{ corrections : "audit log"
    documents ||--o{ cross_verifications : "left / right"

    documents {
        varchar id PK "UUID"
        varchar filename
        varchar stored_path "storage/<uuid>.<ext>"
        varchar file_type "pdf|image|xlsx|xls|csv"
        varchar sha256 "exact-duplicate detection"
        varchar status "queued|processing|completed|needs_review|failed"
        float progress "0-100"
        int page_count
        int pages_done
        text error
        varchar duplicate_of_id
        int attempts
        int processing_ms
        timestamptz created_at
    }
    pages {
        int id PK
        varchar document_id FK
        int page_number "page, frame or sheet (1-based)"
        varchar sheet_name
        varchar method "text|ocr|vision|spreadsheet|failed"
        text text
        float ocr_confidence "Tesseract mean, 0-100"
    }
    processing_events {
        int id PK
        varchar document_id FK
        varchar step "upload|ingest|ocr|extract|index|complete|reprocess"
        varchar status "started|succeeded|failed|info"
        text message
        int duration_ms
        int attempt
    }
    invoices {
        varchar id PK
        varchar document_id FK
        int invoice_index
        int page_start
        int page_end
        varchar invoice_number
        varchar invoice_date "ISO yyyy-mm-dd"
        varchar supplier_name
        varchar customer_name
        numeric subtotal "NUMERIC(18,4)"
        numeric tax
        numeric total
        varchar currency "ISO 4217"
        json field_confidence "field -> 0..1"
        json evidence "field -> source quote"
        json raw_values "field -> text as printed"
        varchar extraction_method "llm|spreadsheet|heuristic"
        varchar status "ok|needs_review|approved"
        bool corrected
    }
    line_items {
        int id PK
        varchar invoice_id FK
        int position
        text description
        numeric quantity
        numeric unit_price
        numeric amount
    }
    validation_issues {
        int id PK
        varchar invoice_id FK
        varchar code "e.g. TOTAL_MISMATCH"
        varchar field
        varchar severity "error|warning"
        text message
    }
    corrections {
        int id PK
        varchar invoice_id FK
        varchar field
        text old_value
        text new_value
        varchar reviewer
        timestamptz created_at
    }
    text_chunks {
        int id PK
        varchar document_id FK
        int page_number
        int chunk_index
        text content "GIN to_tsvector index"
        vector embedding "vector(768), HNSW cosine index"
        varchar embedding_model
    }
    cross_verifications {
        varchar id PK
        varchar left_document_id FK
        varchar right_document_id FK
        varchar status "match|mismatch"
        json summary
        json result "per-invoice field comparison"
    }
    llm_cache {
        varchar key PK "sha256(model, prompt, input)"
        varchar model
        json response
    }
```

## Design notes

* **Money is `NUMERIC(18,4)`**, never float. The API returns amounts as strings ("1234.50") so no precision is lost in JSON.
* **Dates are ISO strings** (`yyyy-mm-dd`), so range filters compare as text and the original printed form is kept in `raw_values`.
* **`field_confidence`, `evidence`, `raw_values`** keep the explanation for every value next to it: reviewers see where a value came from, and the grounding check can be audited.
* **Validation issues are rows, not JSON**, so "all invoices with TOTAL_MISMATCH" is one indexed query.
* **`corrections` is append-only**: every manual edit and approval is recorded with old value, new value, reviewer and time.
* **`processing_events`** is the processing history (one row per step attempt with duration), which is also what the UI timeline shows.
* **Search**: keyword search uses a GIN index on `to_tsvector('english', content)` with `websearch_to_tsquery`; semantic search uses an HNSW index on `embedding` with cosine distance; hybrid search fuses the two rankings (reciprocal rank fusion). Structured filters (supplier, date range, amount range, currency, status) join `text_chunks` to `invoices`.
* **Duplicates**: exact file duplicates via `documents.sha256`; duplicate invoices via (normalised supplier, `invoice_number`).
* Deleting a document cascades to all its rows.
