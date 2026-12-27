/**
 * Typed client for the AI Document Intelligence API.
 * Types mirror backend/app/schemas.py. Money values are decimal strings ("123.45") and are
 * never converted to numbers for display.
 */

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");
const USE_PROXY = process.env.NEXT_PUBLIC_USE_API_PROXY === "true";
const API_KEY = USE_PROXY ? "" : process.env.NEXT_PUBLIC_API_KEY || "";

// ---------------------------------------------------------------- enums
export type FileType = "pdf" | "image" | "xlsx" | "xls" | "csv";
export type DocStatus = "queued" | "processing" | "completed" | "needs_review" | "failed";
export type InvoiceStatus = "ok" | "needs_review" | "approved";
export type PageMethod = "text" | "ocr" | "vision" | "spreadsheet" | "failed";
export type ExtractionMethod = "llm" | "spreadsheet" | "heuristic";
export type SearchMode = "keyword" | "semantic" | "hybrid";
export type Severity = "error" | "warning";

export const FILE_TYPES: FileType[] = ["pdf", "image", "xlsx", "xls", "csv"];
export const DOC_STATUSES: DocStatus[] = ["queued", "processing", "completed", "needs_review", "failed"];
export const INVOICE_STATUSES: InvoiceStatus[] = ["ok", "needs_review", "approved"];

export const EDITABLE_FIELDS = [
  "invoice_number",
  "invoice_date",
  "supplier_name",
  "customer_name",
  "subtotal",
  "tax",
  "total",
  "currency",
] as const;
export type EditableField = (typeof EDITABLE_FIELDS)[number];

/** Decimal value serialised as a string by the API, e.g. "1234.50". */
export type Money = string;

// ---------------------------------------------------------------- documents
export interface EventOut {
  step: string;
  status: string;
  message: string | null;
  duration_ms: number | null;
  attempt: number;
  created_at: string;
}

export interface DocumentOut {
  id: string;
  filename: string;
  file_type: FileType;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  status: DocStatus;
  progress: number;
  page_count: number | null;
  pages_done: number;
  error: string | null;
  duplicate_of_id: string | null;
  attempts: number;
  processing_ms: number | null;
  created_at: string;
  updated_at: string;
  invoice_count: number;
  issue_count: number;
}

export interface DocumentDetail extends DocumentOut {
  events: EventOut[];
}

export interface DocumentList {
  items: DocumentOut[];
  total: number;
}

export interface PageOut {
  page_number: number;
  sheet_name: string | null;
  method: PageMethod;
  ocr_confidence: number | null;
  text: string;
}

export interface UploadResult {
  filename: string;
  accepted: boolean;
  document_id: string | null;
  file_type: FileType | null;
  duplicate_of_id: string | null;
  error: string | null;
}

// ---------------------------------------------------------------- invoices
export interface LineItemOut {
  position: number;
  description: string | null;
  quantity: string | null;
  unit_price: Money | null;
  amount: Money | null;
}

export interface IssueOut {
  code: string;
  field: string | null;
  severity: Severity;
  message: string;
}

export interface CorrectionOut {
  field: string;
  old_value: string | null;
  new_value: string | null;
  reviewer: string | null;
  created_at: string;
}

export interface InvoiceOut {
  id: string;
  document_id: string;
  invoice_index: number;
  page_start: number | null;
  page_end: number | null;
  sheet_name: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  supplier_name: string | null;
  customer_name: string | null;
  subtotal: Money | null;
  tax: Money | null;
  total: Money | null;
  currency: string | null;
  field_confidence: Partial<Record<string, number>>;
  evidence: Partial<Record<string, string>>;
  raw_values: Partial<Record<string, string>>;
  extraction_method: ExtractionMethod;
  status: InvoiceStatus;
  corrected: boolean;
  line_items: LineItemOut[];
  issues: IssueOut[];
  corrections: CorrectionOut[];
}

export interface ResultsOut {
  document: DocumentOut;
  invoices: InvoiceOut[];
}

export interface LineItemIn {
  description: string | null;
  quantity: string | null;
  unit_price: string | null;
  amount: string | null;
}

