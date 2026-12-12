"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api, FILE_TYPES, INVOICE_STATUSES, type SearchMode, type SearchParams } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { Highlight } from "@/components/Highlight";
import { Badge, buttonClass, Card, Empty, ErrorBox, inputClass, labelClass, Loading } from "@/components/ui";

const PAGE_SIZE = 20;

type Filters = Required<Pick<SearchParams,
  "q" | "supplier" | "customer" | "status" | "currency" | "file_type" | "date_from" | "date_to" | "min_total" | "max_total">> & {
  mode: SearchMode;
};

const EMPTY: Filters = {
  q: "", mode: "hybrid", supplier: "", customer: "", status: "", currency: "", file_type: "",
  date_from: "", date_to: "", min_total: "", max_total: "",
};

const MODES: { id: SearchMode; label: string }[] = [
  { id: "hybrid", label: "Hybrid (keyword + semantic)" },
  { id: "keyword", label: "Keyword" },
  { id: "semantic", label: "Semantic" },
];

export default function SearchPage() {
  const [form, setForm] = useState<Filters>(EMPTY);
  const [submitted, setSubmitted] = useState<{ filters: Filters; offset: number } | null>(null);

  const key = submitted ? JSON.stringify(submitted) : null;
  const res = useApi(key, () => {
    if (!submitted) return Promise.reject(new Error("No search submitted"));
    const f = submitted.filters;
    const trimmed = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])) as Filters;
    return api.search({ ...trimmed, limit: PAGE_SIZE, offset: submitted.offset });
  });

  const set = (k: keyof Filters) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitted({ filters: form, offset: 0 });
  }

  const offset = submitted?.offset ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Search</h1>
        <p className="text-sm text-slate-500">Find invoices by text, meaning, or structured filters.</p>
      </div>

      <Card>
        <form onSubmit={onSubmit} className="space-y-4" aria-label="Search invoices">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-64 flex-1">
              <label htmlFor="s-q" className={labelClass}>Query</label>
              <input id="s-q" type="search" className={inputClass} value={form.q} onChange={set("q")}
                placeholder='e.g. "cloud hosting services" or INV-2024-001' />
            </div>
            <div className="w-60">
              <label htmlFor="s-mode" className={labelClass}>Mode</label>
              <select id="s-mode" className={inputClass} value={form.mode} onChange={set("mode")}>
                {MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </div>
            <button type="submit" className={buttonClass("primary")}>Search</button>
            <button type="button" className={buttonClass("secondary")} onClick={() => { setForm(EMPTY); setSubmitted(null); }}>
              Clear
            </button>
          </div>

          <details className="group" open>
            <summary className="cursor-pointer text-xs font-medium text-slate-600">Filters</summary>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5">
              <div>
                <label htmlFor="s-supplier" className={labelClass}>Supplier</label>
                <input id="s-supplier" className={inputClass} value={form.supplier} onChange={set("supplier")} />
              </div>
              <div>
                <label htmlFor="s-customer" className={labelClass}>Customer</label>
                <input id="s-customer" className={inputClass} value={form.customer} onChange={set("customer")} />
              </div>
              <div>
                <label htmlFor="s-status" className={labelClass}>Invoice status</label>
                <select id="s-status" className={inputClass} value={form.status} onChange={set("status")}>
                  <option value="">Any</option>
                  {INVOICE_STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="s-currency" className={labelClass}>Currency</label>
                <input id="s-currency" className={inputClass} value={form.currency} onChange={set("currency")}
                  placeholder="EUR" maxLength={3} />
              </div>
              <div>
                <label htmlFor="s-type" className={labelClass}>File type</label>
                <select id="s-type" className={inputClass} value={form.file_type} onChange={set("file_type")}>
                  <option value="">Any</option>
                  {FILE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="s-from" className={labelClass}>Date from</label>
                <input id="s-from" type="date" className={inputClass} value={form.date_from} onChange={set("date_from")} />
              </div>
              <div>
                <label htmlFor="s-to" className={labelClass}>Date to</label>
                <input id="s-to" type="date" className={inputClass} value={form.date_to} onChange={set("date_to")} />
              </div>
              <div>
                <label htmlFor="s-min" className={labelClass}>Min total</label>
                <input id="s-min" inputMode="decimal" className={inputClass} value={form.min_total} onChange={set("min_total")} placeholder="0.00" />
              </div>
              <div>
                <label htmlFor="s-max" className={labelClass}>Max total</label>
                <input id="s-max" inputMode="decimal" className={inputClass} value={form.max_total} onChange={set("max_total")} placeholder="0.00" />
              </div>
            </div>
          </details>
        </form>
      </Card>

      <Card
        title={res.data ? `${res.data.total} result${res.data.total === 1 ? "" : "s"}` : "Results"}
        actions={
          res.data && (
            <span className="text-xs text-slate-500">
              mode: <span className="font-medium">{res.data.mode}</span>
              {res.data.mode !== "keyword" && (
                <> · embeddings: <span className="font-mono">{res.data.embedding_model ?? "none (keyword fallback)"}</span></>
              )}
            </span>
          )
        }
      >
        {!submitted && <Empty>Enter a query and/or filters, then press Search.</Empty>}
        {res.error && <ErrorBox message={res.error} onRetry={res.reload} />}
        {res.loading && <Loading label="Searching…" />}
        {res.data && res.data.items.length === 0 && <Empty>No matches. Try another mode or fewer filters.</Empty>}
        {res.data && res.data.items.length > 0 && (
          <>
            <ul className="divide-y divide-slate-100">
              {res.data.items.map((h, i) => (
                <li key={`${h.document_id}-${h.invoice_id ?? ""}-${h.page_number ?? ""}-${i}`} className="py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <Link href={`/documents/${h.document_id}`} className="font-medium text-blue-700 hover:underline">
                      {h.invoice_number ? `Invoice ${h.invoice_number}` : h.filename}
                    </Link>
                    <span className="flex items-center gap-2 text-xs text-slate-500">
                      <Badge value="info" label={h.match} />
                      <span title="Relevance score" className="font-mono">score {h.score.toFixed(3)}</span>
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-600">
                    <span>{h.filename}</span>
                    {h.page_number !== null && <span>page {h.page_number}</span>}
                    {h.supplier_name && <span>Supplier: {h.supplier_name}</span>}
                    {h.customer_name && <span>Customer: {h.customer_name}</span>}
                    {h.invoice_date && <span>{h.invoice_date}</span>}
                    {h.total && <span className="font-medium tabular-nums">{formatMoney(h.total, h.currency)}</span>}
                    {h.status && <Badge value={h.status} />}
                  </div>
                  {h.snippet && (
                    <p className="mt-1.5 line-clamp-3 rounded bg-slate-50 px-2 py-1 text-sm text-slate-700">
                      <Highlight text={h.snippet} />
                    </p>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
              <span>Showing {offset + 1}–{offset + res.data.items.length} of {res.data.total}</span>
              <span className="flex gap-2">
                <button type="button" className={buttonClass("secondary", "sm")} disabled={offset === 0}
                  onClick={() => submitted && setSubmitted({ ...submitted, offset: Math.max(0, offset - PAGE_SIZE) })}>
                  Previous
                </button>
                <button type="button" className={buttonClass("secondary", "sm")} disabled={offset + PAGE_SIZE >= res.data.total}
                  onClick={() => submitted && setSubmitted({ ...submitted, offset: offset + PAGE_SIZE })}>
                  Next
                </button>
              </span>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
