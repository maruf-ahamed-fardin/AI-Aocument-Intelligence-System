# Frontend — AI Document Intelligence

Next.js (App Router) + TypeScript + Tailwind UI for the [AI Document Intelligence System Backend](https://github.com/maruf-ahamed-fardin/AI-Aocument-Intelligence-System-backend).

| Page | What it does |
| --- | --- |
| `/` | Stats, drag-and-drop multi-file upload with per-file results, documents table with live progress (polls every 2 s while anything is queued/processing), "Reprocess all failed". |
| `/documents/[id]` | Original file viewer (PDF/PNG/JPG inline; TIFF and spreadsheets as extracted text) plus per-page text with method and OCR confidence; one editable card per invoice with confidence indicators, evidence quotes, validation issues, line-item editing, save/approve and correction history; processing timeline. |
| `/search` | Hybrid / keyword / semantic search with structured filters; highlighted snippets. |
| `/cross-verify` | Compare two processed documents field by field; history of previous runs. |

## Run locally

```bash
npm install
cp .env.example .env.local   # optional; defaults work for a local backend
npm run dev                   # http://localhost:3000
```

The backend must allow the UI's origin via `CORS_ORIGINS` (default `http://localhost:3000`).

Other scripts: `npm run build`, `npm start`, `npm run lint`.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | Backend base URL. |
| `NEXT_PUBLIC_API_KEY` | _(empty)_ | Sent as `X-API-Key` on every request when the backend has `API_KEY` set. Visible in the browser bundle — use only for demo/internal deployments. |

Both are inlined at **build** time (they are `NEXT_PUBLIC_`), so changing them requires a rebuild.

## Docker

```bash
docker build -t doc-intel-frontend --build-arg NEXT_PUBLIC_API_URL=http://localhost:8000 .
docker run -p 3000:3000 doc-intel-frontend
```

The image uses Next.js `output: "standalone"` and runs `node server.js` as a non-root user.

## Code layout

- `src/lib/api.ts` — the only place that talks to the API; types mirror `backend/app/schemas.py`.
- `src/lib/useApi.ts` — small fetch/poll hooks (`useApi`, `useInterval`).
- `src/components/` — shared UI (`ui.tsx`), dashboard, document review and search highlight components.

Money values arrive as decimal strings and are displayed verbatim with their currency code (never parsed to floats).
Search snippets are rendered without `dangerouslySetInnerHTML`: only `<mark>` tags are turned into elements, all other text is escaped by React.