export interface CreateInvoiceLineIn {
  description: string;
  quantity: string;
  unit_price: string;
}

export interface SavedTemplateIn {
  name: string;
  mode: "visual" | "html";
  design_config: Record<string, unknown>;
  custom_html?: string | null;
  is_default?: boolean;
}

export interface SavedTemplatePatch {
  name?: string;
  mode?: "visual" | "html";
  design_config?: Record<string, unknown>;
  custom_html?: string | null;
  is_default?: boolean;
}

export interface SavedTemplateOut {
  id: string;
  name: string;
  mode: "visual" | "html";
  design_config: Record<string, unknown>;
  custom_html: string | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateInvoicePayload {
  invoice_number: string;
  invoice_date: string;
  due_date?: string | null;
  currency: string;
  supplier_name: string;
  supplier_details?: string | null;
  customer_name: string;
  customer_details?: string | null;
  tax_rate: string;
  notes?: string | null;
  line_items: CreateInvoiceLineIn[];
  save_to_documents?: boolean;
  rendered_html?: string;
  watermark_enabled?: boolean;
  watermark_text?: string | null;
  watermark_opacity?: number;
  watermark_style?: "diagonal" | "stamp";
}

export interface InvoiceCorrection {
  reviewer?: string | null;
  fields?: Partial<Record<EditableField, string | null>>;
  line_items?: LineItemIn[];
  approve?: boolean;
}

// ---------------------------------------------------------------- search
export interface SearchHit {
  document_id: string;
  filename: string;
  file_type: FileType;
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  supplier_name: string | null;
  customer_name: string | null;
  total: Money | null;
  currency: string | null;
  status: InvoiceStatus | null;
  page_number: number | null;
  snippet: string | null;
  score: number;
  match: string; // keyword | semantic | hybrid | field | filter
}

export interface SearchResponse {
  query: string | null;
  mode: SearchMode;
  embedding_model: string | null;
  total: number;
  items: SearchHit[];
}

export interface SearchParams {
  q?: string;
  mode?: SearchMode;
  supplier?: string;
  customer?: string;
  status?: string;
  currency?: string;
  file_type?: string;
  date_from?: string;
  date_to?: string;
  min_total?: string;
  max_total?: string;
  limit?: number;
  offset?: number;
}

// ---------------------------------------------------------------- cross verification
export type PairStatus = "match" | "mismatch" | "missing_right" | "missing_left";
export type FieldCompareStatus = "match" | "mismatch" | "missing_left" | "missing_right";

export interface CrossVerifySummary {
  left_invoices: number;
  right_invoices: number;
  matched: number;
  matches: number;
  mismatches: number;
  missing_in_right: number;
  missing_in_left: number;
}

export interface FieldComparison {
  field: string;
  left: string | null;
  right: string | null;
  status: FieldCompareStatus;
}

export interface LineItemComparison {
  description: string | null;
  status: "match" | "mismatch" | "missing_right" | "missing_left";
  /** field -> [left, right] */
  differences: Partial<Record<string, [string | null, string | null]>>;
}

export interface CrossVerifyPair {
  invoice_number: string | null;
  status: PairStatus;
  matched_by?: "invoice_number" | "supplier_and_total";
  left_invoice_id: string | null;
  right_invoice_id: string | null;
  fields: FieldComparison[];
  line_items: LineItemComparison[];
}

export interface CrossVerifyResult {
  status: "match" | "mismatch";
  summary: CrossVerifySummary;
  pairs: CrossVerifyPair[];
}

export interface CrossVerifyOut {
  id: string;
  left_document_id: string;
  right_document_id: string;
  status: "match" | "mismatch";
  summary: CrossVerifySummary;
  result: CrossVerifyResult;
  created_at: string;
}

// ---------------------------------------------------------------- stats / health
export interface StatsOut {
  documents: number;
  by_status: Partial<Record<DocStatus, number>>;
  by_type: Partial<Record<FileType, number>>;
  invoices: number;
  invoices_needing_review: number;
  open_issues: number;
  avg_processing_ms: number | null;
}

export interface HealthOut {
  status: string;
  database: string;
  llm: string;
  tesseract: boolean;
  queue: string;
}

// ---------------------------------------------------------------- transport
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly detail: unknown = undefined,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function detailMessage(detail: unknown, fallback: string): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    // FastAPI validation errors: [{loc, msg, type}]
    const msgs = detail
      .map((d) => {
        if (d && typeof d === "object" && "msg" in d) {
          const loc = "loc" in d && Array.isArray(d.loc) ? d.loc.filter((x: unknown) => x !== "body").join(".") : "";
          return loc ? `${loc}: ${String(d.msg)}` : String(d.msg);
        }
        if (d && typeof d === "object" && "error" in d && d.error) return String(d.error);
        return null;
      })
      .filter((m): m is string => Boolean(m));
    if (msgs.length) return msgs.join("; ");
  }
  return fallback;
}

