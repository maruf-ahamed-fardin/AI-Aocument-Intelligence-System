"""Chunking and embeddings for semantic search.

Gemini embeddings are used when configured. Without a key, a deterministic hashing embedder keeps
the system (and the tests) working offline; it is lexical, not truly semantic, and is labelled as such."""
import hashlib
import math
import re

from app.config import get_settings
from app.pipeline import llm as llm_mod

HASH_MODEL = "hashing-fallback"


def chunk_text(text: str, size: int = 1200, overlap: int = 200) -> list[str]:
    text = text.strip()
    if not text:
        return []
    if len(text) <= size:
        return [text]
    chunks, start = [], 0
    while start < len(text):
        end = min(len(text), start + size)
        if end < len(text):  # break on a newline or space near the end
            cut = max(text.rfind("\n", start + size // 2, end), text.rfind(" ", start + size // 2, end))
            if cut > start:
                end = cut
        chunks.append(text[start:end].strip())
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return [c for c in chunks if c]


def hash_embed(text: str, dim: int | None = None) -> list[float]:
    dim = dim or get_settings().embedding_dim
    vec = [0.0] * dim
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    for tok in tokens + [a + "_" + b for a, b in zip(tokens, tokens[1:])]:
        h = int.from_bytes(hashlib.md5(tok.encode()).digest()[:8], "little")
        vec[h % dim] += 1.0 if (h >> 63) & 1 else -1.0
    n = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / n for v in vec]


def embed_texts(texts: list[str], query: bool = False) -> tuple[list[list[float]], str]:
    client = llm_mod.get_llm()
    if client is not None and texts:
        try:
            vecs = client.embed(texts, task_type="RETRIEVAL_QUERY" if query else "RETRIEVAL_DOCUMENT")
            return vecs, get_settings().embedding_model
        except Exception:
            pass  # fall back; search only compares vectors from the same model
    return [hash_embed(t) for t in texts], HASH_MODEL


def cosine(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b))
