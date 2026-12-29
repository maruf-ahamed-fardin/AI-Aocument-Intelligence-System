"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api, errorMessage, FILE_TYPES, INVOICE_STATUSES, type SearchMode, type SearchParams } from "@/lib/api";
import { cx, formatDate } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { Highlight } from "@/components/Highlight";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import {
  Badge,
  buttonClass,
  Card,
  Chip,
  EmptyState,
  ErrorBox,
  FileTypeIcon,
  inputClass,
  labelClass,
  Money,
  PageHeader,
  Segmented,
  selectClass,
  SkeletonRows,
  statusLabel,
} from "@/components/ui";

const PAGE_SIZE = 20;

type Filters = Required<Pick<SearchParams,
  "q" | "supplier" | "customer" | "status" | "currency" | "file_type" | "date_from" | "date_to" | "min_total" | "max_total">> & {
  mode: SearchMode;
};

const EMPTY: Filters = {
  q: "", mode: "hybrid", supplier: "", customer: "", status: "", currency: "", file_type: "",
  date_from: "", date_to: "", min_total: "", max_total: "",
};

const MODES: { id: SearchMode; label: string; help: string }[] = [
  { id: "hybrid", label: "Smart", help: "Combines exact words and meaning. The best choice for most searches." },
  { id: "keyword", label: "Exact words", help: "Finds the words you type, like an invoice number or a company name." },
  { id: "semantic", label: "By meaning", help: "Finds invoices about the same thing, even when other words are used." },
];

const EXAMPLES = ["office furniture", "consulting services", "cloud hosting", "INV-"];

const FILTER_KEYS = ["supplier", "customer", "status", "currency", "file_type", "date_from", "date_to", "min_total", "max_total"] as const;

const MATCH_LABEL: Record<string, string> = {
  keyword: "word match",
  semantic: "similar meaning",
  hybrid: "words + meaning",
  field: "field match",
  filter: "filter",
};

