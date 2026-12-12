"""Celery tasks. A document fans out into parallel OCR batch tasks joined by a chord.

The API creates the schema at startup; workers only receive jobs after an upload, so they never
race it on a fresh database."""
import logging

from celery import Celery, chord

from app.config import get_settings
from app.pipeline.errors import TransientError
from app.services import processing

log = logging.getLogger(__name__)
settings = get_settings()

celery_app = Celery("docintel", broker=settings.redis_url, backend=settings.redis_url)
celery_app.conf.update(
    task_acks_late=True,            # a crashed worker's job is redelivered
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,   # long OCR jobs: don't hoard tasks
    task_track_started=True,
    result_expires=24 * 3600,
    task_always_eager=settings.celery_eager,
    task_routes={"app.worker.ocr_batch_task": {"queue": "ocr"}},
    task_default_queue="default",
    broker_connection_retry_on_startup=True,
)


@celery_app.task(name="app.worker.process_document_task")
def process_document_task(doc_id: str) -> None:
    batches = processing.start_processing(doc_id)
    if batches is None:
        return
    if not batches:
        finalize_task.delay(doc_id)
        return
    chord(ocr_batch_task.s(doc_id, b) for b in batches)(finalize_task.si(doc_id))


@celery_app.task(name="app.worker.ocr_batch_task", bind=True, max_retries=2)
def ocr_batch_task(self, doc_id: str, page_numbers: list[int]) -> None:
    try:
        processing.ocr_pages(doc_id, page_numbers)
    except Exception as exc:  # file-level problem (pages themselves are handled inside)
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc, countdown=10)
        processing.fail_document(doc_id, exc, "ocr")


@celery_app.task(name="app.worker.finalize_task", bind=True, max_retries=3)
def finalize_task(self, doc_id: str) -> None:
    try:
        processing.finalize(doc_id)
    except TransientError as exc:
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc, countdown=30 * (2 ** self.request.retries))
        processing.fail_document(doc_id, exc, "extract")
