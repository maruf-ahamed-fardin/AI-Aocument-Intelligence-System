"""Keyword (PostgreSQL full-text), semantic (pgvector) and hybrid (reciprocal rank fusion) search,
with structured filters on the extracted invoice fields."""
import re
from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy import or_, select, text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Document, Invoice, TextChunk
from app.pipeline.embed import cosine, embed_texts

CANDIDATES = 200


@dataclass
class Filters:
    supplier: str | None = None
    customer: str | None = None
    status: str | None = None       # invoice status
    currency: str | None = None
    file_type: str | None = None
    date_from: str | None = None
    date_to: str | None = None
    min_total: Decimal | None = None
    max_total: Decimal | None = None

    def any(self) -> bool:
        return any(v not in (None, "") for v in self.__dict__.values())


def _invoice_query(f: Filters):
    q = select(Invoice, Document).join(Document, Document.id == Invoice.document_id)
    if f.supplier:
        q = q.where(Invoice.supplier_name.ilike(f"%{f.supplier}%"))
    if f.customer:
        q = q.where(Invoice.customer_name.ilike(f"%{f.customer}%"))
    if f.status:
        q = q.where(Invoice.status == f.status)
    if f.currency:
        q = q.where(Invoice.currency == f.currency.upper())
    if f.file_type:
        q = q.where(Document.file_type == f.file_type)
    if f.date_from:
        q = q.where(Invoice.invoice_date >= f.date_from)
    if f.date_to:
        q = q.where(Invoice.invoice_date <= f.date_to)
    if f.min_total is not None:
        q = q.where(Invoice.total >= f.min_total)
    if f.max_total is not None:
        q = q.where(Invoice.total <= f.max_total)
    return q


def _keyword_chunks(db: Session, query: str) -> list[tuple[TextChunk, float, str]]:
    if get_settings().is_postgres:
        rows = db.execute(text(
            "SELECT id, ts_rank(to_tsvector('english', content), q) AS rank, "
            "ts_headline('english', content, q, 'MaxWords=30,MinWords=10,StartSel=<mark>,StopSel=</mark>') AS snip "
            "FROM text_chunks, websearch_to_tsquery('english', :q) q "
            "WHERE to_tsvector('english', content) @@ q ORDER BY rank DESC LIMIT :n"
        ), {"q": query, "n": CANDIDATES}).all()
        chunks = {c.id: c for c in db.scalars(select(TextChunk).where(TextChunk.id.in_([r.id for r in rows])))}
        return [(chunks[r.id], float(r.rank), r.snip) for r in rows if r.id in chunks]
    terms = [t for t in re.findall(r"\w+", query.lower()) if len(t) > 1]
    if not terms:
        return []
    stmt = select(TextChunk).where(*[TextChunk.content.ilike(f"%{t}%") for t in terms]).limit(CANDIDATES)
    out = []
    for c in db.scalars(stmt):
        low = c.content.lower()
        score = sum(low.count(t) for t in terms) / (1 + len(low) / 1000)
        out.append((c, score, _snippet(c.content, terms)))
    return sorted(out, key=lambda x: -x[1])


def _semantic_chunks(db: Session, query: str) -> tuple[list[tuple[TextChunk, float, str]], str]:
    [vec], model = embed_texts([query], query=True)
    if get_settings().is_postgres:
        literal = "[" + ",".join(f"{v:.6f}" for v in vec) + "]"
        rows = db.execute(text(
            "SELECT id, 1 - (embedding <=> CAST(:v AS vector)) AS score FROM text_chunks "
            "WHERE embedding_model = :m ORDER BY embedding <=> CAST(:v AS vector) LIMIT :n"
        ), {"v": literal, "m": model, "n": CANDIDATES}).all()
        chunks = {c.id: c for c in db.scalars(select(TextChunk).where(TextChunk.id.in_([r.id for r in rows])))}
        return [(chunks[r.id], float(r.score), _snippet(chunks[r.id].content, [])) for r in rows
                if r.id in chunks], model
    scored = []
    for c in db.scalars(select(TextChunk).where(TextChunk.embedding_model == model)):
        if c.embedding:
            scored.append((c, cosine(vec, c.embedding), _snippet(c.content, [])))
    scored.sort(key=lambda x: -x[1])
    return scored[:CANDIDATES], model


