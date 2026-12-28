"use client";

import Link from "next/link";
import { useState } from "react";
import { api, errorMessage, type AnalyticsOut } from "@/lib/api";
import { cx, formatMs, groupDigits } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import {
  Badge,
  buttonClass,
  Card,
  EmptyState,
  ErrorBox,
  inputClass,
  labelClass,
  Money,
  PageHeader,
  selectClass,
  SkeletonRows,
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

function MonthlyChart({ data }: { data: AnalyticsOut["monthly_spend"] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  if (data.length === 0) {
    return (
      <EmptyState icon="barChart" compact title="No monthly spend data yet">
        Upload or create invoices with dates to populate the trend chart.
      </EmptyState>
    );
  }
  const numericValues = data.map((d) => Number(d.total) || 0);
  const maxVal = Math.max(...numericValues, 1);
  const width = 680;
  const height = 240;
  const padL = 16;
  const padR = 16;
  const padT = 28;
  const padB = 34;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  const slotW = chartW / data.length;
  const barW = Math.min(48, Math.max(18, slotW * 0.62));

  return (
    <div className="space-y-3">
      <div className="flex min-h-6 items-center justify-between gap-2 text-xs text-ink-500">
        {hovered !== null && data[hovered] ? (
          <span className="inline-flex items-center gap-2 font-medium text-ink-800">
            <span className="h-2 w-2 rounded-full bg-ember-500" />
            <span>{data[hovered].month}:</span>
            <Money amount={data[hovered].total} currency={data[hovered].currency} className="font-semibold text-ink-900" />
            <span className="text-ink-400">
              ({data[hovered].invoice_count} invoice{data[hovered].invoice_count === 1 ? "" : "s"})
            </span>
          </span>
        ) : (
          <span>Hover a bar to inspect monthly exact total</span>
        )}
      </div>
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full min-w-[420px]" role="img" aria-label="Monthly spend bar chart">
          {[0, 0.25, 0.5, 0.75, 1].map((pct) => {
            const y = padT + chartH - pct * chartH;
            return (
              <line
                key={pct}
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                className="stroke-line"
                strokeWidth={1}
                strokeDasharray={pct === 0 ? undefined : "3 3"}
              />
            );
          })}
          {data.map((d, i) => {
            const v = numericValues[i];
            const h = Math.max(4, (v / maxVal) * chartH);
            const x = padL + i * slotW + (slotW - barW) / 2;
            const y = padT + chartH - h;
            const active = hovered === i;
            return (
              <g
                key={d.month}
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
                className="cursor-pointer"
              >
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx={4}
                  className={cx(
                    "transition-opacity duration-150",
                    active ? "fill-ember-600" : "fill-ember-500/85 hover:fill-ember-600",
                  )}
                />
                {(data.length <= 8 || active) && (
                  <text
                    x={x + barW / 2}
                    y={y - 7}
                    textAnchor="middle"
                    className="fill-ink-600 text-[10px] font-semibold"
                  >
                    {groupDigits(d.total.split(".")[0])}
                  </text>
                )}
                <text
                  x={x + barW / 2}
                  y={height - 12}
                  textAnchor="middle"
                  className="fill-ink-400 text-[10.5px] font-medium"
                >
                  {d.month.length === 7 ? d.month.slice(2) : d.month}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function AnalyticsDashboard() {
  const { notify } = useToast();
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [currency, setCurrency] = useState("");
  const [exporting, setExporting] = useState<"csv" | "xlsx" | null>(null);

  const key = JSON.stringify({ dateFrom, dateTo, currency });
  const res = useApi<AnalyticsOut>(`analytics:${key}`, () =>
    api.analytics({
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      currency: currency || undefined,
    }),
  );

  async function handleExport(format: "csv" | "xlsx") {
    setExporting(format);
    try {
      const { blob, filename } = await api.exportInvoices(format, {
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        currency: currency || undefined,
      });
      triggerDownload(blob, filename);
      notify(`Exported ${filename}`, "success");
    } catch (e) {
      notify(errorMessage(e), "error");
    } finally {
      setExporting(null);
    }
  }

  const data = res.data;
  const activeCur = data?.active_currency;
  const activeTotal = data?.totals_by_currency.find((t) => t.currency === activeCur);
  const statusTotal = (data?.ok_count ?? 0) + (data?.approved_count ?? 0) + (data?.needs_review_count ?? 0);
  const maxSupplierVal = data?.top_suppliers.length ? Math.max(...data.top_suppliers.map((s) => Number(s.total) || 0), 1) : 1;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Analytics"
        title="Spend & pipeline insights"
        description="Currency-safe financial rollups computed with exact Decimal arithmetic, plus 1-click CSV and styled Excel exports."
        actions={
          <>
            <button
              type="button"
              className={buttonClass("secondary")}
              disabled={exporting !== null}
              onClick={() => void handleExport("csv")}
            >
              <Icon name="download" size={16} />
              {exporting === "csv" ? "Exporting…" : "Export CSV"}
            </button>
            <button
              type="button"
              className={buttonClass("primary")}
              disabled={exporting !== null}
              onClick={() => void handleExport("xlsx")}
            >
              <Icon name="fileSpreadsheet" size={16} />
              {exporting === "xlsx" ? "Exporting…" : "Export Excel (.xlsx)"}
            </button>
          </>
        }
      />

      {/* Filter Bar */}
      <Card>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_180px_auto] lg:items-end">
          <div>
            <label htmlFor="an-from" className={labelClass}>Dated from</label>
            <input id="an-from" type="date" className={inputClass} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <label htmlFor="an-to" className={labelClass}>Dated to</label>
            <input id="an-to" type="date" className={inputClass} min={dateFrom || undefined} value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div>
            <label htmlFor="an-cur" className={labelClass}>Currency</label>
            <select id="an-cur" className={selectClass} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              <option value="">All ({data?.available_currencies.length ?? 0})</option>
              {(data?.available_currencies ?? []).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className={buttonClass("ghost")}
            disabled={!dateFrom && !dateTo && !currency}
            onClick={() => {
              setDateFrom("");
              setDateTo("");
              setCurrency("");
            }}
          >
            <Icon name="x" size={14} /> Reset
          </button>
        </div>
      </Card>

      {res.error && <ErrorBox message={res.error} onRetry={res.reload} />}
      {res.loading && !data && <Card><SkeletonRows rows={4} /></Card>}

      {data && data.invoice_count === 0 ? (
        <Card>
          <EmptyState
            icon="barChart"
            title="No invoice data for analytics yet"
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link href="/" className={buttonClass("primary", "sm")}>Upload invoices</Link>
                <Link href="/create" className={buttonClass("secondary", "sm")}>Create invoice</Link>
              </div>
            }
          >
            Upload or create invoices (or widen your date/currency filters) to see spend trends, top suppliers, and validation health.
          </EmptyState>
        </Card>
      ) : data && (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line shadow-[var(--shadow-card)] sm:grid-cols-2 xl:grid-cols-4">
            <div className="bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">
                Total spend {activeCur ? `(${activeCur})` : ""}
              </p>
              <p className="mt-2 font-display text-2xl font-bold text-ink-900">
                {activeTotal ? (
                  <Money amount={activeTotal.total} currency={activeTotal.currency} />
                ) : (
                  <span className="text-ink-300">—</span>
                )}
              </p>
              {data.totals_by_currency.length > 1 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {data.totals_by_currency.slice(1).map((t) => (
                    <span key={t.currency} className="num rounded bg-ink-50 px-1.5 py-0.5 text-[11px] font-medium text-ink-600">
                      {t.currency} {groupDigits(t.total)}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-ink-400">
                  {activeTotal ? `Tax: ${activeTotal.currency} ${groupDigits(activeTotal.tax)}` : "Exact Decimal total"}
                </p>
              )}
            </div>

            <div className="bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Invoices processed</p>
              <p className="num mt-2 font-display text-2xl font-bold text-ink-900">{data.invoice_count}</p>
              <p className="mt-1.5 text-xs text-ink-400">across {data.document_count} document{data.document_count === 1 ? "" : "s"}</p>
            </div>

            <div className="bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Auto-pass rate</p>
              <p className="num mt-2 font-display text-2xl font-bold text-emerald-700">{data.auto_pass_rate}%</p>
              <p className="mt-1.5 text-xs text-ink-400">
                {data.ok_count + data.approved_count} passed · {data.needs_review_count} review
              </p>
            </div>

            <div className="bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Avg. processing time</p>
              <p className="num mt-2 font-display text-2xl font-bold text-ink-900">
                {data.avg_processing_ms !== null ? formatMs(data.avg_processing_ms) : "—"}
              </p>
              <p className="mt-1.5 text-xs text-ink-400">per document</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <Card
              title="Monthly spend trend"
              description={activeCur ? `Showing ${activeCur} invoices only so totals stay mathematically accurate.` : undefined}
            >
              <MonthlyChart data={data.monthly_spend} />
            </Card>

            <Card
              title="Top suppliers"
              description={activeCur ? `Highest spend vendors in ${activeCur}` : undefined}
            >
              {data.top_suppliers.length === 0 ? (
                <EmptyState icon="building" compact title="No suppliers yet" />
              ) : (
                <ul className="space-y-3.5">
                  {data.top_suppliers.map((s) => {
                    const widthPct = Math.max(4, Math.round(((Number(s.total) || 0) / maxSupplierVal) * 100));
                    return (
                      <li key={s.supplier_name} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="truncate font-medium text-ink-900">{s.supplier_name}</span>
                          <Money amount={s.total} currency={s.currency} className="shrink-0 font-semibold text-ink-800" />
                        </div>
                        <div className="flex items-center gap-2.5">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100">
                            <div className="h-full rounded-full bg-ink-900 transition-[width] duration-300" style={{ width: `${widthPct}%` }} />
                          </div>
                          <span className="num w-20 shrink-0 text-right text-xs text-ink-400">
                            {s.share_pct}% · {s.invoice_count} inv
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card title="Invoice status breakdown" description="Share of checks passed, human-approved, and flagged for review.">
              {statusTotal === 0 ? (
                <EmptyState icon="checkCircle" compact title="No status data" />
              ) : (
                <div className="space-y-4">
                  <div className="flex h-3 overflow-hidden rounded-full bg-ink-100" role="img" aria-label="Invoice status breakdown">
                    {data.ok_count > 0 && (
                      <div className="bg-emerald-500" style={{ width: `${(data.ok_count / statusTotal) * 100}%` }} />
                    )}
                    {data.approved_count > 0 && (
                      <div className="bg-ink-900" style={{ width: `${(data.approved_count / statusTotal) * 100}%` }} />
                    )}
                    {data.needs_review_count > 0 && (
                      <div className="bg-amber-500" style={{ width: `${(data.needs_review_count / statusTotal) * 100}%` }} />
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-sm">
                    <div className="rounded-lg border border-line bg-paper/50 p-3">
                      <p className="flex items-center gap-1.5 text-xs text-ink-500">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" /> Passed
                      </p>
                      <p className="num mt-1 font-display text-xl font-bold text-ink-900">{data.ok_count}</p>
                    </div>
                    <div className="rounded-lg border border-line bg-paper/50 p-3">
                      <p className="flex items-center gap-1.5 text-xs text-ink-500">
                        <span className="h-2 w-2 rounded-full bg-ink-900" /> Approved
                      </p>
                      <p className="num mt-1 font-display text-xl font-bold text-ink-900">{data.approved_count}</p>
                    </div>
                    <div className="rounded-lg border border-line bg-paper/50 p-3">
                      <p className="flex items-center gap-1.5 text-xs text-ink-500">
                        <span className="h-2 w-2 rounded-full bg-amber-500" /> Needs review
                      </p>
                      <p className="num mt-1 font-display text-xl font-bold text-ink-900">{data.needs_review_count}</p>
                    </div>
                  </div>
                </div>
              )}
            </Card>

            <Card flush title="Validation health" description="Most frequent automated flags raised during invoice verification.">
              {data.issues_by_code.length === 0 ? (
                <EmptyState icon="shield" compact title="No validation issues found">
                  All processed invoices passed their arithmetic and rule checks cleanly.
                </EmptyState>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-ink-50/50 text-left text-xs font-semibold uppercase tracking-wider text-ink-400">
                      <tr className="border-b border-line">
                        <th scope="col" className="px-5 py-2.5 font-semibold">Issue code</th>
                        <th scope="col" className="px-3 py-2.5 font-semibold">Severity</th>
                        <th scope="col" className="px-5 py-2.5 text-right font-semibold">Count</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {data.issues_by_code.map((iss) => (
                        <tr key={`${iss.code}-${iss.severity}`}>
                          <td className="px-5 py-2.5 font-mono text-xs font-medium text-ink-800">{iss.code}</td>
                          <td className="px-3 py-2.5"><Badge value={iss.severity} /></td>
                          <td className="num px-5 py-2.5 text-right font-semibold text-ink-900">{iss.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
