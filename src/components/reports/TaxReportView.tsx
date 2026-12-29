"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { api, errorMessage, type TaxSummaryOut } from "@/lib/api";
import { getDashboardDefaultCurrency, subscribeDefaultCurrency } from "@/lib/currencies";
import { cx, formatDate, groupDigits } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import {
  Badge,
  buttonClass,
  Card,
  EmptyState,
  ErrorBox,
  Money,
  PageHeader,
  Segmented,
  SkeletonRows,
  Tabs,
} from "@/components/ui";

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TaxReportView() {
  const { notify } = useToast();
  const defaultCurrency = useSyncExternalStore(
    subscribeDefaultCurrency,
    getDashboardDefaultCurrency,
    () => "BDT",
  );
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [datePreset, setDatePreset] = useState<"all" | "30d" | "90d" | "ytd" | "custom">("all");
  const [pickedCurrency, setPickedCurrency] = useState<string | null>(null);
  const [tab, setTab] = useState<"suppliers" | "months" | "invoices">("suppliers");
  const [exporting, setExporting] = useState<"pdf" | "xlsx" | null>(null);

  const currency = pickedCurrency ?? defaultCurrency;
  const key = JSON.stringify({ dateFrom, dateTo, currency });
  const res = useApi<TaxSummaryOut>(`tax-summary:${key}`, () =>
    api.taxSummary({
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      currency: currency || undefined,
    }),
  );

  const data = res.data;
  const activeCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of data?.by_currency ?? []) {
      map[c.currency.toUpperCase()] = c.invoice_count;
    }
    return map;
  }, [data]);

  async function handleExport(format: "pdf" | "xlsx") {
    setExporting(format);
    try {
      const { blob, filename } = await api.exportTaxSummary(format, {
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        currency: data?.active_currency || currency || undefined,
      });
      triggerDownload(blob, filename);
      notify(`Downloaded ${filename}`, "success");
    } catch (e) {
      notify(errorMessage(e), "error");
    } finally {
      setExporting(null);
    }
  }

  const activeCur = data?.active_currency || currency || "USD";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Reports"
        title="Tax & VAT Summary"
        description="Exact currency-isolated subtotal, VAT/tax, and effective tax rate breakdowns ready for accountants."
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              disabled={exporting !== null}
              onClick={() => void handleExport("xlsx")}
            >
              <Icon name="fileSpreadsheet" size={14} /> {exporting === "xlsx" ? "Exporting…" : "Download Excel"}
            </button>
            <button
              type="button"
              className={buttonClass("accent", "sm")}
              disabled={exporting !== null}
              onClick={() => void handleExport("pdf")}
            >
              <Icon name="download" size={14} /> {exporting === "pdf" ? "Generating…" : "Download PDF"}
            </button>
          </div>
        }
      />

      {/* Filter Bar */}
      <div className="relative z-20 flex flex-col gap-2.5 border-b border-line pb-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
        <div className="flex w-full items-center justify-between gap-2 sm:w-auto">
          <CurrencyPicker
            size="sm"
            allowAll={false}
            ariaLabel="Report currency"
            value={currency}
            onChange={setPickedCurrency}
            activeCounts={activeCounts}
          />
          <button
            type="button"
            onClick={res.reload}
            aria-label="Refresh tax report"
            title="Refresh tax report"
            className="grid h-9 w-9 place-items-center rounded-lg border border-line-strong bg-white text-ink-600 transition hover:bg-ink-50 hover:text-ink-900 sm:hidden"
          >
            <Icon name="refresh" size={14} />
          </button>
        </div>

        <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-1 sm:flex-row sm:flex-wrap sm:items-center">
          <Segmented<"all" | "30d" | "90d" | "ytd" | "custom">
            size="sm"
            fullWidth
            label="Report date range"
            value={datePreset}
            onChange={(preset) => {
              setDatePreset(preset);
              const iso = (d: Date) => d.toISOString().slice(0, 10);
              const today = new Date();
              if (preset === "all") {
                setDateFrom("");
                setDateTo("");
              } else if (preset === "30d") {
                const s = new Date(today);
                s.setDate(s.getDate() - 30);
                setDateFrom(iso(s));
                setDateTo(iso(today));
              } else if (preset === "90d") {
                const s = new Date(today);
                s.setDate(s.getDate() - 90);
                setDateFrom(iso(s));
                setDateTo(iso(today));
              } else if (preset === "ytd") {
                setDateFrom(`${today.getFullYear()}-01-01`);
                setDateTo(iso(today));
              }
            }}
            options={[
              { id: "all", label: "All time" },
              { id: "30d", label: "30D" },
              { id: "90d", label: "90D" },
              { id: "ytd", label: "YTD" },
              { id: "custom", label: "Custom" },
            ]}
          />
          {datePreset === "custom" && (
            <div className="grid w-full grid-cols-2 items-center gap-2 rounded-lg border border-line-strong bg-white px-2.5 py-1.5 text-xs sm:inline-flex sm:h-8 sm:w-auto sm:gap-1.5 sm:py-0">
              <input
                type="date"
                aria-label="Date from"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full min-w-0 bg-transparent font-mono text-xs text-ink-800 outline-none sm:w-[116px]"
              />
              <span aria-hidden className="hidden text-ink-300 sm:inline">–</span>
              <input
                type="date"
                aria-label="Date to"
                min={dateFrom || undefined}
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full min-w-0 bg-transparent font-mono text-xs text-ink-800 outline-none sm:w-[116px]"
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={res.reload}
          aria-label="Refresh tax report"
          title="Refresh tax report"
          className="hidden h-8 w-8 place-items-center rounded-lg border border-line-strong bg-white text-ink-600 transition hover:bg-ink-50 hover:text-ink-900 sm:grid"
        >
          <Icon name="refresh" size={14} />
        </button>
      </div>

      {res.error && <ErrorBox message={res.error} onRetry={res.reload} />}
      {res.loading && !data && <Card><SkeletonRows rows={5} /></Card>}

      {data && (
        <>
          {/* Multi-currency quick switcher (never mixed) */}
          {data.by_currency.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-card)] border border-line bg-white px-4 py-2.5 text-xs">
              <span className="font-semibold text-ink-500">Available currencies:</span>
              {data.by_currency.map((c) => {
                const isSelected = c.currency === activeCur;
                return (
                  <button
                    key={c.currency}
                    type="button"
                    onClick={() => setPickedCurrency(c.currency)}
                    className={cx(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors",
                      isSelected
                        ? "bg-ink-900 text-white"
                        : "bg-paper text-ink-700 ring-1 ring-inset ring-line hover:bg-ink-100",
                    )}
                  >
                    <span className="font-semibold">{c.currency}</span>
                    <span className={cx("num", isSelected ? "text-white/75" : "text-ink-400")}>
                      {c.invoice_count} · Tax {groupDigits(c.tax)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Card>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">Taxable Subtotal</p>
              <p className="num mt-2 font-display text-xl font-bold tracking-tight text-ink-900 sm:text-2xl">
                <span className="mr-1 text-xs font-medium text-ink-400">{activeCur}</span>
                {groupDigits(data.subtotal)}
              </p>
              <p className="mt-1 text-xs text-ink-500">{data.invoice_count} invoice{data.invoice_count === 1 ? "" : "s"}</p>
            </Card>

            <Card className="border-ember-200 bg-ember-50/40">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ember-700">Total Tax / VAT</p>
              <p className="num mt-2 font-display text-xl font-bold tracking-tight text-ember-700 sm:text-2xl">
                <span className="mr-1 text-xs font-medium text-ember-500">{activeCur}</span>
                {groupDigits(data.tax)}
              </p>
              <p className="mt-1 text-xs text-ember-700/80">{data.taxed_invoice_count} taxed invoice{data.taxed_invoice_count === 1 ? "" : "s"}</p>
            </Card>

            <Card>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">Gross Total</p>
              <p className="num mt-2 font-display text-xl font-bold tracking-tight text-ink-900 sm:text-2xl">
                <span className="mr-1 text-xs font-medium text-ink-400">{activeCur}</span>
                {groupDigits(data.total)}
              </p>
              <p className="mt-1 text-xs text-ink-500">Subtotal + Tax / VAT</p>
            </Card>

            <Card>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">Effective Tax Rate</p>
              <p className="num mt-2 font-display text-xl font-bold tracking-tight text-ink-900 sm:text-2xl">
                {data.effective_tax_rate_pct}%
              </p>
              <p className="mt-1 text-xs text-ink-500">Weighted across {activeCur}</p>
            </Card>
          </div>

          {/* Breakdown Tabs Card */}
          <Card
            flush
            title={`Tax Breakdown (${activeCur})`}
            description="Switch between supplier totals, monthly filing periods, and the underlying invoice ledger."
          >
            <div className="border-b border-line px-4 pt-2 sm:px-5">
              <Tabs<"suppliers" | "months" | "invoices">
                label="Tax breakdown view"
                value={tab}
                onChange={setTab}
                tabs={[
                  { id: "suppliers", label: `By Supplier (${data.by_supplier.length})` },
                  { id: "months", label: `By Month (${data.by_month.length})` },
                  { id: "invoices", label: `Invoices (${data.invoices.length})` },
                ]}
              />
            </div>

            {data.invoice_count === 0 ? (
              <EmptyState
                icon="fileSpreadsheet"
                title={`No ${activeCur} invoices in this period`}
                action={
                  <Link href="/dashboard" className={buttonClass("secondary", "sm")}>
                    Back to Dashboard
                  </Link>
                }
              >
                Pick another currency above or widen the date range to populate the VAT &amp; tax report.
              </EmptyState>
            ) : tab === "suppliers" ? (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-line bg-paper/60 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-400">
                        <th className="px-5 py-3">Supplier</th>
                        <th className="px-4 py-3 text-right">Invoices</th>
                        <th className="px-4 py-3 text-right">Subtotal</th>
                        <th className="px-4 py-3 text-right text-ember-700">Tax / VAT</th>
                        <th className="px-4 py-3 text-right">Gross Total</th>
                        <th className="px-5 py-3 text-right">Eff. Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {data.by_supplier.map((r) => (
                        <tr key={r.supplier_name} className="hover:bg-paper/40">
                          <td className="px-5 py-3 font-semibold text-ink-900">{r.supplier_name}</td>
                          <td className="num px-4 py-3 text-right text-ink-600">{r.invoice_count}</td>
                          <td className="num px-4 py-3 text-right text-ink-700"><Money amount={r.subtotal} currency={activeCur} /></td>
                          <td className="num px-4 py-3 text-right font-semibold text-ember-700"><Money amount={r.tax} currency={activeCur} /></td>
                          <td className="num px-4 py-3 text-right font-semibold text-ink-900"><Money amount={r.total} currency={activeCur} /></td>
                          <td className="num px-5 py-3 text-right font-mono text-xs text-ink-600">{r.effective_tax_rate_pct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="divide-y divide-line md:hidden">
                  {data.by_supplier.map((r) => (
                    <li key={r.supplier_name} className="px-4 py-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-ink-900">{r.supplier_name}</p>
                        <span className="num rounded bg-paper px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink-600 ring-1 ring-inset ring-line">
                          {r.effective_tax_rate_pct}%
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-ink-400">{r.invoice_count} invoice{r.invoice_count === 1 ? "" : "s"}</p>
                      <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <p className="text-[10px] uppercase text-ink-400">Subtotal</p>
                          <p className="num font-medium text-ink-800">{groupDigits(r.subtotal)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-ember-600">Tax / VAT</p>
                          <p className="num font-semibold text-ember-700">{groupDigits(r.tax)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] uppercase text-ink-400">Gross</p>
                          <p className="num font-semibold text-ink-900">{groupDigits(r.total)}</p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            ) : tab === "months" ? (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-line bg-paper/60 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-400">
                        <th className="px-5 py-3">Month</th>
                        <th className="px-4 py-3 text-right">Invoices</th>
                        <th className="px-4 py-3 text-right">Subtotal</th>
                        <th className="px-4 py-3 text-right text-ember-700">Tax / VAT</th>
                        <th className="px-4 py-3 text-right">Gross Total</th>
                        <th className="px-5 py-3 text-right">Eff. Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {data.by_month.map((r) => (
                        <tr key={r.month} className="hover:bg-paper/40">
                          <td className="px-5 py-3 font-mono font-semibold text-ink-900">{r.month}</td>
                          <td className="num px-4 py-3 text-right text-ink-600">{r.invoice_count}</td>
                          <td className="num px-4 py-3 text-right text-ink-700"><Money amount={r.subtotal} currency={activeCur} /></td>
                          <td className="num px-4 py-3 text-right font-semibold text-ember-700"><Money amount={r.tax} currency={activeCur} /></td>
                          <td className="num px-4 py-3 text-right font-semibold text-ink-900"><Money amount={r.total} currency={activeCur} /></td>
                          <td className="num px-5 py-3 text-right font-mono text-xs text-ink-600">{r.effective_tax_rate_pct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="divide-y divide-line md:hidden">
                  {data.by_month.map((r) => (
                    <li key={r.month} className="px-4 py-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-mono font-semibold text-ink-900">{r.month}</p>
                        <span className="text-xs text-ink-500">{r.invoice_count} inv · {r.effective_tax_rate_pct}%</span>
                      </div>
                      <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <p className="text-[10px] uppercase text-ink-400">Subtotal</p>
                          <p className="num font-medium text-ink-800">{groupDigits(r.subtotal)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-ember-600">Tax / VAT</p>
                          <p className="num font-semibold text-ember-700">{groupDigits(r.tax)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] uppercase text-ink-400">Gross</p>
                          <p className="num font-semibold text-ink-900">{groupDigits(r.total)}</p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-line bg-paper/60 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-400">
                        <th className="px-5 py-3">Date</th>
                        <th className="px-4 py-3">Invoice #</th>
                        <th className="px-4 py-3">Supplier</th>
                        <th className="px-4 py-3 text-right">Subtotal</th>
                        <th className="px-4 py-3 text-right text-ember-700">Tax / VAT</th>
                        <th className="px-4 py-3 text-right">Gross Total</th>
                        <th className="px-5 py-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {data.invoices.map((r) => (
                        <tr key={r.id} className="hover:bg-paper/40">
                          <td className="px-5 py-3 font-mono text-xs text-ink-600">{r.invoice_date ? formatDate(r.invoice_date) : "—"}</td>
                          <td className="px-4 py-3">
                            <Link href={`/documents/${r.document_id}`} className="font-mono text-xs font-semibold text-ember-700 hover:underline">
                              {r.invoice_number || r.filename}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-ink-800">{r.supplier_name}</td>
                          <td className="num px-4 py-3 text-right text-ink-700"><Money amount={r.subtotal} currency={activeCur} /></td>
                          <td className="num px-4 py-3 text-right font-semibold text-ember-700"><Money amount={r.tax} currency={activeCur} /></td>
                          <td className="num px-4 py-3 text-right font-semibold text-ink-900"><Money amount={r.total} currency={activeCur} /></td>
                          <td className="px-5 py-3 text-right"><Badge value={r.payment_status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="divide-y divide-line md:hidden">
                  {data.invoices.map((r) => (
                    <li key={r.id} className="px-4 py-3.5">
                      <Link href={`/documents/${r.document_id}`} className="block">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-ink-900">{r.supplier_name}</p>
                            <p className="font-mono text-xs text-ember-700">{r.invoice_number || r.filename}</p>
                          </div>
                          <Badge value={r.payment_status} />
                        </div>
                        <div className="mt-2 flex items-center justify-between text-xs">
                          <span className="text-ink-400">{r.invoice_date ? formatDate(r.invoice_date) : "Undated"}</span>
                          <span className="num text-ink-700">
                            Tax <strong className="text-ember-700">{groupDigits(r.tax)}</strong> · Total <strong className="text-ink-900">{groupDigits(r.total)}</strong>
                          </span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
