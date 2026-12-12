from decimal import Decimal
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Infrastructure
    database_url: str = "sqlite:///./local.db"
    redis_url: str = "redis://localhost:6379/0"
    storage_dir: Path = Path("./storage")
    # Run jobs inline instead of through Celery (tests, local debugging).
    celery_eager: bool = False

    # LLM (Gemini)
    gemini_api_key: str | None = None
    llm_enabled: bool = True
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_fast_model: str = "gemini-3.1-flash-lite"  # vision OCR fallback
    embedding_model: str = "gemini-embedding-001"
    embedding_dim: int = 768
    llm_max_input_chars: int = 60_000
    llm_max_retries: int = 4

    # OCR
    ocr_dpi: int = 300
    ocr_min_confidence: float = 60.0  # Tesseract mean word confidence (0-100)
    ocr_vision_fallback: bool = True  # use Gemini vision when Tesseract is weak/missing
    min_text_chars_per_page: int = 50  # below this a PDF page is treated as scanned

    # Processing
    page_batch_size: int = 20  # pages per OCR job for large PDFs
    max_upload_mb: int = 200
    max_pages: int = 5000
    max_files_per_upload: int = 50
    amount_tolerance: Decimal = Decimal("0.02")
    low_confidence_threshold: float = 0.6

    # API security
    api_key: str | None = None  # when set, every /api call needs X-API-Key
    cors_origins: str = "http://localhost:3000"
    rate_limit_per_minute: int = 120

    @property
    def is_postgres(self) -> bool:
        return self.database_url.startswith("postgresql")

    @property
    def llm_available(self) -> bool:
        return self.llm_enabled and bool(self.gemini_api_key)


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    s.storage_dir.mkdir(parents=True, exist_ok=True)
    return s