function headers(extra?: Record<string, string>): Record<string, string> {
  const h: Record<string, string> = { Accept: "application/json", ...extra };
  if (API_KEY) h["X-API-Key"] = API_KEY;
  return h;
}

type Query = Record<string, string | number | undefined | null>;

function buildUrl(path: string, query?: Query): string {
  const base = USE_PROXY
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/api/proxy`
    : API_URL;
  const full = `${base}${path}`;
  if (!query) return full;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === "") continue;
    params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${full}?${qs}` : full;
}

async function parseError(res: Response): Promise<ApiError> {
  let detail: unknown;
  try {
    const body: unknown = await res.json();
    detail = body && typeof body === "object" && "detail" in body ? body.detail : body;
  } catch {
    detail = undefined;
  }
  return new ApiError(res.status, detailMessage(detail, `${res.status} ${res.statusText || "Request failed"}`), detail);
}

async function request<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  opts: { query?: Query; json?: unknown; body?: BodyInit; signal?: AbortSignal } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method,
      headers: headers(opts.json !== undefined ? { "Content-Type": "application/json" } : undefined),
      body: opts.json !== undefined ? JSON.stringify(opts.json) : opts.body,
      signal: opts.signal,
      cache: "no-store",
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ApiError(0, `Cannot reach the API at ${API_URL}. Is the backend running?`);
  }
  if (!res.ok) throw await parseError(res);
  return (await res.json()) as T;
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}

