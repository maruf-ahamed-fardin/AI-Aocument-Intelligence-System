"""Thin Gemini wrapper: JSON generation, vision OCR and embeddings, with retries and a response cache."""
import hashlib
import io
import json
import logging
import random
import re
import time
from functools import lru_cache
from typing import Any

import numpy as np
from PIL import Image

from app.config import get_settings
from app.pipeline.errors import QuotaExceededError, TransientError

log = logging.getLogger(__name__)

RETRYABLE_CODES = {408, 429, 500, 502, 503, 504}


class LLMClient:
    def __init__(self) -> None:
        from google import genai

        self.settings = get_settings()
        self.client = genai.Client(api_key=self.settings.gemini_api_key)
        self.stats = {"api_calls": 0, "cache_hits": 0}

    # ---------- helpers ----------
    def _call(self, fn, *args, **kwargs):
        from google.genai import errors

        last: Exception | None = None
        for attempt in range(self.settings.llm_max_retries):
            try:
                self.stats["api_calls"] += 1
                return fn(*args, **kwargs)
            except errors.APIError as exc:
                last = exc
                if getattr(exc, "code", None) not in RETRYABLE_CODES:
                    raise
                if getattr(exc, "code", None) == 429 and _is_long_quota(exc):
                    raise QuotaExceededError(
                        "Gemini quota exhausted (daily/plan limit); reprocess the document later "
                        f"or raise the API quota. Details: {str(exc)[:300]}") from exc
            except (TimeoutError, ConnectionError) as exc:
                last = exc
            delay = min(60.0, (2 ** attempt) * 2) + random.random()
            log.warning("Gemini call failed (%s); retry %d in %.1fs", last, attempt + 1, delay)
            time.sleep(delay)
        raise TransientError(f"Gemini unavailable after retries: {last}")

    @staticmethod
    def _cache_key(*parts: str) -> str:
        h = hashlib.sha256()
        for p in parts:
            h.update(p.encode("utf-8", "ignore"))
            h.update(b"\x00")
        return h.hexdigest()

    @staticmethod
    def _cache_get(key: str) -> dict | None:
        from app.db import session_scope
        from app.models import LLMCache

        with session_scope() as db:
            row = db.get(LLMCache, key)
            return dict(row.response) if row else None

    @staticmethod
    def _cache_put(key: str, model: str, response: dict) -> None:
        from app.db import session_scope
        from app.models import LLMCache

        try:
            with session_scope() as db:
                db.merge(LLMCache(key=key, model=model, response=response))
        except Exception:  # cache is best effort
            log.debug("LLM cache write failed", exc_info=True)

    # ---------- public API ----------
    def generate_json(self, prompt: str, text: str, schema: Any, model: str | None = None,
                      use_cache: bool = True) -> dict:
        from google.genai import types

        model = model or self.settings.gemini_model
        schema_name = getattr(schema, "__name__", str(schema))
        key = self._cache_key(model, schema_name, prompt, text)
        if use_cache and (cached := self._cache_get(key)) is not None:
            self.stats["cache_hits"] += 1
            return cached

        config = types.GenerateContentConfig(
            temperature=0,
            response_mime_type="application/json",
            response_schema=schema,
        )
        resp = self._call(self.client.models.generate_content, model=model,
                          contents=[prompt, text], config=config)
        try:
            data = json.loads(resp.text)
        except (TypeError, json.JSONDecodeError) as exc:
            raise TransientError(f"Model returned invalid JSON: {exc}") from exc
        if use_cache:
            self._cache_put(key, model, data)
        return data

    def vision_text(self, image: np.ndarray, model: str | None = None) -> str:
        """Transcribe a page image (used when Tesseract is missing or its confidence is low)."""
        from google.genai import types

        model = model or self.settings.gemini_fast_model
        buf = io.BytesIO()
        img = Image.fromarray(image)
        img.thumbnail((2000, 2000))
        img.save(buf, format="PNG")
        png = buf.getvalue()
        key = self._cache_key(model, "vision", hashlib.sha256(png).hexdigest())
        if (cached := self._cache_get(key)) is not None:
            self.stats["cache_hits"] += 1
            return cached["text"]
        prompt = (
            "Transcribe all text on this document page exactly as printed, line by line, "
            "keeping table rows on one line with values separated by spaces. "
            "Do not summarise, translate, correct or add anything. "
            "If the page has no readable text, return an empty string."
        )
        resp = self._call(
            self.client.models.generate_content, model=model,
            contents=[types.Part.from_bytes(data=png, mime_type="image/png"), prompt],
            config=types.GenerateContentConfig(temperature=0),
        )
        text = (resp.text or "").strip()
        self._cache_put(key, model, {"text": text})
        return text

    def embed(self, texts: list[str], task_type: str = "RETRIEVAL_DOCUMENT") -> list[list[float]]:
        from google.genai import types

        out: list[list[float]] = []
        for i in range(0, len(texts), 100):
            batch = texts[i:i + 100]
            resp = self._call(
                self.client.models.embed_content, model=self.settings.embedding_model, contents=batch,
                config=types.EmbedContentConfig(task_type=task_type,
                                                output_dimensionality=self.settings.embedding_dim),
            )
            out.extend(_l2(list(e.values)) for e in resp.embeddings)
        return out


def _is_long_quota(exc: Exception) -> bool:
    """True for quota errors that a short retry cannot fix (per-day limits, retry delay over 2 minutes)."""
    msg = str(exc)
    if "PerDay" in msg or "per day" in msg.lower():
        return True
    m = re.search(r"retryDelay'?:\s*'?(\d+)s", msg)
    return bool(m) and int(m.group(1)) > 120


def _l2(vec: list[float]) -> list[float]:
    n = float(np.linalg.norm(vec)) or 1.0
    return [v / n for v in vec]


@lru_cache
def _client() -> LLMClient:
    return LLMClient()


def get_llm() -> LLMClient | None:
    """Return the Gemini client, or None when the LLM is disabled or no key is configured."""
    if not get_settings().llm_available:
        return None
    return _client()
