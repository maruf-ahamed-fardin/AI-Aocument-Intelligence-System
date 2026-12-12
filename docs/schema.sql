-- Generated from backend/app/models.py (PostgreSQL dialect). Tables are created by app.db.init_db().
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE documents (
	id VARCHAR(36) NOT NULL, 
	filename VARCHAR(512) NOT NULL, 
	stored_path VARCHAR(1024) NOT NULL, 
	file_type VARCHAR(16) NOT NULL, 
	mime_type VARCHAR(128) NOT NULL, 
	size_bytes INTEGER NOT NULL, 
	sha256 VARCHAR(64) NOT NULL, 
	status VARCHAR(16) NOT NULL, 
	progress FLOAT NOT NULL, 
	page_count INTEGER, 
	pages_done INTEGER NOT NULL, 
	error TEXT, 
	duplicate_of_id VARCHAR(36), 
	attempts INTEGER NOT NULL, 
	processing_ms INTEGER, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id)
);
CREATE INDEX ix_documents_created_at ON documents (created_at);
CREATE INDEX ix_documents_file_type ON documents (file_type);
CREATE INDEX ix_documents_sha256 ON documents (sha256);
CREATE INDEX ix_documents_status ON documents (status);

CREATE TABLE llm_cache (
	key VARCHAR(64) NOT NULL, 
	model VARCHAR(64) NOT NULL, 
	response JSON NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (key)
);

CREATE TABLE cross_verifications (
	id VARCHAR(36) NOT NULL, 
	left_document_id VARCHAR(36) NOT NULL, 
	right_document_id VARCHAR(36) NOT NULL, 
	status VARCHAR(16) NOT NULL, 
	summary JSON NOT NULL, 
	result JSON NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(left_document_id) REFERENCES documents (id) ON DELETE CASCADE, 
	FOREIGN KEY(right_document_id) REFERENCES documents (id) ON DELETE CASCADE
);
CREATE INDEX ix_cross_verifications_left_document_id ON cross_verifications (left_document_id);
CREATE INDEX ix_cross_verifications_right_document_id ON cross_verifications (right_document_id);

CREATE TABLE invoices (
	id VARCHAR(36) NOT NULL, 
	document_id VARCHAR(36) NOT NULL, 
	invoice_index INTEGER NOT NULL, 
	page_start INTEGER, 
	page_end INTEGER, 
	sheet_name VARCHAR(255), 
	invoice_number VARCHAR(128), 
	invoice_date VARCHAR(10), 
	supplier_name VARCHAR(512), 
	customer_name VARCHAR(512), 
	subtotal NUMERIC(18, 4), 
	tax NUMERIC(18, 4), 
	total NUMERIC(18, 4), 
	currency VARCHAR(3), 
	field_confidence JSON NOT NULL, 
	evidence JSON NOT NULL, 
	raw_values JSON NOT NULL, 
	extraction_method VARCHAR(16) NOT NULL, 
	status VARCHAR(16) NOT NULL, 
	corrected BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(document_id) REFERENCES documents (id) ON DELETE CASCADE
);
CREATE INDEX ix_invoices_document_id ON invoices (document_id);
CREATE INDEX ix_invoices_invoice_date ON invoices (invoice_date);
CREATE INDEX ix_invoices_invoice_number ON invoices (invoice_number);
CREATE INDEX ix_invoices_status ON invoices (status);
CREATE INDEX ix_invoices_supplier_name ON invoices (supplier_name);
CREATE INDEX ix_invoices_total ON invoices (total);

CREATE TABLE pages (
	id SERIAL NOT NULL, 
	document_id VARCHAR(36) NOT NULL, 
	page_number INTEGER NOT NULL, 
	sheet_name VARCHAR(255), 
	method VARCHAR(16) NOT NULL, 
	text TEXT NOT NULL, 
	ocr_confidence FLOAT, 
	needs_ocr BOOLEAN NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(document_id) REFERENCES documents (id) ON DELETE CASCADE
);
CREATE INDEX ix_pages_document_id ON pages (document_id);

CREATE TABLE processing_events (
	id SERIAL NOT NULL, 
	document_id VARCHAR(36) NOT NULL, 
	step VARCHAR(32) NOT NULL, 
	status VARCHAR(16) NOT NULL, 
	message TEXT, 
	duration_ms INTEGER, 
	attempt INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(document_id) REFERENCES documents (id) ON DELETE CASCADE
);
CREATE INDEX ix_processing_events_document_id ON processing_events (document_id);

CREATE TABLE text_chunks (
	id SERIAL NOT NULL, 
	document_id VARCHAR(36) NOT NULL, 
	page_number INTEGER NOT NULL, 
	chunk_index INTEGER NOT NULL, 
	content TEXT NOT NULL, 
	embedding VECTOR(768), 
	embedding_model VARCHAR(64), 
	PRIMARY KEY (id), 
	FOREIGN KEY(document_id) REFERENCES documents (id) ON DELETE CASCADE
);
CREATE INDEX ix_text_chunks_document_id ON text_chunks (document_id);

CREATE TABLE corrections (
	id SERIAL NOT NULL, 
	invoice_id VARCHAR(36) NOT NULL, 
	field VARCHAR(64) NOT NULL, 
	old_value TEXT, 
	new_value TEXT, 
	reviewer VARCHAR(128), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(invoice_id) REFERENCES invoices (id) ON DELETE CASCADE
);
CREATE INDEX ix_corrections_invoice_id ON corrections (invoice_id);

CREATE TABLE line_items (
	id SERIAL NOT NULL, 
	invoice_id VARCHAR(36) NOT NULL, 
	position INTEGER NOT NULL, 
	description TEXT, 
	quantity NUMERIC(18, 4), 
	unit_price NUMERIC(18, 4), 
	amount NUMERIC(18, 4), 
	PRIMARY KEY (id), 
	FOREIGN KEY(invoice_id) REFERENCES invoices (id) ON DELETE CASCADE
);
CREATE INDEX ix_line_items_invoice_id ON line_items (invoice_id);

CREATE TABLE validation_issues (
	id SERIAL NOT NULL, 
	invoice_id VARCHAR(36) NOT NULL, 
	code VARCHAR(48) NOT NULL, 
	field VARCHAR(64), 
	severity VARCHAR(8) NOT NULL, 
	message TEXT NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(invoice_id) REFERENCES invoices (id) ON DELETE CASCADE
);
CREATE INDEX ix_validation_issues_code ON validation_issues (code);
CREATE INDEX ix_validation_issues_invoice_id ON validation_issues (invoice_id);

-- Search indexes (created in init_db)
CREATE INDEX IF NOT EXISTS ix_text_chunks_fts ON text_chunks USING gin (to_tsvector('english', content));
CREATE INDEX IF NOT EXISTS ix_text_chunks_embedding ON text_chunks USING hnsw (embedding vector_cosine_ops);
