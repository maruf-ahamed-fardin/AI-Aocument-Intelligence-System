/**
 * Typed client for the AI Document Intelligence API.
 * Types mirror backend/app/schemas.py. Money values are decimal strings ("123.45") and are
 * never converted to numbers for display.
 */

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");
const USE_PROXY = process.env.NEXT_PUBLIC_USE_API_PROXY === "true";
const API_KEY = USE_PROXY ? "" : process.env.NEXT_PUBLIC_API_KEY || "";
const AUTH_TOKEN_KEY = "docdesk-auth-token";

export function getAuthToken(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setAuthToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

// ---------------------------------------------------------------- enums
export type FileType = "pdf" | "image" | "xlsx" | "xls" | "csv";
export type DocRole = "invoice" | "purchase_order" | "receipt";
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
  doc_role?: DocRole;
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
  due_date?: string | null;
  payment_status?: PaymentStatus;
  amount_paid?: Money | null;
  balance_due?: Money | null;
  paid_at?: string | null;
  share_token?: string | null;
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

// ---------------------------------------------------------------- analytics
export interface CurrencyTotalOut {
  currency: string;
  total: Money;
  subtotal: Money;
  tax: Money;
  invoice_count: number;
}

export interface MonthlySpendOut {
  month: string;
  currency: string;
  total: Money;
  invoice_count: number;
}

export interface SupplierSpendOut {
  supplier_name: string;
  currency: string;
  total: Money;
  invoice_count: number;
  share_pct: number;
}

export interface IssueCodeCountOut {
  code: string;
  severity: Severity;
  count: number;
}

export interface FileTypeCountOut {
  file_type: string;
  count: number;
  share_pct: number;
}

export interface CustomerSpendOut {
  customer_name: string;
  currency: string;
  total: Money;
  invoice_count: number;
  share_pct: number;
}

export interface VerificationStatsOut {
  two_way_total: number;
  two_way_matches: number;
  two_way_mismatches: number;
  three_way_total: number;
  three_way_approved: number;
  three_way_variance: number;
  three_way_blocked: number;
}

export interface DirectoryStatsOut {
  saved_templates: number;
  saved_suppliers: number;
  saved_customers: number;
  catalog_items: number;
}

export interface RecentInvoiceOut {
  id: string;
  document_id: string;
  filename: string;
  doc_role: string;
  invoice_number: string | null;
  invoice_date: string | null;
  supplier_name: string | null;
  customer_name: string | null;
  subtotal: Money | null;
  tax: Money | null;
  total: Money | null;
  currency: string | null;
  status: string;
  due_date?: string | null;
  payment_status?: PaymentStatus;
  amount_paid?: string;
  balance_due?: string | null;
  issue_count: number;
  extraction_method: string;
}

export type PaymentStatus = "unpaid" | "partial" | "paid" | "overdue";

export interface PaymentStatsOut {
  unpaid_count: number;
  partial_count: number;
  paid_count: number;
  overdue_count: number;
  collected_total: Money;
  outstanding_total: Money;
  overdue_total: Money;
}

export interface ShareLinkOut {
  share_token: string;
  invoice_id: string;
}

export interface PublicInvoiceOut {
  id: string;
  invoice_number: string | null;
  invoice_date: string | null;
  due_date: string | null;
  supplier_name: string | null;
  customer_name: string | null;
  subtotal: Money | null;
  tax: Money | null;
  total: Money | null;
  currency: string | null;
  payment_status: PaymentStatus;
  amount_paid: Money | null;
  balance_due: Money | null;
  paid_at: string | null;
  filename: string;
  line_items: LineItemOut[];
}

export interface ActivityItemOut {
  kind: "upload" | "correction" | "approval" | "two_way" | "three_way" | string;
  title: string;
  subtitle: string;
  status: string;
  href: string;
  created_at: string;
}

export interface AnomalyItemOut {
  id: string;
  kind: "duplicate" | "near_duplicate" | "price_spike" | string;
  severity: "error" | "warning";
  document_id: string;
  invoice_id: string;
  filename: string;
  invoice_number: string | null;
  invoice_date: string | null;
  supplier_name: string | null;
  currency: string | null;
  amount: Money;
  baseline_amount: Money | null;
  delta_pct: number | null;
  related_document_id: string | null;
  related_invoice_number: string | null;
  item_description: string | null;
  message: string;
}

export interface AnomaliesOut {
  total_count: number;
  near_duplicate_count: number;
  price_spike_count: number;
  items: AnomalyItemOut[];
}

export interface TaxCurrencySummaryOut {
  currency: string;
  invoice_count: number;
  taxed_invoice_count: number;
  subtotal: Money;
  tax: Money;
  total: Money;
  effective_tax_rate_pct: string;
}

export interface TaxSupplierRowOut {
  supplier_name: string;
  invoice_count: number;
  subtotal: Money;
  tax: Money;
  total: Money;
  effective_tax_rate_pct: string;
}

export interface TaxMonthRowOut {
  month: string;
  invoice_count: number;
  subtotal: Money;
  tax: Money;
  total: Money;
  effective_tax_rate_pct: string;
}

export interface TaxInvoiceRowOut {
  id: string;
  document_id: string;
  filename: string;
  invoice_number: string | null;
  invoice_date: string | null;
  supplier_name: string;
  currency: string;
  subtotal: Money;
  tax: Money;
  total: Money;
  effective_tax_rate_pct: string;
  status: InvoiceStatus;
  payment_status: PaymentStatus;
}

export interface TaxSummaryOut {
  date_from: string | null;
  date_to: string | null;
  available_currencies: string[];
  active_currency: string;
  invoice_count: number;
  taxed_invoice_count: number;
  subtotal: Money;
  tax: Money;
  total: Money;
  effective_tax_rate_pct: string;
  by_currency: TaxCurrencySummaryOut[];
  by_supplier: TaxSupplierRowOut[];
  by_month: TaxMonthRowOut[];
  invoices: TaxInvoiceRowOut[];
}

export interface BulkActionOut {
  action: "approve" | "mark_paid" | "delete" | string;
  requested: number;
  affected: number;
  skipped: number;
  errors: string[];
}

export interface WebhookEndpointOut {
  id: string;
  name: string;
  url: string;
  secret_preview: string;
  secret?: string | null;
  events: string[];
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface WebhookDeliveryOut {
  id: number;
  endpoint_id: string;
  endpoint_name: string | null;
  event: string;
  status_code: number | null;
  ok: boolean;
  error: string | null;
  duration_ms: number | null;
  created_at: string;
}

export interface AnalyticsOut {
  available_currencies: string[];
  active_currency: string | null;
  totals_by_currency: CurrencyTotalOut[];
  document_count: number;
  invoice_count: number;
  ok_count: number;
  approved_count: number;
  needs_review_count: number;
  auto_pass_rate: number;
  avg_processing_ms: number | null;
  monthly_spend: MonthlySpendOut[];
  top_suppliers: SupplierSpendOut[];
  top_customers?: CustomerSpendOut[];
  issues_by_code: IssueCodeCountOut[];
  status_breakdown: Record<string, number>;
  documents_by_status?: Record<string, number>;
  documents_by_type?: FileTypeCountOut[];
  documents_by_role?: Record<string, number>;
  extraction_methods?: Record<string, number>;
  verification_stats?: VerificationStatsOut;
  directory_stats?: DirectoryStatsOut;
  payment_stats?: PaymentStatsOut;
  recent_invoices?: RecentInvoiceOut[];
  recent_activity?: ActivityItemOut[];
}

// ---------------------------------------------------------------- copilot / chat
export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  question: string;
  history?: ChatTurn[];
  currency?: string;
}

export interface CopilotCitation {
  document_id: string;
  filename: string;
  invoice_id: string | null;
  invoice_number: string | null;
  supplier_name: string | null;
  total: Money | null;
  currency: string | null;
  page_number: number | null;
  snippet: string | null;
}

export interface CopilotMetric {
  label: string;
  value: string;
}

export interface ChatResponse {
  answer: string;
  mode: "gemini" | "fallback";
  citations: CopilotCitation[];
  summary_metrics: CopilotMetric[];
  follow_ups: string[];
}

// ---------------------------------------------------------------- 3-way matching
export type ThreeWayStatus = "approved" | "variance" | "blocked";

export interface ThreeWayHeaderCheck {
  field: string;
  status: "match" | "variance" | "blocked";
  po: string | null;
  receipt: string | null;
  invoice: string | null;
}

export interface ThreeWayFinding {
  severity: "variance" | "blocked";
  code: string;
  message: string;
}

export interface ThreeWayLineItem {
  description: string;
  ordered_qty: string | null;
  delivered_qty: string | null;
  billed_qty: string | null;
  po_unit_price: Money | null;
  billed_unit_price: Money | null;
  po_amount: Money | null;
  billed_amount: Money | null;
  qty_variance: string | null;
  price_variance: Money | null;
  status: "match" | "variance" | "blocked";
  flags: string[];
}

export interface ThreeWaySummary {
  po_total: Money | null;
  receipt_total: Money | null;
  invoice_total: Money | null;
  overbill_amount: Money | null;
  currency: string | null;
  matched_lines: number;
  blocked_lines: number;
  variance_lines: number;
  total_lines: number;
}

export interface ThreeWayMatchResult {
  status: ThreeWayStatus;
  verdict_message: string;
  summary: ThreeWaySummary;
  header_checks: ThreeWayHeaderCheck[];
  findings: ThreeWayFinding[];
  line_items: ThreeWayLineItem[];
}

export interface ThreeWayMatchOut {
  id: string;
  po_document_id: string;
  receipt_document_id: string;
  invoice_document_id: string;
  status: ThreeWayStatus;
  summary: ThreeWaySummary;
  result: ThreeWayMatchResult;
  created_at: string;
}

// ---------------------------------------------------------------- saved directory
export interface SavedPartyIn {
  role: "supplier" | "customer";
  name: string;
  details?: string | null;
  default_currency?: string | null;
}

export interface SavedPartyOut {
  id: string;
  role: "supplier" | "customer";
  name: string;
  details: string | null;
  default_currency: string | null;
  created_at: string;
  updated_at: string;
}

export interface SavedCatalogItemIn {
  description: string;
  default_quantity?: string;
  unit_price: string;
  currency?: string | null;
}

export interface SavedCatalogItemOut {
  id: string;
  description: string;
  default_quantity: string;
  unit_price: Money;
  currency: string | null;
  created_at: string;
  updated_at: string;
}

export interface AIDesignRequest {
  prompt: string;
  style?: string;
  accent_color?: string | null;
  company_name?: string | null;
  current_html?: string | null;
}

export interface AIDesignResponse {
  name: string;
  summary: string;
  accent_color: string;
  html: string;
  model: string;
}

export type UserRole = "admin" | "accountant" | "viewer";

export interface WorkspaceOut {
  id: string;
  name: string;
  slug: string;
  created_at: string;
}

export interface UserOut {
  id: string;
  workspace_id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  last_login_at: string | null;
}

export interface AuthStatusOut {
  auth_enforced: boolean;
  has_users: boolean;
  authenticated: boolean;
  user: UserOut | null;
  workspace: WorkspaceOut | null;
}

export interface AuthTokenOut {
  access_token: string;
  token_type: string;
  user: UserOut;
  workspace: WorkspaceOut;
}

export interface ApprovalRuleOut {
  id: string;
  workspace_id: string;
  currency: string;
  auto_approve_max_amount: Money | null;
  require_admin_above: Money | null;
  require_zero_issues: boolean;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuditLogOut {
  id: number;
  workspace_id: string | null;
  user_id: string | null;
  user_email: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  detail: string | null;
  created_at: string;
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
  const tok = getAuthToken();
  if (tok) h.Authorization = `Bearer ${tok}`;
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
      credentials: "include",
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
      const tok = getAuthToken();
      if (tok) xhr.setRequestHeader("Authorization", `Bearer ${tok}`);
      xhr.withCredentials = true;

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
        headers: headers(),
        credentials: "include",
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
  generateAIDesign: (body: AIDesignRequest) =>
    request<AIDesignResponse>("POST", "/api/invoice-templates/ai-design", { json: body }),

  search: (params: SearchParams) => request<SearchResponse>("GET", "/api/search", { query: { ...params } }),

  crossVerify: (left_document_id: string, right_document_id: string) =>
    request<CrossVerifyOut>("POST", "/api/cross-verify", { json: { left_document_id, right_document_id } }),
  listCrossVerifications: (limit = 20) => request<CrossVerifyOut[]>("GET", "/api/cross-verify", { query: { limit } }),

  setDocumentRole: (id: string, doc_role: DocRole) =>
    request<DocumentOut>("PATCH", `/api/documents/${encodeURIComponent(id)}/role`, { json: { doc_role } }),

  analytics: (params: { date_from?: string; date_to?: string; currency?: string } = {}) =>
    request<AnalyticsOut>("GET", "/api/analytics", { query: params }),

  async exportInvoices(
    format: "csv" | "xlsx",
    params: Omit<SearchParams, "q" | "mode" | "limit" | "offset"> = {},
  ): Promise<{ blob: Blob; filename: string }> {
    let res: Response;
    const url = buildUrl("/api/invoices/export", { format, ...params });
    try {
      res = await fetch(url, {
        headers: headers(),
        credentials: "include",
        cache: "no-store",
      });
    } catch {
      throw new ApiError(0, `Cannot reach the API at ${API_URL}. Is the backend running?`);
    }
    if (!res.ok) throw await parseError(res);
    const cd = res.headers.get("content-disposition") || "";
    const match = cd.match(/filename="?([^";]+)"?/i);
    return {
      blob: await res.blob(),
      filename: match ? match[1] : `docdesk-invoices.${format}`,
    };
  },

  chat: (body: ChatRequest) => request<ChatResponse>("POST", "/api/chat", { json: body }),

  threeWayMatch: (po_document_id: string, receipt_document_id: string, invoice_document_id: string) =>
    request<ThreeWayMatchOut>("POST", "/api/three-way-match", {
      json: { po_document_id, receipt_document_id, invoice_document_id },
    }),
  listThreeWayMatches: (limit = 20) =>
    request<ThreeWayMatchOut[]>("GET", "/api/three-way-match", { query: { limit } }),

  listParties: (role?: "supplier" | "customer") =>
    request<SavedPartyOut[]>("GET", "/api/parties", { query: role ? { role } : undefined }),
  createParty: (body: SavedPartyIn) =>
    request<SavedPartyOut>("POST", "/api/parties", { json: body }),
  deleteParty: (id: string) =>
    request<{ deleted: string }>("DELETE", `/api/parties/${encodeURIComponent(id)}`),

  listCatalogItems: () => request<SavedCatalogItemOut[]>("GET", "/api/catalog-items"),
  createCatalogItem: (body: SavedCatalogItemIn) =>
    request<SavedCatalogItemOut>("POST", "/api/catalog-items", { json: body }),
  deleteCatalogItem: (id: string) =>
    request<{ deleted: string }>("DELETE", `/api/catalog-items/${encodeURIComponent(id)}`),

  // Auth, Team, Approval Rules & Audit Log
  authStatus: () => request<AuthStatusOut>("GET", "/api/auth/status"),
  register: (body: { workspace_name: string; full_name: string; email: string; password: string }) =>
    request<AuthTokenOut>("POST", "/api/auth/register", { json: body }),
  login: (body: { email: string; password: string }) =>
    request<AuthTokenOut>("POST", "/api/auth/login", { json: body }),
  logout: () => request<{ ok: boolean }>("POST", "/api/auth/logout"),
  me: () => request<UserOut>("GET", "/api/auth/me"),

  listTeamMembers: () => request<UserOut[]>("GET", "/api/team/members"),
  createTeamMember: (body: { full_name: string; email: string; password: string; role: UserRole }) =>
    request<UserOut>("POST", "/api/team/members", { json: body }),
  updateTeamMember: (id: string, body: { full_name?: string; role?: UserRole; is_active?: boolean; password?: string }) =>
    request<UserOut>("PATCH", `/api/team/members/${encodeURIComponent(id)}`, { json: body }),
  deleteTeamMember: (id: string) =>
    request<{ deleted: string }>("DELETE", `/api/team/members/${encodeURIComponent(id)}`),

  listApprovalRules: () => request<ApprovalRuleOut[]>("GET", "/api/approval-rules"),
  saveApprovalRule: (body: {
    currency: string;
    auto_approve_max_amount: string | null;
    require_admin_above: string | null;
    require_zero_issues: boolean;
    enabled: boolean;
  }) => request<ApprovalRuleOut>("POST", "/api/approval-rules", { json: body }),
  deleteApprovalRule: (id: string) =>
    request<{ deleted: string }>("DELETE", `/api/approval-rules/${encodeURIComponent(id)}`),

  listAuditLogs: (limit = 50) => request<AuditLogOut[]>("GET", "/api/audit-logs", { query: { limit } }),

  // Payment Lifecycle & Public Client Share Links
  updateInvoicePayment: (
    id: string,
    body: { payment_status?: "unpaid" | "partial" | "paid"; amount_paid?: string | null; due_date?: string | null },
  ) => request<InvoiceOut>("PATCH", `/api/invoices/${encodeURIComponent(id)}/payment`, { json: body }),
  createShareLink: (id: string) =>
    request<ShareLinkOut>("POST", `/api/invoices/${encodeURIComponent(id)}/share`),
  revokeShareLink: (id: string) =>
    request<{ revoked: string }>("DELETE", `/api/invoices/${encodeURIComponent(id)}/share`),
  async getSharedInvoice(token: string): Promise<PublicInvoiceOut> {
    const res = await fetch(buildUrl(`/api/share/${encodeURIComponent(token)}`), { cache: "no-store" });
    if (!res.ok) throw await parseError(res);
    return (await res.json()) as PublicInvoiceOut;
  },
  sharedPdfUrl: (token: string) => buildUrl(`/api/share/${encodeURIComponent(token)}/pdf`),

  // Fraud Guard & Monthly Tax/VAT Reports
  anomalies: (params: { currency?: string; date_from?: string; date_to?: string } = {}) =>
    request<AnomaliesOut>("GET", "/api/anomalies", { query: params }),
  taxSummary: (params: { currency?: string; date_from?: string; date_to?: string } = {}) =>
    request<TaxSummaryOut>("GET", "/api/reports/tax-summary", { query: params }),
  async exportTaxSummary(
    format: "pdf" | "xlsx",
    params: { currency?: string; date_from?: string; date_to?: string } = {},
  ): Promise<{ blob: Blob; filename: string }> {
    let res: Response;
    const url = buildUrl("/api/reports/tax-summary/export", { format, ...params });
    try {
      res = await fetch(url, {
        headers: headers(),
        credentials: "include",
        cache: "no-store",
      });
    } catch {
      throw new ApiError(0, `Cannot reach the API at ${API_URL}. Is the backend running?`);
    }
    if (!res.ok) throw await parseError(res);
    const cd = res.headers.get("content-disposition") || "";
    const match = cd.match(/filename="?([^";]+)"?/i);
    return {
      blob: await res.blob(),
      filename: match ? match[1] : `docdesk-tax-summary.${format}`,
    };
  },

  // Bulk Multi-Select Actions, Accounting Sync & Webhooks
  bulkDocumentAction: (document_ids: string[], action: "approve" | "mark_paid" | "delete") =>
    request<BulkActionOut>("POST", "/api/documents/bulk", { json: { document_ids, action } }),

  async bulkDocumentExport(
    document_ids: string[],
    format: "xlsx" | "csv" | "quickbooks_csv" | "xero_csv",
  ): Promise<{ blob: Blob; filename: string }> {
    let res: Response;
    try {
      res = await fetch(buildUrl("/api/documents/bulk-export"), {
        method: "POST",
        headers: headers({ "Content-Type": "application/json" }),
        body: JSON.stringify({ document_ids, format }),
        credentials: "include",
        cache: "no-store",
      });
    } catch {
      throw new ApiError(0, `Cannot reach the API at ${API_URL}. Is the backend running?`);
    }
    if (!res.ok) throw await parseError(res);
    const cd = res.headers.get("content-disposition") || "";
    const match = cd.match(/filename="?([^";]+)"?/i);
    return {
      blob: await res.blob(),
      filename: match ? match[1] : `docdesk-selected.${format === "xlsx" ? "xlsx" : "csv"}`,
    };
  },

  async exportAccounting(
    format: "quickbooks_csv" | "xero_csv",
    params: { currency?: string; date_from?: string; date_to?: string } = {},
  ): Promise<{ blob: Blob; filename: string }> {
    let res: Response;
    try {
      res = await fetch(buildUrl("/api/accounting/export", { format, ...params }), {
        headers: headers(),
        credentials: "include",
        cache: "no-store",
      });
    } catch {
      throw new ApiError(0, `Cannot reach the API at ${API_URL}. Is the backend running?`);
    }
    if (!res.ok) throw await parseError(res);
    const cd = res.headers.get("content-disposition") || "";
    const match = cd.match(/filename="?([^";]+)"?/i);
    return {
      blob: await res.blob(),
      filename: match ? match[1] : `docdesk-${format}.csv`,
    };
  },

  listWebhooks: () => request<WebhookEndpointOut[]>("GET", "/api/webhooks"),
  createWebhook: (body: { name: string; url: string; events: string[]; secret?: string | null; enabled?: boolean }) =>
    request<WebhookEndpointOut>("POST", "/api/webhooks", { json: body }),
  updateWebhook: (id: string, body: { name?: string; url?: string; events?: string[]; enabled?: boolean }) =>
    request<WebhookEndpointOut>("PATCH", `/api/webhooks/${encodeURIComponent(id)}`, { json: body }),
  deleteWebhook: (id: string) =>
    request<{ deleted: string }>("DELETE", `/api/webhooks/${encodeURIComponent(id)}`),
  testWebhook: (id: string) =>
    request<WebhookDeliveryOut>("POST", `/api/webhooks/${encodeURIComponent(id)}/test`),
  listWebhookDeliveries: (limit = 40) =>
    request<WebhookDeliveryOut[]>("GET", "/api/webhooks/deliveries", { query: { limit } }),
};

export const isActiveStatus = (s: DocStatus) => s === "queued" || s === "processing";
export const isProcessedStatus = (s: DocStatus) => s === "completed" || s === "needs_review";
