export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

/** Money comes from the API as a decimal string; it is displayed verbatim, never via float. */
export function formatMoney(amount: string | null | undefined, currency?: string | null): string {
  if (amount === null || amount === undefined || amount === "") return "—";
  return currency ? `${amount} ${currency}` : amount;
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
  if (sheet) return `Sheet "${sheet}"`;
  if (start === null) return "";
  if (end === null || end === start) return `Page ${start}`;
  return `Pages ${start}–${end}`;
}

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}
