"""API endpoints end to end (SQLite, inline processing, fake Gemini)."""
import pytest
from fastapi.testclient import TestClient

from app.main import app
from evaluation import synth
from tests.conftest import llm_field, llm_response_for


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def _upload(client, *files):
    return client.post("/api/documents", files=[("files", f) for f in files])


def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_upload_process_and_results(client, use_llm, tmp, invoice):
    use_llm(responses=[llm_response_for(invoice)])
    pdf = synth.render_pdf(invoice)
    r = _upload(client, ("invoice.pdf", pdf, "application/pdf"))
    assert r.status_code == 202
    [res] = r.json()
    assert res["accepted"] and res["file_type"] == "pdf"
    doc_id = res["document_id"]

    d = client.get(f"/api/documents/{doc_id}").json()
    assert d["status"] in ("completed", "needs_review") and d["progress"] == 100
    assert [e["step"] for e in d["events"]][:2] == ["upload", "ingest"]

    results = client.get(f"/api/documents/{doc_id}/results").json()
    [inv] = results["invoices"]
    assert inv["invoice_number"] == invoice.invoice_number
    assert inv["total"] == f"{invoice.total:.2f}"
    assert len(inv["line_items"]) == len(invoice.line_items)
    assert client.get(f"/api/documents/{doc_id}/pages").json()[0]["method"] == "text"
    f = client.get(f"/api/documents/{doc_id}/file")
    assert f.status_code == 200 and f.content[:4] == b"%PDF"


def test_multi_file_upload_mixed_types(client, tmp, rng, fake):
    invs = [synth.make_invoice(rng, fake, i) for i in range(3)]
    synth.write_ledger_xlsx(invs, tmp / "l.xlsx")
    synth.write_ledger_csv(invs, tmp / "l.csv")
    r = _upload(client,
                ("l.xlsx", (tmp / "l.xlsx").read_bytes(), "application/octet-stream"),
                ("l.csv", (tmp / "l.csv").read_bytes(), "text/csv"),
                ("evil.pdf", b"MZ\x90\x00 not a pdf" + b"\x00" * 100, "application/pdf"))
    body = r.json()
    assert r.status_code == 202
    assert [x["accepted"] for x in body] == [True, True, False]
    assert "Unsupported" in body[2]["error"]
    xlsx_id = body[0]["document_id"]
    res = client.get(f"/api/documents/{xlsx_id}/results").json()
    numbers = [i["invoice_number"] for i in res["invoices"]]
    assert numbers[:3] == [i.invoice_number for i in invs]
    assert all(i["extraction_method"] == "spreadsheet" for i in res["invoices"])


def test_all_files_rejected_returns_400(client):
    r = _upload(client, ("x.pdf", b"", "application/pdf"))
    assert r.status_code == 400


def test_corrupted_pdf_fails_and_reprocess(client, tmp, rng):
    synth.write_garbage_pdf(tmp / "bad.pdf", rng)
    [res] = _upload(client, ("bad.pdf", (tmp / "bad.pdf").read_bytes(), "application/pdf")).json()
    d = client.get(f"/api/documents/{res['document_id']}").json()
    assert d["status"] == "failed" and "Corrupted" in d["error"]
    assert any(e["status"] == "failed" for e in d["events"])

    r = client.post(f"/api/documents/{res['document_id']}/reprocess")
    assert r.status_code == 202
    d = client.get(f"/api/documents/{res['document_id']}").json()
    assert d["status"] == "failed" and d["attempts"] == 2

    ids = client.post("/api/jobs/reprocess-failed").json()
    assert res["document_id"] in ids


def test_validation_flags_and_manual_correction(client, use_llm, rng, fake):
    inv = synth.make_invoice(rng, fake, 3, error="total_mismatch")
    use_llm(responses=[llm_response_for(inv)])
    [res] = _upload(client, ("bad_total.pdf", synth.render_pdf(inv), "application/pdf")).json()
    data = client.get(f"/api/documents/{res['document_id']}/results").json()
    assert data["document"]["status"] == "needs_review"
    [extracted] = data["invoices"]
    assert "TOTAL_MISMATCH" in {i["code"] for i in extracted["issues"]}

    correct_total = f"{inv.subtotal + inv.tax:.2f}"
    r = client.patch(f"/api/invoices/{extracted['id']}",
                     json={"reviewer": "qa", "fields": {"total": correct_total}})
    assert r.status_code == 200
    fixed = r.json()
    assert fixed["total"] == correct_total
    assert "TOTAL_MISMATCH" not in {i["code"] for i in fixed["issues"]}
    assert fixed["corrected"] and fixed["corrections"][0]["field"] == "total"
    assert fixed["field_confidence"]["total"] == 1.0

    bad = client.patch(f"/api/invoices/{extracted['id']}", json={"fields": {"total": "lots"}})
    assert bad.status_code == 422
    nope = client.patch(f"/api/invoices/{extracted['id']}", json={"fields": {"id": "x"}})
    assert nope.status_code == 422

    approved = client.patch(f"/api/invoices/{extracted['id']}", json={"approve": True}).json()
    assert approved["status"] == "approved"


def test_duplicate_detection(client, use_llm, invoice):
    use_llm(responses=[llm_response_for(invoice)])
    pdf = synth.render_pdf(invoice)
    first = _upload(client, ("a.pdf", pdf, "application/pdf")).json()[0]
    second = _upload(client, ("b.pdf", pdf, "application/pdf")).json()[0]
    assert second["duplicate_of_id"] == first["document_id"]
    inv = client.get(f"/api/documents/{second['document_id']}/results").json()["invoices"][0]
    assert {"DUPLICATE_INVOICE", "DUPLICATE_FILE"} <= {i["code"] for i in inv["issues"]}
    assert inv["status"] == "needs_review"