// ---------------------------------------------------------------- endpoints
export const api = {
  health: () => request<HealthOut>("GET", "/health"),
  stats: () => request<StatsOut>("GET", "/api/stats"),

  listDocuments: (params: { status?: string; file_type?: string; q?: string; limit?: number; offset?: number } = {}) =>
    request<DocumentList>("GET", "/api/documents", { query: params }),
  getDocument: (id: string) => request<DocumentDetail>("GET", `/api/documents/${encodeURIComponent(id)}`),
  getResults: (id: string) => request<ResultsOut>("GET", `/api/documents/${encodeURIComponent(id)}/results`),
  getPages: (id: string) => request<PageOut[]>("GET", `/api/documents/${encodeURIComponent(id)}/pages`),
  reprocess: (id: string) => request<DocumentOut>("POST", `/api/documents/${encodeURIComponent(id)}/reprocess`),
  reprocessFailed: () => request<string[]>("POST", "/api/jobs/reprocess-failed"),

  /**
   * Upload files. Resolves with per-file results; when every file is rejected the API answers
   * 400 with the same list in `detail`, which is returned here as well rather than thrown.
   */
  async uploadDocuments(files: File[]): Promise<UploadResult[]> {
    const form = new FormData();
    for (const f of files) form.append("files", f, f.name);
    try {
      return await request<UploadResult[]>("POST", "/api/documents", { body: form });
    } catch (e) {
      if (e instanceof ApiError && e.status === 400 && Array.isArray(e.detail)) {
        return e.detail as UploadResult[];
      }
      throw e;
    }
  },

  /** Upload files with real byte transfer progress via XMLHttpRequest. */
  uploadDocumentsWithProgress(files: File[], onProgress?: (pct: number) => void): Promise<UploadResult[]> {
    return new Promise((resolve, reject) => {
      const form = new FormData();
      for (const f of files) form.append("files", f, f.name);
      const xhr = new XMLHttpRequest();
      xhr.open("POST", buildUrl("/api/documents"));
      xhr.setRequestHeader("Accept", "application/json");
      if (API_KEY) xhr.setRequestHeader("X-API-Key", API_KEY);

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onProgress) {
          onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
        }
      };
      xhr.onload = () => {
        let parsed: unknown = null;
        try {
          parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
        } catch {
          parsed = null;
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed as UploadResult[]);
          return;
        }
        const detail = parsed && typeof parsed === "object" && "detail" in parsed ? parsed.detail : parsed;
        if (xhr.status === 400 && Array.isArray(detail)) {
          resolve(detail as UploadResult[]);
          return;
        }
        reject(new ApiError(xhr.status, detailMessage(detail, `${xhr.status} ${xhr.statusText || "Request failed"}`), detail));
      };
      xhr.onerror = () => {
        reject(new ApiError(0, `Cannot reach the API at ${API_URL}. Is the backend running?`));
      };
      xhr.send(form);
    });
  },

  /** Original file as a blob (fetched with the API key header so it also works when auth is on). */
  async getFileBlob(id: string, signal?: AbortSignal): Promise<Blob> {
    let res: Response;
    try {
      res = await fetch(buildUrl(`/api/documents/${encodeURIComponent(id)}/file`), {
        headers: API_KEY ? { "X-API-Key": API_KEY } : undefined,
        signal,
      });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") throw e;
      throw new ApiError(0, `Cannot reach the API at ${API_URL}.`);
    }
    if (!res.ok) throw await parseError(res);
    return res.blob();
  },
  fileUrl: (id: string) => buildUrl(`/api/documents/${encodeURIComponent(id)}/file`),

  correctInvoice: (id: string, body: InvoiceCorrection) =>
    request<InvoiceOut>("PATCH", `/api/invoices/${encodeURIComponent(id)}`, { json: body }),

  async generateInvoicePdf(payload: CreateInvoicePayload): Promise<Blob> {
    let res: Response;
    try {
      res = await fetch(buildUrl("/api/invoices/generate"), {
        method: "POST",
        headers: headers({ "Content-Type": "application/json", Accept: "application/pdf" }),
        body: JSON.stringify({ ...payload, save_to_documents: false }),
      });
    } catch {
      throw new ApiError(0, `Cannot reach the API at ${API_URL}. Is the backend running?`);
    }
    if (!res.ok) throw await parseError(res);
    return res.blob();
  },

  createAndSaveInvoice: (payload: CreateInvoicePayload) =>
    request<UploadResult>("POST", "/api/invoices/generate", {
      json: { ...payload, save_to_documents: true },
    }),

  listSavedTemplates: () => request<SavedTemplateOut[]>("GET", "/api/invoice-templates"),
  saveTemplate: (body: SavedTemplateIn) =>
    request<SavedTemplateOut>("POST", "/api/invoice-templates", { json: body }),
  updateSavedTemplate: (id: string, body: SavedTemplatePatch) =>
    request<SavedTemplateOut>("PATCH", `/api/invoice-templates/${encodeURIComponent(id)}`, { json: body }),
  deleteSavedTemplate: (id: string) =>
    request<{ deleted: string }>("DELETE", `/api/invoice-templates/${encodeURIComponent(id)}`),

  search: (params: SearchParams) => request<SearchResponse>("GET", "/api/search", { query: { ...params } }),

  crossVerify: (left_document_id: string, right_document_id: string) =>
    request<CrossVerifyOut>("POST", "/api/cross-verify", { json: { left_document_id, right_document_id } }),
  listCrossVerifications: (limit = 20) => request<CrossVerifyOut[]>("GET", "/api/cross-verify", { query: { limit } }),
};

export const isActiveStatus = (s: DocStatus) => s === "queued" || s === "processing";
export const isProcessedStatus = (s: DocStatus) => s === "completed" || s === "needs_review";
