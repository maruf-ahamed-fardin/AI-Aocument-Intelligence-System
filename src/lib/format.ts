export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Parse an ISO timestamp from the API, treating timezone-naive strings (SQLite) as UTC. */
function parseApiDate(iso: string): Date {
  const trimmed = iso.trim();
  const hasTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(trimmed);
  const normalized = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(trimmed) && !hasTz
    ? `${trimmed.replace(" ", "T")}Z`
    : trimmed;
  return new Date(normalized);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = parseApiDate(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** "just now", "5 min ago", "3 h ago", then a short date. */
export function formatRelative(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return "—";
  const t = parseApiDate(iso).getTime();
  if (Number.isNaN(t)) return iso;
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)} d ago`;
  return new Date(t).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

/** ISO date (YYYY-MM-DD) shown as a readable date without timezone shifts. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

export function formatMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

/** Adds thousands separators to a decimal string without converting it to a float. */
export function groupDigits(amount: string): string {
  const m = /^(-?)(\d+)(\.\d+)?$/.exec(amount.trim());
  if (!m) return amount;
  return `${m[1]}${m[2].replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${m[3] ?? ""}`;
}

/** Money comes from the API as a decimal string; it is displayed digit-for-digit, never via float. */
export function formatMoney(amount: string | null | undefined, currency?: string | null): string {
  if (amount === null || amount === undefined || amount === "") return "—";
  return currency ? `${groupDigits(amount)} ${currency}` : groupDigits(amount);
}

export function fieldLabel(field: string): string {
  const labels: Record<string, string> = {
    invoice_number: "Invoice number",
    invoice_date: "Invoice date",
    supplier_name: "Supplier",
    customer_name: "Customer",
    subtotal: "Subtotal",
    tax: "Tax",
    total: "Total",
    currency: "Currency",
    line_items: "Line items",
    unit_price: "Unit price",
    quantity: "Quantity",
    amount: "Amount",
    status: "Status",
  };
  return labels[field] ?? field.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export function pageRange(start: number | null, end: number | null, sheet: string | null): string {
  if (sheet) return `Sheet “${sheet}”`;
  if (start === null) return "";
  if (end === null || end === start) return `Page ${start}`;
  return `Pages ${start}–${end}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}