export default function SearchPage() {
  const { notify } = useToast();
  const [form, setForm] = useState<Filters>(EMPTY);
  const [submitted, setSubmitted] = useState<{ filters: Filters; offset: number } | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [exporting, setExporting] = useState<"csv" | "xlsx" | null>(null);

  async function handleExport(format: "csv" | "xlsx") {
    if (!submitted) return;
    setExporting(format);
    try {
      const f = submitted.filters;
      const { blob, filename } = await api.exportInvoices(format, {
        supplier: f.supplier.trim() || undefined,
        customer: f.customer.trim() || undefined,
        status: f.status.trim() || undefined,
        currency: f.currency.trim() || undefined,
        file_type: f.file_type.trim() || undefined,
        date_from: f.date_from.trim() || undefined,
        date_to: f.date_to.trim() || undefined,
        min_total: f.min_total.trim() || undefined,
        max_total: f.max_total.trim() || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.rel = "noopener";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify(`Exported ${filename}`, "success");
    } catch (e) {
      notify(errorMessage(e), "error");
    } finally {
      setExporting(null);
    }
  }

  const key = submitted ? JSON.stringify(submitted) : null;
  const res = useApi(key, () => {
    if (!submitted) return Promise.reject(new Error("No search submitted"));
    const f = submitted.filters;
    const trimmed = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])) as Filters;
    return api.search({ ...trimmed, limit: PAGE_SIZE, offset: submitted.offset });
  });

  const set = (k: keyof Filters) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const activeFilters = FILTER_KEYS.filter((k) => form[k].trim() !== "").length;

  function run(next: Filters) {
    setForm(next);
    setSubmitted({ filters: next, offset: 0 });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    run(form);
  }

  const offset = submitted?.offset ?? 0;
  const mode = MODES.find((m) => m.id === form.mode) ?? MODES[0];

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Search"
        title="Find any invoice"
        description="Search by invoice number, company, product or a description of what was bought. Narrow it down with filters."
      />

      <Card>
        <form onSubmit={onSubmit} className="space-y-4" role="search" aria-label="Search invoices">
          <div className="flex flex-col gap-3 md:flex-row">
            <div className="relative flex-1">
              <Icon name="search" size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-300" />
              <label htmlFor="s-q" className="sr-only">Search</label>
              <input
                id="s-q"
                type="search"
                className={cx(inputClass, "h-12 pl-12 text-base")}
                value={form.q}
                onChange={set("q")}
                maxLength={300}
                placeholder="Try “office chairs”, a supplier, or an invoice number"
                autoComplete="off"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <button
                type="button"
                className={cx(buttonClass("secondary", "lg"), "h-12", showFilters && "border-ember-300 bg-ember-50")}
                onClick={() => setShowFilters((s) => !s)}
                aria-expanded={showFilters}
                aria-controls="search-filters"
              >
                <Icon name="sliders" size={17} />
                Filters
                {activeFilters > 0 && <span className="num rounded-md bg-ember-500 px-1.5 text-xs text-white">{activeFilters}</span>}
              </button>
              <button type="submit" className={cx(buttonClass("primary", "lg"), "h-12 px-6")}>Search</button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Segmented<SearchMode>
              label="Search mode"
              size="sm"
              fullWidth
              value={form.mode}
              onChange={(m) => setForm((f) => ({ ...f, mode: m }))}
              options={MODES.map((m) => ({ id: m.id, label: m.label }))}
            />
            <p className="text-xs text-ink-500">{mode.help}</p>
          </div>

          {showFilters && (
            <div id="search-filters" className="rounded-lg border border-line bg-paper/60 p-3.5 sm:p-4">
              <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
                <div>
                  <label htmlFor="s-supplier" className={labelClass}>Supplier</label>
                  <input id="s-supplier" className={inputClass} value={form.supplier} onChange={set("supplier")} maxLength={200} />
                </div>
                <div>
                  <label htmlFor="s-customer" className={labelClass}>Customer</label>
                  <input id="s-customer" className={inputClass} value={form.customer} onChange={set("customer")} maxLength={200} />
                </div>
                <div>
                  <label htmlFor="s-status" className={labelClass}>Review status</label>
                  <select id="s-status" className={selectClass} value={form.status} onChange={set("status")}>
                    <option value="">Any</option>
                    {INVOICE_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="s-currency" className={labelClass}>Currency</label>
                  <input id="s-currency" className={inputClass} value={form.currency}
                    onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") }))}
                    placeholder="EUR" maxLength={3} />
                </div>
                <div>
                  <label htmlFor="s-type" className={labelClass}>File type</label>
                  <select id="s-type" className={selectClass} value={form.file_type} onChange={set("file_type")}>
                    <option value="">Any</option>
                    {FILE_TYPES.map((t) => <option key={t} value={t}>{t === "image" ? "Image" : t.toUpperCase()}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="s-from" className={labelClass}>Dated from</label>
                  <input id="s-from" type="date" className={inputClass} value={form.date_from} onChange={set("date_from")} />
                </div>
                <div>
                  <label htmlFor="s-to" className={labelClass}>Dated to</label>
                  <input id="s-to" type="date" className={inputClass} value={form.date_to} onChange={set("date_to")} min={form.date_from || undefined} />
                </div>
                <div>
                  <label htmlFor="s-min" className={labelClass}>Total from</label>
                  <input id="s-min" inputMode="decimal" className={cx(inputClass, "num")} value={form.min_total} onChange={set("min_total")} placeholder="0.00" pattern="\d*([.,]\d+)?" />
                </div>
                <div>
                  <label htmlFor="s-max" className={labelClass}>Total up to</label>
                  <input id="s-max" inputMode="decimal" className={cx(inputClass, "num")} value={form.max_total} onChange={set("max_total")} placeholder="0.00" pattern="\d*([.,]\d+)?" />
                </div>
                <div className="flex items-end">
                  <button type="button" className={cx(buttonClass("ghost"), "w-full")} disabled={activeFilters === 0}
                    onClick={() => setForm((f) => ({ ...EMPTY, q: f.q, mode: f.mode }))}>
                    Clear filters
                  </button>
                </div>
              </div>
            </div>
          )}
        </form>
      </Card>

      {!submitted ? (
        <Card>
          <EmptyState icon="search" title="Search across every document">
            <p>Only the invoices you have uploaded are searched. A few ideas:</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {EXAMPLES.map((ex) => (
                <button key={ex} type="button" onClick={() => run({ ...form, q: ex })}
                  className="rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-medium text-ink-700 shadow-sm transition-colors hover:border-ember-300 hover:bg-ember-50 hover:text-ember-800">
                  {ex}
                </button>
              ))}
            </div>
          </EmptyState>
        </Card>
      ) : (
        <Card
          flush
          title={res.data ? `${res.data.total} result${res.data.total === 1 ? "" : "s"}` : "Searching…"}
          actions={
            res.data && res.data.total > 0 ? (
              <>
                <button
                  type="button"
                  className={buttonClass("secondary", "sm")}
                  disabled={exporting !== null}
                  onClick={() => void handleExport("csv")}
                >
                  <Icon name="download" size={14} /> CSV
                </button>
                <button
                  type="button"
                  className={buttonClass("secondary", "sm")}
                  disabled={exporting !== null}
                  onClick={() => void handleExport("xlsx")}
                >
                  <Icon name="fileSpreadsheet" size={14} /> Excel
                </button>
              </>
            ) : undefined
          }
          description={
            res.data && (
              <>
                {MODES.find((m) => m.id === res.data?.mode)?.label ?? res.data.mode} search
                {res.data.mode !== "keyword" && !res.data.embedding_model && " · meaning search unavailable, matched words instead"}
              </>
            )
          }
        >
          {res.error && <div className="p-5"><ErrorBox message={res.error} onRetry={res.reload} /></div>}
          {res.loading && <SkeletonRows rows={4} />}
          {res.data && res.data.items.length === 0 && (
            <EmptyState icon="search" title="No invoices match">Try different words, the “By meaning” mode, or fewer filters.</EmptyState>
          )}
          {res.data && res.data.items.length > 0 && (
            <>
              <ul className="divide-y divide-line">
                {res.data.items.map((h, i) => (
                  <li key={`${h.document_id}-${h.invoice_id ?? ""}-${h.page_number ?? ""}-${i}`} className="group relative px-4 py-4 sm:px-5 transition-colors hover:bg-ink-50/70">
                    <div className="flex gap-3 sm:gap-4">
                      <span className="max-sm:hidden"><FileTypeIcon type={h.file_type} /></span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                          <div className="min-w-0">
                            <Link
                              href={`/documents/${h.document_id}`}
                              className="font-semibold text-ink-900 after:absolute after:inset-0 after:content-[''] group-hover:text-ember-700"
                            >
                              {h.supplier_name ?? (h.invoice_number ? `Invoice ${h.invoice_number}` : h.filename)}
                            </Link>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-500">
                              {h.invoice_number && <span className="font-medium text-ink-600">{h.invoice_number}</span>}
                              {h.invoice_date && <span>{formatDate(h.invoice_date)}</span>}
                              {h.customer_name && <span>to {h.customer_name}</span>}
                              <span className="truncate text-ink-400">
                                {h.filename}{h.page_number !== null && `, page ${h.page_number}`}
                              </span>
                            </p>
                          </div>
                          <div className="text-right">
                            <Money amount={h.total} currency={h.currency} className="text-base font-semibold text-ink-900" />
                            <div className="mt-1 flex items-center justify-end gap-1.5">
                              {h.status && <Badge value={h.status} />}
                            </div>
                          </div>
                        </div>
                        {h.snippet && (
                          <p className="mt-2 line-clamp-2 border-l-2 border-ember-200 pl-3 text-sm leading-relaxed text-ink-600">
                            <Highlight text={h.snippet} />
                          </p>
                        )}
                        <div className="mt-2 flex items-center gap-2">
                          <Chip>{MATCH_LABEL[h.match] ?? h.match}</Chip>
                          <span className="num text-xs text-ink-300" title="Relevance score">relevance {h.score.toFixed(3)}</span>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              {res.data.total > PAGE_SIZE && (
                <div className="flex flex-col items-center gap-2.5 border-t border-line px-4 py-3 text-xs text-ink-500 sm:flex-row sm:justify-between sm:px-5">
                  <span className="num">{offset + 1}–{offset + res.data.items.length} of {res.data.total}</span>
                  <span className="flex gap-2">
                    <button type="button" className={buttonClass("secondary", "sm")} disabled={offset === 0}
                      onClick={() => submitted && setSubmitted({ ...submitted, offset: Math.max(0, offset - PAGE_SIZE) })}>
                      <Icon name="arrowLeft" size={14} /> Previous
                    </button>
                    <button type="button" className={buttonClass("secondary", "sm")} disabled={offset + PAGE_SIZE >= res.data.total}
                      onClick={() => submitted && setSubmitted({ ...submitted, offset: offset + PAGE_SIZE })}>
                      Next <Icon name="arrowRight" size={14} />
                    </button>
                  </span>
                </div>
              )}
            </>
          )}
        </Card>
      )}
    </div>
  );
}
