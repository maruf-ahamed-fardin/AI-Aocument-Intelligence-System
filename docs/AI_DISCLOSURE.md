# AI prompts and disclosure of AI-assisted development

## AI inside the product

The system calls Google Gemini at runtime for three things. All prompts live in the repository and are
versioned with the code.

| Use | Model (default, configurable) | Where | Prompt |
| --- | --- | --- | --- |
| Invoice field extraction (structured JSON output, temperature 0) | `gemini-3.5-flash-lite` | `backend/app/pipeline/extract.py` | [`backend/prompts/extraction.md`](../backend/prompts/extraction.md) + JSON schema `LLMInvoice` in `extract.py` |
| OCR fallback for scans Tesseract cannot read confidently | `gemini-3.1-flash-lite` | `backend/app/pipeline/llm.py` (`vision_text`) | inline in `vision_text`: transcribe exactly, do not summarise, correct or add anything |
| Embeddings for semantic search (768 dimensions) | `gemini-embedding-001` | `backend/app/pipeline/embed.py` | none (embedding call) |

Safeguards around the model:
* The schema makes every field nullable and asks for a confidence and a verbatim evidence quote.
* **Grounding check** (`extract.py: is_grounded`): any value the model returns that cannot be found in the
  document text is discarded and flagged `UNGROUNDED_VALUE`. Tests feed the extractor invented values and
  check that they are removed (`tests/test_extraction.py::test_hallucinated_values_are_discarded`).
* Arithmetic and consistency checks are plain code (`validate.py`), never the model.
* Spreadsheets with recognisable columns are mapped without the model at all.
* Responses are cached by a hash of (model, prompt, input), so reprocessing does not resend data.

## AI assistance used to build the project

This project was built with substantial help from **Claude Code** (Anthropic's coding agent, model
Claude Opus 5.5), working in the repository under the candidate's direction:

* **Planning:** the assignment PDF was analysed with Claude to list the requirements, hidden requirements
  (cross-verification, splitting large PDFs), risks and a 5-day plan (`draft.md`).
* **Decisions made by the candidate:** run everything with Docker Compose; use Gemini as the LLM.
* **Code:** Claude wrote most of the backend (FastAPI, Celery pipeline, OCR, extraction, validation,
  search), the synthetic dataset generator, the tests, the evaluation script and these documents. A
  Claude sub-agent wrote the Next.js frontend from the API contract.
* **Verification:** the test suite and the evaluation were actually run; the bugs they exposed were fixed
  in the code. Examples: OpenCV 5 changed its rectangle-angle convention, which broke deskewing;
  a regex let an invoice number match across a line break; pandas 3 turned empty cells into NaN; the
  grounding check misread "3 251,04" (qty + price) as one number; workbook sheets for the same
  invoices were counted twice.
* **Not done by AI:** the evaluation metrics in `docs/evaluation_report.md` are produced by
  `backend/evaluation/run_eval.py` running the real pipeline; no number was written by hand.

Main prompts given to Claude Code during development (paraphrased from the session):

1. "Read the assignment PDF: what do they actually want, how do we do it properly, what is needed and what are the difficulties?"
2. "Keep this information in a doc file" → `draft.md` / `draft.doc`.
3. "Can you make this project?" → Claude asked for two decisions (infrastructure: Docker Compose; LLM: Gemini) and then built and tested the system.

The candidate is responsible for reviewing, running and presenting the work.
