"""Test setup: SQLite, inline jobs, no real LLM calls (a fake client is injected where needed)."""
import os
import random
import shutil
import tempfile
from pathlib import Path

_TMP = Path(tempfile.mkdtemp(prefix="docintel-tests-"))
os.environ.update({
    "DATABASE_URL": f"sqlite:///{(_TMP / 'test.db').as_posix()}",
    "STORAGE_DIR": str(_TMP / "storage"),
    "CELERY_EAGER": "true",
    "LLM_ENABLED": "false",
    "RATE_LIMIT_PER_MINUTE": "0",
    "API_KEY": "",
})

import pytest  # noqa: E402
from faker import Faker  # noqa: E402

from app.db import Base, engine, init_db  # noqa: E402
from app.pipeline import llm as llm_mod  # noqa: E402
from app.pipeline.embed import hash_embed  # noqa: E402
from evaluation import synth  # noqa: E402

FIXTURES = Path(__file__).parent / "fixtures"


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(engine)
    init_db()
    yield


@pytest.fixture
def tmp(tmp_path):
    return tmp_path


@pytest.fixture
def rng():
    return random.Random(42)


@pytest.fixture
def fake():
    Faker.seed(42)
    return Faker()


@pytest.fixture
def invoice(rng, fake):
    return synth.make_invoice(rng, fake, 7)


class FakeLLM:
    """Stands in for Gemini. `responses` is a list of dicts returned in order by generate_json
    (the last one repeats); `vision` is the text returned by vision OCR."""

    def __init__(self, responses=None, vision="", fail_times=0, exc=None):
        self.responses = list(responses or [])
        self.vision = vision
        self.calls = 0
        self.fail_times = fail_times
        self.exc = exc

    def generate_json(self, prompt, text, schema, model=None, use_cache=True):
        self.calls += 1
        if self.calls <= self.fail_times:
            raise self.exc
        if len(self.responses) > 1:
            return self.responses.pop(0)
        return self.responses[0]

    def vision_text(self, image, model=None):
        return self.vision

    def embed(self, texts, task_type="RETRIEVAL_DOCUMENT"):
        return [hash_embed(t) for t in texts]


def llm_field(value, conf=0.95, evidence=None):
    return {"value": value, "confidence": conf, "evidence": evidence or value}


def llm_response_for(inv: "synth.SynthInvoice", **overrides) -> dict:
    """What a perfect model would return for a synthetic invoice, as printed."""
    m = lambda v: synth.fmt_money(v, inv.number_format)  # noqa: E731
    resp = {
        "is_invoice": True,
        "invoice_number": llm_field(inv.invoice_number),
        "invoice_date": llm_field(synth.fmt_date(inv.invoice_date, inv.date_format)),
        "supplier_name": llm_field(inv.supplier_name),
        "customer_name": llm_field(None if "customer_name" in inv.missing else inv.customer_name),
        "subtotal": llm_field(m(inv.subtotal)),
        "tax": llm_field(m(inv.tax)),
        "total": llm_field(m(inv.total)),
        "currency": llm_field(inv.symbol if inv.layout != 1 else inv.currency),
        "line_items": [{"description": li["description"], "quantity": str(li["quantity"]),
                        "unit_price": m(li["unit_price"]), "amount": m(li["amount"])} for li in inv.line_items],
    }
    resp.update(overrides)
    return resp


@pytest.fixture
def use_llm(monkeypatch):
    """Install a FakeLLM and return it: use_llm(responses=[...], vision='...')."""
    def _install(**kwargs):
        client = FakeLLM(**kwargs)
        monkeypatch.setattr(llm_mod, "get_llm", lambda: client)
        return client
    return _install


def pytest_sessionfinish(session, exitstatus):
    engine.dispose()
    shutil.rmtree(_TMP, ignore_errors=True)