def test_search_keyword_semantic_filters(client, use_llm, rng, fake):
    invs = [synth.make_invoice(rng, fake, i) for i in range(3)]
    use_llm(responses=[llm_response_for(i) for i in invs])
    for i, inv in enumerate(invs):
        _upload(client, (f"inv{i}.pdf", synth.render_pdf(inv), "application/pdf"))

    target = invs[1]
    r = client.get("/api/search", params={"q": target.invoice_number, "mode": "keyword"}).json()
    assert r["items"][0]["invoice_number"] == target.invoice_number

    word = target.line_items[0]["description"].split()[0]
    r = client.get("/api/search", params={"q": word, "mode": "keyword"}).json()
    assert r["total"] >= 1 and r["items"][0]["snippet"]

    r = client.get("/api/search", params={"q": target.supplier_name, "mode": "semantic"}).json()
    assert r["items"] and r["embedding_model"]

    r = client.get("/api/search", params={"q": target.supplier_name, "mode": "hybrid"}).json()
    assert r["items"][0]["supplier_name"] == target.supplier_name

    total = f"{target.total:.2f}"
    r = client.get("/api/search", params={"min_total": total, "max_total": total}).json()
    assert [h["invoice_number"] for h in r["items"]] == [target.invoice_number]

    r = client.get("/api/search", params={"supplier": target.supplier_name[:5], "mode": "keyword"}).json()
    assert all(target.supplier_name[:5].lower() in (h["supplier_name"] or "").lower() for h in r["items"])


def test_cross_verify_pdf_vs_excel(client, use_llm, tmp, rng, fake):
    invs = [synth.make_invoice(rng, fake, i) for i in range(2)]
    use_llm(responses=[llm_response_for(invs[0])])
    pdf_doc = _upload(client, ("inv.pdf", synth.render_pdf(invs[0]), "application/pdf")).json()[0]
    invs[0].total += 1  # the ledger disagrees on the total
    synth.write_ledger_xlsx(invs, tmp / "ledger.xlsx")
    xlsx_doc = _upload(client, ("ledger.xlsx", (tmp / "ledger.xlsx").read_bytes(), "application/octet-stream")).json()[0]

    r = client.post("/api/cross-verify", json={"left_document_id": pdf_doc["document_id"],
                                                "right_document_id": xlsx_doc["document_id"]})
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "mismatch"
    pair = next(p for p in body["result"]["pairs"] if p["invoice_number"] == invs[0].invoice_number)
    assert any(f["field"] == "total" and f["status"] == "mismatch" for f in pair["fields"])
    assert body["summary"]["missing_in_left"] >= 1  # second ledger invoice has no PDF
    assert client.get("/api/cross-verify").json()[0]["id"] == body["id"]


def test_llm_outage_marks_document_failed(client, use_llm, invoice):
    from app.pipeline.errors import TransientError

    use_llm(responses=[{}], fail_times=99, exc=TransientError("Gemini unavailable after retries"))
    [res] = _upload(client, ("inv.pdf", synth.render_pdf(invoice), "application/pdf")).json()
    d = client.get(f"/api/documents/{res['document_id']}").json()
    assert d["status"] == "failed" and "Gemini unavailable" in d["error"]


def test_document_without_invoice_needs_review(client, use_llm):
    none = llm_field(None, 0.0, None)
    use_llm(responses=[{"is_invoice": False, **{f: none for f in (
        "invoice_number", "invoice_date", "supplier_name", "customer_name", "subtotal", "tax", "total",
        "currency")}, "line_items": []}])
    from reportlab.pdfgen import canvas
    import io

    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    c.drawString(100, 700, "Terms and conditions of sale. All goods remain our property until paid in full.")
    c.save()
    [res] = _upload(client, ("terms.pdf", buf.getvalue(), "application/pdf")).json()
    d = client.get(f"/api/documents/{res['document_id']}").json()
    assert d["status"] == "needs_review" and "No invoice" in d["error"]


def test_api_key_required_when_configured(client, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "api_key", "secret")
    assert client.get("/api/documents").status_code == 401
    assert client.get("/api/documents", headers={"X-API-Key": "secret"}).status_code == 200


def test_not_found(client):
    assert client.get("/api/documents/nope").status_code == 404
    assert client.patch("/api/invoices/nope", json={}).status_code == 404


def test_workbook_sheets_merged_by_invoice_number(client, tmp, rng, fake):
    """Header sheet + line-item sheet describe the same invoices: they must not be counted twice."""
    invs = [synth.make_invoice(rng, fake, i) for i in range(3)]
    synth.write_ledger_xlsx(invs, tmp / "ledger.xlsx")
    [res] = _upload(client, ("ledger.xlsx", (tmp / "ledger.xlsx").read_bytes(), "application/octet-stream")).json()
    data = client.get(f"/api/documents/{res['document_id']}/results").json()
    assert [i["invoice_number"] for i in data["invoices"]] == [i.invoice_number for i in invs]
    for got, want in zip(data["invoices"], invs):
        assert len(got["line_items"]) == len(want.line_items)
        assert got["total"] == f"{want.total:.2f}"
        assert not [x for x in got["issues"] if x["code"] in ("DUPLICATE_INVOICE", "LINE_ITEMS_SUBTOTAL_MISMATCH")]


def test_errors_do_not_leak_server_paths(client, tmp, rng):
    synth.write_garbage_pdf(tmp / "bad.pdf", rng)
    [res] = _upload(client, ("bad.pdf", (tmp / "bad.pdf").read_bytes(), "application/pdf")).json()
    d = client.get(f"/api/documents/{res['document_id']}").json()
    text = d["error"] + " ".join(e["message"] or "" for e in d["events"])
    assert "storage" not in text and ":\\" not in text and "/data/" not in text
