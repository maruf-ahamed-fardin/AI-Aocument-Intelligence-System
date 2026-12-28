# Frontend — DocDesk (AI Document Intelligence & Invoice Studio)

Next.js 16 (App Router, Turbopack, Cache Components) + React 19 + TypeScript + Tailwind CSS v4
interface for the [AI Document Intelligence System Backend](https://github.com/maruf-ahamed-fardin/AI-Aocument-Intelligence-System-backend).

| Page | What it does |
| --- | --- |
| `/` | Streaming SSR dashboard with live stats, drag-and-drop multi-file upload with byte-level progress bar, sortable documents table (cards on mobile), 2-document quick cross-verify selection, live polling while processing, and bulk failed-job retry. |
| `/documents/[id]` | Side-by-side original viewer (PDF/PNG/JPG inline with image Zoom 50–250% & Rotate 90°; TIFF/spreadsheets as extracted text), per-page OCR confidence, editable invoice cards with validation issues, unsaved-changes guard, `Ctrl/Cmd+Enter` Approve & Next workflow, audit history, and processing timeline. |
| `/search` | Hybrid / keyword / semantic search with structured filters (supplier, customer, status, currency, file type, date and amount ranges) and safely rendered `<mark>` highlights. |
| `/cross-verify` | Field-by-field comparison of two processed documents (auto-prefilled via `?left=&right=`) plus comparison history. |
| `/create` | **Invoice Design Studio:** 20 curated non-overlapping designs (10 classic/company styles + 10 unique structural shapes), drag-and-drop section mixer, company watermark with show/hide toggle & opacity/style controls, company logo upload, Custom HTML/CSS editor with clickable placeholder chips, database-backed **My Saved** designs (Set Default, Update, Delete, Export/Import JSON), live sandboxed A4 preview, Print, vector PDF download, and direct Save to DocDesk. |

## Performance & UX features

- **Streaming SSR (Partial Prerendering):** `/` fetches initial stats and documents server-side inside `<Suspense>` so the dashboard renders immediately without blank loading spinners.
- **SWR caching & request deduplication (`src/lib/useApi.ts`):** instant navigation between routes with silent background revalidation and shared in-flight requests.
- **Exact money math (`src/lib/decimal.ts`):** `BigInt` 4-decimal arithmetic for line-item totals, tax percentages, and cross-checks — amounts are never parsed through IEEE-754 floats.
- **Accessible Light & Dark Mode:** WCAG AA contrast tokens (`globals.css`), pre-paint theme script (zero flash), toast notifications (`aria-live="polite"`), mobile drawer with focus safety, and `error.tsx` / `not-found.tsx` / `loading.tsx` boundaries.
- **Server-side API Proxy (`/api/proxy/[...path]`):** optional BFF proxy keeps `API_KEY` strictly on the server so secrets never ship in the browser bundle.

## Run locally

```bash
npm install
cp .env.example .env.local   # optional; defaults work for a local backend
npm run dev                   # http://localhost:3000
```

The backend must allow the UI origin via `CORS_ORIGINS` (default `http://localhost:3000`).

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Production build (standalone output) |
| `npm start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm test` | Run unit tests (`node --test tests/*.test.ts`) for decimal math, format helpers, upload validation, and all 20 invoice templates |

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | Backend base URL for direct browser mode |
| `NEXT_PUBLIC_USE_API_PROXY` | `false` | Set to `"true"` to route requests through `/api/proxy` (recommended for production) |
| `BACKEND_URL` | `http://localhost:8000` | Server-only backend URL used by `/api/proxy` and SSR |
| `API_KEY` | _(empty)_ | Server-only key injected as `X-API-Key` by `/api/proxy` (never exposed to the browser) |
| `NEXT_PUBLIC_API_KEY` | _(empty)_ | Legacy direct-mode key (only used when `NEXT_PUBLIC_USE_API_PROXY=false`) |

## Docker & CI

```bash
docker build -t doc-intel-frontend --build-arg NEXT_PUBLIC_API_URL=http://localhost:8000 --build-arg NEXT_PUBLIC_USE_API_PROXY=true .
docker run -p 3000:3000 -e BACKEND_URL=http://host.docker.internal:8000 doc-intel-frontend
```

The image uses Next.js `output: "standalone"` and runs `node server.js` as a non-root user.
GitHub Actions (`.github/workflows/ci.yml`) runs `npm ci`, `npm run lint`, `npm test`, `npm run build`, and Docker image build verification.

## Code layout

- `src/app/` — App Router pages (`/`, `/documents/[id]`, `/search`, `/cross-verify`, `/create`), error/loading boundaries, and `/api/proxy/[...path]`.
- `src/lib/api.ts` — typed API client mirroring `backend/app/schemas.py`.
- `src/lib/useApi.ts` — SWR cache, request deduplication, and polling hooks.
- `src/lib/invoiceTemplates.ts` & `src/lib/uniqueInvoiceLayouts.ts` — modular 20-template engine (10 classic + 10 unique structural shapes), watermark layer, and safe custom HTML compiler.
- `src/components/` — shared UI (`ui.tsx`, `Toast.tsx`, `ThemeToggle.tsx`, `Nav.tsx`), dashboard, document review, and Design Studio components.
- `tests/unit.test.ts` — Node built-in unit test suite.