def _snippet(content: str, terms: list[str], width: int = 220) -> str:
    low = content.lower()
    pos = min((low.find(t) for t in terms if t in low), default=0)
    start = max(0, pos - width // 3)
    s = content[start:start + width].replace("\n", " ")
    return ("..." if start else "") + s + ("..." if start + width < len(content) else "")


def _rrf(*ranked: list) -> dict:
    """Reciprocal rank fusion: score = sum 1/(60 + rank)."""
    fused: dict[int, list] = {}
    for lst in ranked:
        for rank, (chunk, _, snip) in enumerate(lst):
            entry = fused.setdefault(chunk.id, [chunk, 0.0, snip])
            entry[1] += 1.0 / (60 + rank)
    return fused


def search(db: Session, query: str | None, mode: str, filters: Filters, limit: int = 20,
           offset: int = 0) -> tuple[list[dict], int, str | None]:
    query = (query or "").strip()
    inv_rows = db.execute(_invoice_query(filters)).all()
    invoices_by_doc: dict[str, list[Invoice]] = {}
    docs: dict[str, Document] = {}
    for inv, doc in inv_rows:
        invoices_by_doc.setdefault(doc.id, []).append(inv)
        docs[doc.id] = doc

    if not query:  # filter-only listing
        hits = [_hit(doc, inv, None, None, 1.0, "filter") for inv, doc in inv_rows]
        hits.sort(key=lambda h: (h["invoice_date"] or ""), reverse=True)
        return hits[offset:offset + limit], len(hits), None

    model = None
    if mode == "semantic":
        ranked, model = _semantic_chunks(db, query)
        scored = [(c, s, snip) for c, s, snip in ranked]
    elif mode == "hybrid":
        kw = _keyword_chunks(db, query)
        sem, model = _semantic_chunks(db, query)
        scored = list(_rrf(kw, sem).values())
    else:
        scored = _keyword_chunks(db, query)

    best: dict[tuple[str, str | None], dict] = {}

    # Direct field matches (invoice number, supplier, customer) rank first in keyword/hybrid modes.
    if mode in ("keyword", "hybrid"):
        like = f"%{query}%"
        field_q = _invoice_query(filters).where(or_(Invoice.invoice_number.ilike(like),
                                                    Invoice.supplier_name.ilike(like),
                                                    Invoice.customer_name.ilike(like)))
        for inv, doc in db.execute(field_q).all():
            best[(doc.id, inv.id)] = _hit(doc, inv, inv.page_start, None, 10.0, "field")

    for chunk, score, snip in scored:
        if chunk.document_id not in docs and filters.any():
            continue  # filtered out
        doc = docs.get(chunk.document_id) or db.get(Document, chunk.document_id)
        if doc is None:
            continue
        inv = _invoice_for_page(invoices_by_doc.get(doc.id, []), chunk.page_number)
        key = (doc.id, inv.id if inv else None)
        if key not in best or best[key]["score"] < score:
            best[key] = _hit(doc, inv, chunk.page_number, snip, score, mode)

    hits = sorted(best.values(), key=lambda h: -h["score"])
    return hits[offset:offset + limit], len(hits), model


def _invoice_for_page(invoices: list[Invoice], page: int) -> Invoice | None:
    for inv in invoices:
        if inv.page_start is not None and inv.page_start <= page <= (inv.page_end or inv.page_start):
            return inv
    return invoices[0] if invoices else None


def _hit(doc: Document, inv: Invoice | None, page: int | None, snippet: str | None, score: float,
         match: str) -> dict:
    return {
        "document_id": doc.id, "filename": doc.filename, "file_type": doc.file_type,
        "invoice_id": inv.id if inv else None,
        "invoice_number": inv.invoice_number if inv else None,
        "invoice_date": inv.invoice_date if inv else None,
        "supplier_name": inv.supplier_name if inv else None,
        "customer_name": inv.customer_name if inv else None,
        "total": f"{inv.total:.2f}" if inv and inv.total is not None else None,
        "currency": inv.currency if inv else None,
        "status": inv.status if inv else None,
        "page_number": page, "snippet": snippet, "score": round(float(score), 4), "match": match,
    }
