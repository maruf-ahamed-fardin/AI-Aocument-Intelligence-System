import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import router
from app.config import get_settings
from app.db import init_db
from app.pipeline.ocr import tesseract_available
from app.security import RateLimitMiddleware, SecurityHeadersMiddleware

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="AI Document Intelligence API",
    version="1.0.0",
    description="Upload invoices, receipts, scans and spreadsheets; extract, validate, search and review them.",
    lifespan=lifespan,
)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RateLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type", "X-API-Key"],
)
app.include_router(router)


@app.get("/health", tags=["health"])
def health() -> dict:
    return {
        "status": "ok",
        "database": "postgresql" if settings.is_postgres else "sqlite",
        "llm": settings.gemini_model if settings.llm_available else "disabled",
        "tesseract": tesseract_available(),
        "queue": "inline" if settings.celery_eager else "celery",
    }
