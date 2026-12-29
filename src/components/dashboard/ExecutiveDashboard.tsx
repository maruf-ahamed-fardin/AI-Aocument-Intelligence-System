"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import { api, errorMessage, type AnalyticsOut, type AnomaliesOut } from "@/lib/api";
import { getCurrencyMeta, getDashboardDefaultCurrency, subscribeDefaultCurrency } from "@/lib/currencies";
import { cx, formatDate, formatMs, groupDigits } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import { Icon, type IconName } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import {
  Badge,
  buttonClass,
  Card,
  EmptyState,
  ErrorBox,
  FilterTabs,
  Money,
  PageHeader,
  RelativeTime,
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

/** Smooth cubic bezier SVG curve through points. */
function smoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx1 = p0.x + (p1.x - p0.x) * 0.42;
    const cx2 = p1.x - (p1.x - p0.x) * 0.42;
    d += ` C ${cx1.toFixed(1)} ${p0.y.toFixed(1)}, ${cx2.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

// ------------------------------------------------------------------ arc gauge (theme-native)
function AccuracyArc({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 20;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  const stroke = clamped >= 85 ? "#10b981" : clamped >= 60 ? "#f59e0b" : "#ef4444";
  return (
    <div className="relative grid h-12 w-12 shrink-0 place-items-center">
      <svg className="h-12 w-12 -rotate-90" viewBox="0 0 48 48" aria-hidden>
        <circle cx="24" cy="24" r={r} fill="none" strokeWidth="4" className="stroke-ink-100" />
        <circle
          cx="24"
          cy="24"
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <span className="num absolute text-[11px] font-bold text-ink-900">{Math.round(clamped)}%</span>
    </div>
  );
}

// ------------------------------------------------------------------ spend chart (area / bar, crosshair)
function SpendChart({
  data,
  chartType,
  currency,
  totalCurrencies,
}: {
  data: AnalyticsOut["monthly_spend"];
  chartType: "bar" | "area";
  currency: string | null | undefined;
  totalCurrencies: number;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  if (data.length === 0) {
    return (
      <div className="flex h-[240px] flex-col items-center justify-center rounded-lg border border-dashed border-line bg-paper/40 px-4 text-center">
        <Icon name="barChart" size={22} className="text-ink-300" />
        <p className="mt-2.5 text-sm font-semibold text-ink-700">No monthly spend data yet</p>
        <p className="mt-0.5 text-xs text-ink-400">Upload or create invoices with dates to populate the chart.</p>
      </div>
    );
  }

  const values = data.map((d) => Number(d.total) || 0);
  const maxVal = Math.max(...values, 1);
  const w = 680;
  const h = 232;
  const padL = 20;
  const padR = 20;
  const padT = 26;
  const padB = 30;
  const cw = w - padL - padR;
  const ch = h - padT - padB;
  const slotW = cw / data.length;
  const barW = Math.min(44, Math.max(18, slotW * 0.56));

  const points = data.map((d, i) => {
    const x = padL + i * slotW + slotW / 2;
    const y = padT + ch - (values[i] / maxVal) * ch;
    return { x, y, d, v: values[i] };
  });

  const linePath = smoothPath(points);
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + ch).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + ch).toFixed(1)} Z`
      : "";

  const peakIdx = values.indexOf(Math.max(...values));
  const peakItem = data[peakIdx];
  const avgNum = values.reduce((a, b) => a + b, 0) / values.length;
  const activePt = hovered !== null ? points[hovered] : null;

  return (
    <div className="space-y-4">
      {/* Live crosshair readout */}
      <div className="flex min-h-6 items-center justify-between gap-2 text-xs">
        {activePt ? (
          <div className="inline-flex items-center gap-2 rounded-md border border-ember-200 bg-ember-50 px-2.5 py-1 text-ink-800">
            <span className="h-1.5 w-1.5 rounded-full bg-ember-500" />
            <span className="font-mono font-semibold">{activePt.d.month}</span>
            <span className="text-ink-300">·</span>
            <Money amount={activePt.d.total} currency={activePt.d.currency} className="font-bold text-ink-900" />
            <span className="text-ink-500">({activePt.d.invoice_count} inv)</span>
          </div>
        ) : (
          <span className="text-ink-400">Tap or hover months to inspect exact Decimal totals</span>
        )}
      </div>

      {/* Crisp monochrome + electric indigo SVG canvas */}
      <div className="scrollbar-thin w-full overflow-x-auto">
        <svg viewBox={`0 0 ${w} ${h}`} className={cx("h-auto w-full", data.length > 6 && "min-w-[420px]")} role="img" aria-label="Monthly spend trend">
          <defs>
            <linearGradient id="deskAreaTint" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4a38f5" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#4a38f5" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((pct) => {
            const y = padT + ch - pct * ch;
            return (
              <line
                key={pct}
                x1={padL}
                x2={w - padR}
                y1={y}
                y2={y}
                className="stroke-line"
                strokeWidth={1}
                strokeDasharray={pct === 0 ? undefined : "3 3"}
              />
            );
          })}

          {/* Vertical crosshair guide */}
          {activePt && (
            <line
              x1={activePt.x}
              x2={activePt.x}
              y1={padT - 8}
              y2={padT + ch}
              stroke="#4a38f5"
              strokeOpacity="0.35"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          )}

          {chartType === "area" ? (
            <>
              {points.length > 1 && <path d={areaPath} fill="url(#deskAreaTint)" />}
              {points.length > 1 && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#4a38f5"
                  strokeWidth={2.25}
                  strokeLinecap="round"
                  className="chart-line-anim"
                />
              )}
              {points.map((p, i) => {
                const isActive = hovered === i;
                return (
                  <g
                    key={p.d.month}
                    onMouseEnter={() => setHovered(i)}
                    onMouseLeave={() => setHovered(null)}
                    onClick={() => setHovered((h) => (h === i ? null : i))}
                    className="cursor-pointer"
                  >
                    <rect x={p.x - slotW / 2} y={0} width={slotW} height={h} fill="transparent" />
                    {isActive && <circle cx={p.x} cy={p.y} r={9} fill="#4a38f5" fillOpacity="0.14" />}
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isActive ? 5 : 3.5}
                      stroke="#4a38f5"
                      strokeWidth={2}
                      className={cx("transition-all", isActive ? "fill-ember-500" : "fill-white")}
                    />
                    {(data.length <= 8 || isActive) && (
                      <text x={p.x} y={p.y - 11} textAnchor="middle" className="fill-ink-700 font-mono text-[10px] font-semibold">
                        {groupDigits(p.d.total.split(".")[0])}
                      </text>
                    )}
                    <text
                      x={p.x}
                      y={h - 8}
                      textAnchor="middle"
                      className={cx("font-mono text-[10.5px]", isActive ? "fill-ink-900 font-semibold" : "fill-ink-400")}
                    >
                      {p.d.month.length === 7 ? p.d.month.slice(2) : p.d.month}
                    </text>
                  </g>
                );
              })}
            </>
          ) : (
            points.map((p, i) => {
              const bh = Math.max(4, (p.v / maxVal) * ch);
              const bx = p.x - barW / 2;
              const by = padT + ch - bh;
              const isActive = hovered === i;
              return (
                <g
                  key={p.d.month}
                  onMouseEnter={() => setHovered(i)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => setHovered((h) => (h === i ? null : i))}
                  className="cursor-pointer"
                >
                  <rect x={p.x - slotW / 2} y={0} width={slotW} height={h} fill="transparent" />
                  <rect
                    x={bx}
                    y={by}
                    width={barW}
                    height={bh}
                    rx={3}
                    style={{ animationDelay: `${i * 45}ms` }}
                    className={cx(
                      "chart-bar-anim transition-colors duration-150",
                      isActive ? "fill-ember-500" : "fill-ink-900 opacity-85 hover:fill-ember-500",
                    )}
                  />
                  {(data.length <= 8 || isActive) && (
                    <text x={p.x} y={by - 7} textAnchor="middle" className="fill-ink-700 font-mono text-[10px] font-semibold">
                      {groupDigits(p.d.total.split(".")[0])}
                    </text>
                  )}
                  <text
                    x={p.x}
                    y={h - 8}
                    textAnchor="middle"
                    className={cx("font-mono text-[10.5px]", isActive ? "fill-ink-900 font-semibold" : "fill-ink-400")}
                  >
                    {p.d.month.length === 7 ? p.d.month.slice(2) : p.d.month}
                  </text>
                </g>
              );
            })
          )}
        </svg>
      </div>

      {/* Integrated bottom telemetry strip */}
      <div className="grid grid-cols-2 gap-3 border-t border-line pt-3.5 text-xs sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-line">
        <div className="col-span-2 border-b border-line pb-2.5 sm:col-span-1 sm:border-b-0 sm:pb-0 sm:pr-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-400">Peak Month</p>
          <p className="num mt-1 truncate font-display text-sm font-bold text-ink-900">
            {peakItem ? `${peakItem.month}` : "—"}
          </p>
          {peakItem && <p className="num text-[11px] text-ink-500">{peakItem.currency} {groupDigits(peakItem.total)}</p>}
        </div>
        <div className="sm:px-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-400">Monthly Avg</p>
          <p className="num mt-1 font-display text-sm font-bold text-ink-900">
            {groupDigits(avgNum.toFixed(0))}
            <span className="ml-1 text-xs font-medium text-ink-400">{currency ?? ""}</span>
          </p>
          <p className="text-[11px] text-ink-500">across {data.length} mo</p>
        </div>
        <div className="sm:pl-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-400">Currencies</p>
          <p className="num mt-1 font-display text-sm font-bold text-ink-900">{totalCurrencies}</p>
          <p className="text-[11px] text-ink-500">strictly isolated</p>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ interactive breakdown ring
interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

function BreakdownRing({ slices, centerLabel }: { slices: DonutSlice[]; centerLabel: string }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const activeSlices = slices.filter((s) => s.value > 0);
  const total = activeSlices.reduce((acc, s) => acc + s.value, 0);
  if (total === 0) {
    return (
      <EmptyState icon="layers" compact title="No records yet">
        Processed documents appear here automatically.
      </EmptyState>
    );
  }
  const r = 58;
  const circ = 2 * Math.PI * r;
  const isSingle = activeSlices.length === 1;
  const segments = activeSlices.reduce<
    { slice: DonutSlice; arcLen: number; startOffset: number; endOffset: number }[]
  >((acc, slice) => {
    const rawDash = (slice.value / total) * circ;
    const prevEnd = acc.length > 0 ? acc[acc.length - 1].endOffset : 0;
    const capGap = isSingle ? 0 : Math.min(16, rawDash * 0.45);
    const arcLen = isSingle ? circ : Math.max(2, rawDash - capGap);
    const startOffset = isSingle ? 0 : prevEnd + capGap / 2;
    acc.push({ slice, arcLen, startOffset, endOffset: prevEnd + rawDash });
    return acc;
  }, []);

  const active = hovered !== null && segments[hovered] ? segments[hovered].slice : null;
  const centerPct = active ? Math.round((active.value / total) * 100) : 100;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-6">
      <div className="relative grid h-[168px] w-[168px] shrink-0 place-items-center">
        <svg
          viewBox="0 0 160 160"
          className="h-[168px] w-[168px] -rotate-90 overflow-visible"
          role="img"
          aria-label={centerLabel}
        >
          <circle cx="80" cy="80" r={r} fill="none" strokeWidth="12" className="stroke-ink-100/90" />
          <circle
            cx="80"
            cy="80"
            r={44}
            fill="none"
            strokeWidth="1"
            strokeDasharray="2 5"
            className="stroke-ink-200/80"
          />
          {segments.map(({ slice, arcLen, startOffset }, idx) => (
            <circle
              key={slice.label}
              cx="80"
              cy="80"
              r={r}
              fill="none"
              stroke={slice.color}
              strokeLinecap="round"
              strokeWidth={hovered === idx ? 15.5 : 12}
              strokeDasharray={`${arcLen} ${circ}`}
              strokeDashoffset={-startOffset}
              style={
                {
                  "--ring-start": `${arcLen}`,
                  "--ring-end": `${-startOffset}`,
                  animationDelay: `${idx * 65}ms`,
                  filter: hovered === idx ? `drop-shadow(0 3px 8px ${slice.color}40)` : undefined,
                } as CSSProperties
              }
              className={cx(
                "ring-arc-anim cursor-pointer transition-[stroke-width,opacity,filter] duration-200 ease-out",
                hovered !== null && hovered !== idx && "opacity-30",
              )}
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => setHovered((h) => (h === idx ? null : idx))}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="num font-display text-[1.75rem] font-bold leading-none text-ink-900 transition-all duration-150">
            {active ? active.value : total}
          </span>
          <span className="mt-1 max-w-[96px] truncate text-[11px] font-medium text-ink-400">
            {active ? active.label : centerLabel}
          </span>
          <span className="num mt-1 rounded-full bg-ink-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-ink-600 ring-1 ring-inset ring-line">
            {centerPct}%
          </span>
        </div>
      </div>

      <ul className="w-full min-w-0 flex-1 space-y-2 text-sm">
        {segments.map(({ slice }, idx) => {
          const pct = Math.round((slice.value / total) * 100);
          const isHovered = hovered === idx;
          return (
            <li
              key={slice.label}
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => setHovered((h) => (h === idx ? null : idx))}
              className={cx(
                "cursor-pointer rounded-md border px-2.5 py-2 transition-all duration-150",
                isHovered
                  ? "border-line-strong bg-ink-50"
                  : "border-transparent hover:bg-ink-50/70",
                hovered !== null && !isHovered && "opacity-55",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="truncate text-[13px] font-medium text-ink-700">{slice.label}</span>
                </span>
                <span className="num shrink-0 font-mono text-xs text-ink-500">
                  <span className="font-semibold text-ink-900">{slice.value}</span>
                  <span className="ml-1.5 text-ink-400">{pct}%</span>
                </span>
              </div>
              <div className="mt-1.5 h-[3px] w-full overflow-hidden rounded-full bg-ink-100">
                <div
                  className="h-full rounded-full transition-[width,opacity] duration-500 ease-out"
                  style={{ width: `${pct}%`, backgroundColor: slice.color }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Theme-strict colors (#1c1c1c ink, #4a38f5 indigo, #1961ed tide, semantic emerald/amber/red)
const ROLE_COLORS: Record<string, { label: string; color: string }> = {
  invoice: { label: "Invoices", color: "#4a38f5" },
  purchase_order: { label: "Purchase Orders", color: "#1961ed" },
  receipt: { label: "Delivery Receipts", color: "#10b981" },
};

const FILE_COLORS: Record<string, string> = {
  pdf: "#1c1c1c",
  image: "#4a38f5",
  xlsx: "#10b981",
  xls: "#1961ed",
  csv: "#f59e0b",
};

const METHOD_COLORS: Record<string, { label: string; color: string }> = {
  llm: { label: "AI (Gemini)", color: "#4a38f5" },
  spreadsheet: { label: "Spreadsheet", color: "#10b981" },
  heuristic: { label: "Heuristic", color: "#f59e0b" },
};

const ACTIVITY_META: Record<string, { icon: IconName; cls: string }> = {
  upload: { icon: "upload", cls: "text-tide-600 bg-tide-50 border-tide-100" },
  approval: { icon: "check", cls: "text-emerald-700 bg-emerald-50 border-emerald-200" },
  correction: { icon: "pencil", cls: "text-amber-700 bg-amber-50 border-amber-200" },
  two_way: { icon: "compare", cls: "text-ember-600 bg-ember-50 border-ember-200" },
  three_way: { icon: "shield", cls: "text-ink-800 bg-ink-50 border-line" },
};

// ------------------------------------------------------------------ main dashboard
export function ExecutiveDashboard() {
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
  const currency = pickedCurrency ?? defaultCurrency;
  const setCurrency = (code: string) => setPickedCurrency(code);
  const [chartType, setChartType] = useState<"area" | "bar">("bar");
  const [donutTab, setDonutTab] = useState<"status" | "types" | "roles" | "methods">("status");
  const [leaderTab, setLeaderTab] = useState<"suppliers" | "customers">("suppliers");
  const [invFilter, setInvFilter] = useState<"all" | "needs_review" | "ok" | "approved">("all");
  const [exporting, setExporting] = useState<"csv" | "xlsx" | null>(null);

  const key = JSON.stringify({ dateFrom, dateTo, currency });
  const res = useApi<AnalyticsOut>(`analytics:${key}`, () =>
    api.analytics({
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      currency: currency || undefined,
    }),
  );
  const anomaliesRes = useApi<AnomaliesOut>(
    `anomalies:${key}`,
    () =>
      api.anomalies({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        currency: currency || undefined,
      }),
    30000,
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
  const activeCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of data?.totals_by_currency ?? []) {
      map[t.currency.toUpperCase()] = t.invoice_count;
    }
    return map;
  }, [data]);

  const activeCur = currency || data?.active_currency || defaultCurrency;
  const activeCurMeta = getCurrencyMeta(activeCur);
  const activeTotal = data?.totals_by_currency.find((t) => t.currency === activeCur);
  const otherTotals = (data?.totals_by_currency ?? []).filter((t) => t.currency !== activeCur);
  const vs = data?.verification_stats;
  const ds = data?.directory_stats;

  const donutSlices: { slices: DonutSlice[]; center: string } = useMemo(() => {
    if (!data) return { slices: [], center: "" };
    if (donutTab === "status") {
      return {
        center: "Invoices",
        slices: [
          { label: "Checks passed", value: data.ok_count, color: "#10b981" },
          { label: "Approved", value: data.approved_count, color: "#4a38f5" },
          { label: "Needs review", value: data.needs_review_count, color: "#f59e0b" },
        ],
      };
    }
    if (donutTab === "types") {
      return {
        center: "Files",
        slices: (data.documents_by_type ?? []).map((t) => ({
          label: t.file_type === "image" ? "Images" : t.file_type.toUpperCase(),
          value: t.count,
          color: FILE_COLORS[t.file_type] ?? "#6b7280",
        })),
      };
    }
    if (donutTab === "roles") {
      return {
        center: "Docs",
        slices: Object.entries(data.documents_by_role ?? {}).map(([role, count]) => ({
          label: ROLE_COLORS[role]?.label ?? role,
          value: count,
          color: ROLE_COLORS[role]?.color ?? "#6b7280",
        })),
      };
    }
    return {
      center: "Invoices",
      slices: Object.entries(data.extraction_methods ?? {}).map(([m, count]) => ({
        label: METHOD_COLORS[m]?.label ?? m,
        value: count,
        color: METHOD_COLORS[m]?.color ?? "#6b7280",
      })),
    };
  }, [data, donutTab]);

  const filteredRecent = useMemo(() => {
    const list = data?.recent_invoices ?? [];
    return invFilter === "all" ? list : list.filter((i) => i.status === invFilter);
  }, [data, invFilter]);

  const busyDocs = (data?.documents_by_status?.queued ?? 0) + (data?.documents_by_status?.processing ?? 0);
  const failedDocs = data?.documents_by_status?.failed ?? 0;
  const maxSupplier = data?.top_suppliers.length ? Math.max(...data.top_suppliers.map((s) => Number(s.total) || 0), 1) : 1;
  const maxCustomer = data?.top_customers?.length ? Math.max(...data.top_customers.map((c) => Number(c.total) || 0), 1) : 1;
  const latencyPct = data?.avg_processing_ms ? Math.min(100, Math.round((data.avg_processing_ms / 8000) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Clean Minimal Header */}
      <PageHeader
        eyebrow="Overview"
        title="Dashboard"
        description="Financial spend, AI extraction accuracy, and AP verification across your workspace."
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              disabled={exporting !== null}
              onClick={() => void handleExport("csv")}
            >
              <Icon name="download" size={14} /> {exporting === "csv" ? "Exporting…" : "CSV"}
            </button>
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              disabled={exporting !== null}
              onClick={() => void handleExport("xlsx")}
            >
              <Icon name="fileSpreadsheet" size={14} /> {exporting === "xlsx" ? "Exporting…" : "Excel"}
            </button>
            <Link href="/reports" className={buttonClass("secondary", "sm")}>
              <Icon name="fileSpreadsheet" size={14} /> Tax Report
            </Link>
            <Link href="/#upload" className={buttonClass("primary", "sm")}>
              <Icon name="plus" size={14} /> Upload
            </Link>
            <Link href="/create" className={buttonClass("accent", "sm")}>
              <Icon name="filePlus" size={14} /> Create
            </Link>
          </div>
        }
      />

      {/* Sleek Borderless Filter Strip */}
      <div className="relative z-20 flex flex-col gap-2.5 border-b border-line pb-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
        <div className="flex w-full items-center justify-between gap-2 sm:order-1 sm:w-auto">
          <CurrencyPicker
            size="sm"
            allowAll
            ariaLabel="Filter currency"
            value={currency}
            onChange={setCurrency}
            activeCounts={activeCounts}
          />
          <div className="flex items-center gap-2 sm:hidden">
            {(dateFrom || dateTo || currency !== defaultCurrency) && (
              <button
                type="button"
                className="text-xs font-medium text-ink-500 transition hover:text-ink-900"
                onClick={() => {
                  setDateFrom("");
                  setDateTo("");
                  setDatePreset("all");
                  setPickedCurrency(null);
                }}
              >
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={res.reload}
              aria-label="Refresh dashboard"
              title="Refresh dashboard"
              className="grid h-9 w-9 place-items-center rounded-lg border border-line-strong bg-white text-ink-600 transition hover:bg-ink-50 hover:text-ink-900"
            >
              <Icon name="refresh" size={14} />
            </button>
          </div>
        </div>

        <div className="flex w-full flex-col gap-2.5 sm:order-2 sm:w-auto sm:flex-1 sm:flex-row sm:flex-wrap sm:items-center">
          <Segmented<"all" | "30d" | "90d" | "ytd" | "custom">
            size="sm"
            fullWidth
            label="Date range preset"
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
            <div className="grid w-full grid-cols-2 items-center gap-2 rounded-lg border border-line-strong bg-white px-2.5 py-1.5 text-xs transition focus-within:border-ember-500 focus-within:ring-2 focus-within:ring-ember-500/15 sm:inline-flex sm:h-8 sm:w-auto sm:gap-1.5 sm:py-0">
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

        <div className="hidden items-center gap-2 sm:order-3 sm:flex">
          {(dateFrom || dateTo || currency !== defaultCurrency) && (
            <button
              type="button"
              className="text-xs font-medium text-ink-500 transition hover:text-ink-900"
              onClick={() => {
                setDateFrom("");
                setDateTo("");
                setDatePreset("all");
                setPickedCurrency(null);
              }}
            >
              Reset filters
            </button>
          )}
          <button
            type="button"
            onClick={res.reload}
            aria-label="Refresh dashboard"
            title="Refresh dashboard"
            className="grid h-8 w-8 place-items-center rounded-lg border border-line-strong bg-white text-ink-600 transition hover:bg-ink-50 hover:text-ink-900"
          >
            <Icon name="refresh" size={14} />
          </button>
        </div>
      </div>

      {res.error && <ErrorBox message={res.error} onRetry={res.reload} />}
      {res.loading && !data && <Card><SkeletonRows rows={5} /></Card>}

      {data && (
        <>
          {(data.payment_stats?.overdue_count ?? 0) > 0 && (
            <div className="dash-enter flex flex-col gap-2.5 rounded-[var(--radius-card)] border border-red-200 bg-red-50/70 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="flex items-center gap-2.5 text-red-900">
                <Icon name="alert" size={17} className="shrink-0 text-red-600" />
                <span>
                  <strong className="num font-bold">{data.payment_stats!.overdue_count} overdue</strong>{" "}
                  invoice{data.payment_stats!.overdue_count === 1 ? "" : "s"}
                  {data.payment_stats!.overdue_total && data.payment_stats!.overdue_total !== "0.00" && (
                    <> · <strong className="num">{activeCur} {groupDigits(data.payment_stats!.overdue_total)}</strong> past due</>
                  )}
                </span>
              </div>
              <Link href="/#upload" className="text-xs font-semibold text-red-800 underline underline-offset-2 hover:no-underline">
                Review invoices
              </Link>
            </div>
          )}

          {(anomaliesRes.data?.total_count ?? 0) > 0 && (
            <section
              id="fraud-guard"
              aria-label="Fraud Guard Alerts"
              className="dash-enter overflow-hidden rounded-[var(--radius-card)] border border-amber-200 bg-white"
            >
              <div className="flex flex-col gap-2 border-b border-amber-200/80 bg-amber-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex items-center gap-2.5 text-sm text-amber-950">
                  <Icon name="shield" size={17} className="shrink-0 text-amber-700" />
                  <span>
                    <strong className="font-bold">Fraud Guard</strong> ·{" "}
                    <span className="num font-semibold">{anomaliesRes.data!.total_count}</span> alert
                    {anomaliesRes.data!.total_count === 1 ? "" : "s"} detected
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                  {anomaliesRes.data!.near_duplicate_count > 0 && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-900 ring-1 ring-inset ring-amber-300">
                      {anomaliesRes.data!.near_duplicate_count} duplicate / near-dup
                    </span>
                  )}
                  {anomaliesRes.data!.price_spike_count > 0 && (
                    <span className="rounded bg-red-50 px-2 py-0.5 text-red-800 ring-1 ring-inset ring-red-200">
                      {anomaliesRes.data!.price_spike_count} price spike{anomaliesRes.data!.price_spike_count === 1 ? "" : "s"}
                    </span>
                  )}
                </div>
              </div>
              <ul className="divide-y divide-line">
                {anomaliesRes.data!.items.slice(0, 4).map((item) => (
                  <li key={item.id} className="transition-colors hover:bg-paper/60">
                    <Link
                      href={`/documents/${item.document_id}`}
                      className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cx(
                              "rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1 ring-inset",
                              item.severity === "error"
                                ? "bg-red-50 text-red-800 ring-red-200"
                                : "bg-amber-50 text-amber-900 ring-amber-200",
                            )}
                          >
                            {item.kind === "price_spike"
                              ? `+${item.delta_pct ?? 0}% Spike`
                              : item.kind === "duplicate"
                                ? "Duplicate"
                                : "Near-Duplicate"}
                          </span>
                          <span className="truncate text-xs font-semibold text-ink-900">
                            {item.supplier_name || item.filename}
                          </span>
                          {item.invoice_number && (
                            <span className="font-mono text-[11px] text-ink-400">#{item.invoice_number}</span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-ink-600">{item.message}</p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-ember-600">
                        Inspect <Icon name="chevronRight" size={14} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Section 1 — Unified Architectural Spend Cockpit */}
          <section
            className="dash-enter overflow-hidden rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)] lg:grid lg:grid-cols-[minmax(0,1.65fr)_minmax(290px,1fr)]"
            style={{ animationDelay: "50ms" }}
          >
            {/* Left Pane: Total Spend + Animated Chart */}
            <div className="p-4 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div>
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-ember-500" />
                    Tracked Spend {activeCur ? `· ${activeCur}` : ""}
                  </p>
                  <p className="num mt-1.5 font-display text-[1.85rem] font-bold leading-tight tracking-tight text-ink-900 sm:text-4xl">
                    {activeTotal ? (
                      <>
                        <span className="mr-1 text-2xl font-semibold text-ink-400 sm:text-3xl">{activeCurMeta.symbol}</span>
                        {groupDigits(activeTotal.total)}
                        <span className="ml-2 text-lg font-medium text-ink-400">{activeTotal.currency}</span>
                      </>
                    ) : (
                      <>
                        <span className="mr-1 text-2xl font-semibold text-ink-300 sm:text-3xl">{activeCurMeta.symbol}</span>
                        0.00
                        <span className="ml-2 text-lg font-medium text-ink-400">{activeCur}</span>
                      </>
                    )}
                  </p>
                  {activeTotal ? (
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
                      <span>Subtotal <strong className="num font-semibold text-ink-800">{groupDigits(activeTotal.subtotal)}</strong></span>
                      <span aria-hidden className="text-ink-200">|</span>
                      <span>Tax <strong className="num font-semibold text-ink-800">{groupDigits(activeTotal.tax)}</strong></span>
                      {data.payment_stats && (
                        <>
                          <span aria-hidden className="text-ink-200">|</span>
                          <span className="text-emerald-700">Paid <strong className="num font-semibold">{groupDigits(data.payment_stats.collected_total)}</strong></span>
                          <span aria-hidden className="text-ink-200">|</span>
                          <span className="text-amber-700">Due <strong className="num font-semibold">{groupDigits(data.payment_stats.outstanding_total)}</strong></span>
                        </>
                      )}
                      {otherTotals.map((t) => (
                        <button
                          key={t.currency}
                          type="button"
                          onClick={() => setCurrency(t.currency)}
                          className="num rounded bg-ink-50 px-1.5 py-0.5 font-medium text-ink-700 ring-1 ring-inset ring-line transition hover:border-ember-300 hover:bg-ember-50 hover:text-ember-800"
                        >
                          Switch: {t.currency} {groupDigits(t.total)}
                        </button>
                      ))}
                    </p>
                  ) : otherTotals.length > 0 ? (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-ink-500">
                      <span>No {activeCur} invoices yet. Switch to:</span>
                      {otherTotals.map((t) => (
                        <button
                          key={t.currency}
                          type="button"
                          onClick={() => setCurrency(t.currency)}
                          className="num rounded-md border border-line bg-ink-50 px-2 py-0.5 font-semibold text-ink-800 transition hover:border-ember-300 hover:bg-ember-50 hover:text-ember-800"
                        >
                          {t.currency} {groupDigits(t.total)}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                <Segmented<"bar" | "area">
                  size="sm"
                  label="Chart mode"
                  value={chartType}
                  onChange={setChartType}
                  options={[
                    { id: "bar", label: "Bar" },
                    { id: "area", label: "Area" },
                  ]}
                />
              </div>

              <div className="mt-5">
                <SpendChart
                  data={data.monthly_spend}
                  chartType={chartType}
                  currency={activeCur}
                  totalCurrencies={data.available_currencies.length}
                />
              </div>
            </div>

            {/* Right Pane: Vertical KPI Telemetry Rail */}
            <div className="grid grid-cols-1 divide-y divide-line border-t border-line bg-paper/35 sm:grid-cols-2 sm:gap-px sm:divide-y-0 sm:bg-line lg:grid-cols-1 lg:gap-0 lg:divide-y lg:border-l lg:border-t-0 lg:bg-paper/35">
              {/* Row 1: Pipeline */}
              <div className="flex items-center justify-between gap-4 bg-white/90 p-4 transition-colors hover:bg-paper/70 sm:bg-paper/35 sm:p-5">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-400">
                    <Icon name="inbox" size={14} className="text-ink-500" />
                    Documents
                  </p>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="num font-display text-2xl font-bold text-ink-900">{data.document_count}</span>
                    <span className="text-xs text-ink-500">{data.invoice_count} invoices</span>
                  </div>
                  <div className="mt-2.5 flex h-1.5 overflow-hidden rounded-full bg-ink-100">
                    {(data.documents_by_type ?? []).map((ft) => (
                      <div
                        key={ft.file_type}
                        style={{ width: `${Math.max(ft.share_pct, 8)}%`, backgroundColor: FILE_COLORS[ft.file_type] ?? "#6b7280" }}
                        title={`${ft.file_type.toUpperCase()}: ${ft.count}`}
                      />
                    ))}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-2.5 text-[11px] text-ink-500">
                    {busyDocs > 0 && <span className="font-semibold text-ember-600">{busyDocs} active</span>}
                    {failedDocs > 0 && <span className="font-semibold text-red-700">{failedDocs} failed</span>}
                    {(data.documents_by_type ?? []).slice(0, 3).map((ft) => (
                      <span key={ft.file_type}>{ft.file_type.toUpperCase()} {ft.count}</span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Row 2: Auto-Pass Arc */}
              <div className="flex items-center justify-between gap-4 bg-white/90 p-4 transition-colors hover:bg-paper/70 sm:bg-paper/35 sm:p-5">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-400">
                    <Icon name="checkCircle" size={14} className="text-emerald-600" />
                    Auto-Pass Rate
                  </p>
                  <p className="num mt-1.5 font-display text-2xl font-bold text-ink-900">{data.auto_pass_rate}%</p>
                  <p className="mt-1 text-xs text-ink-500">
                    <span className="font-medium text-emerald-700">{data.ok_count + data.approved_count} passed</span>
                    {" · "}
                    <span className={data.needs_review_count > 0 ? "font-semibold text-amber-700" : "text-ink-400"}>
                      {data.needs_review_count} review
                    </span>
                  </p>
                </div>
                <AccuracyArc pct={data.auto_pass_rate} />
              </div>

              {/* Row 3: AP Match Guard */}
              <Link
                href="/cross-verify"
                className="group flex items-center justify-between gap-4 bg-white/90 p-4 transition-colors hover:bg-paper/70 sm:bg-paper/35 sm:p-5"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-400">
                    <Icon name="shield" size={14} className="text-ember-600" />
                    AP Match Guard
                  </p>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="num font-display text-2xl font-bold text-ink-900">
                      {(vs?.two_way_total ?? 0) + (vs?.three_way_total ?? 0)}
                    </span>
                    <span className="text-xs text-ink-500">runs (2W · 3W)</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-medium">
                    <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-800 ring-1 ring-inset ring-emerald-200">
                      {(vs?.two_way_matches ?? 0) + (vs?.three_way_approved ?? 0)} pass
                    </span>
                    <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800 ring-1 ring-inset ring-amber-200">
                      {vs?.three_way_variance ?? 0} var
                    </span>
                    <span className="rounded bg-red-50 px-1.5 py-0.5 text-red-800 ring-1 ring-inset ring-red-200">
                      {(vs?.two_way_mismatches ?? 0) + (vs?.three_way_blocked ?? 0)} flag
                    </span>
                  </div>
                </div>
                <Icon name="chevronRight" size={17} className="shrink-0 text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-ember-600" />
              </Link>

              {/* Row 4: Pipeline Latency */}
              <div className="bg-white/90 p-4 transition-colors hover:bg-paper/70 sm:bg-paper/35 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-400">
                    <Icon name="pulse" size={14} className="text-tide-600" />
                    Processing Speed
                  </p>
                  <span className="num font-mono text-xs font-semibold text-ink-700">
                    {data.avg_processing_ms !== null ? formatMs(data.avg_processing_ms) : "—"}
                  </span>
                </div>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-ink-100">
                  <div
                    className="h-full rounded-full bg-ember-500 transition-[width] duration-700 ease-out"
                    style={{ width: `${Math.max(latencyPct, data.avg_processing_ms ? 10 : 0)}%` }}
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-ink-500">
                  Avg time per document · {data.approved_count} human sign-offs
                </p>
              </div>
            </div>
          </section>

          {data.document_count === 0 ? (
            <Card className="dash-enter">
              <EmptyState
                icon="barChart"
                title="Upload your first invoice to unlock full telemetry"
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Link href="/#upload" className={buttonClass("primary", "sm")}>Upload invoices</Link>
                    <Link href="/create" className={buttonClass("secondary", "sm")}>Create invoice</Link>
                  </div>
                }
              >
                Spend curves, breakdown rings, supplier rankings, AP risk alerts, and the live timeline populate automatically.
              </EmptyState>
            </Card>
          ) : (
            <>
              {/* Section 2 — 12-Col Editorial Analytics Row */}
              <div className="dash-enter grid grid-cols-1 gap-6 xl:grid-cols-12" style={{ animationDelay: "100ms" }}>
                {/* Breakdown Ring (5 cols) */}
                <Card
                  className="xl:col-span-5"
                  title="Workspace Breakdown"
                  description="Interactive distribution across status, file types, roles & method."
                >
                  <div className="mb-4">
                    <Tabs<"status" | "types" | "roles" | "methods">
                      label="Breakdown dimension"
                      value={donutTab}
                      onChange={setDonutTab}
                      tabs={[
                        { id: "status", label: "Status" },
                        { id: "types", label: "Files" },
                        { id: "roles", label: "Roles" },
                        { id: "methods", label: "Method" },
                      ]}
                    />
                  </div>
                  <BreakdownRing key={donutTab} slices={donutSlices.slices} centerLabel={donutSlices.center} />
                </Card>

                {/* Vendor / Client Concentration (4 cols) */}
                <Card
                  className="xl:col-span-4"
                  title="Concentration"
                  description={activeCur ? `Ranked exact spend in ${activeCur}` : "Top counterparties"}
                >
                  <div className="mb-4">
                    <Tabs<"suppliers" | "customers">
                      label="Counterparty type"
                      value={leaderTab}
                      onChange={setLeaderTab}
                      tabs={[
                        { id: "suppliers", label: "Top Vendors" },
                        { id: "customers", label: "Top Clients" },
                      ]}
                    />
                  </div>
                  {(() => {
                    const items =
                      leaderTab === "suppliers"
                        ? data.top_suppliers.slice(0, 6).map((s) => ({
                            name: s.supplier_name,
                            total: s.total,
                            currency: s.currency,
                            share: s.share_pct,
                            pctWidth: Math.max(6, Math.round(((Number(s.total) || 0) / maxSupplier) * 100)),
                          }))
                        : (data.top_customers ?? []).slice(0, 6).map((c) => ({
                            name: c.customer_name,
                            total: c.total,
                            currency: c.currency,
                            share: c.share_pct,
                            pctWidth: Math.max(6, Math.round(((Number(c.total) || 0) / maxCustomer) * 100)),
                          }));
                    if (items.length === 0) {
                      return <EmptyState icon="building" compact title="No records yet" />;
                    }
                    return (
                      <ul className="space-y-3">
                        {items.map((it, idx) => (
                          <li key={it.name} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="flex min-w-0 items-center gap-2">
                                <span className="num font-mono text-[11px] font-semibold text-ink-400">
                                  {String(idx + 1).padStart(2, "0")}
                                </span>
                                <span className="truncate font-semibold text-ink-900">{it.name}</span>
                              </span>
                              <Money amount={it.total} currency={it.currency} className="shrink-0 font-semibold text-ink-900" />
                            </div>
                            <div className="flex items-center gap-2 pl-6">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                                <div
                                  className={cx(
                                    "h-full rounded-full transition-[width] duration-500 ease-out",
                                    idx === 0 ? "bg-ember-500" : "bg-ink-800",
                                  )}
                                  style={{ width: `${it.pctWidth}%` }}
                                />
                              </div>
                              <span className="num w-11 shrink-0 text-right font-mono text-[11px] text-ink-400">
                                {it.share}%
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    );
                  })()}
                </Card>

                {/* AP Risk & Activity Timeline (3 cols) */}
                <Card
                  className="xl:col-span-3"
                  title="Risk & Activity"
                  actions={
                    <Link href="/cross-verify" className="text-xs font-semibold text-ember-600 hover:underline">
                      Matcher
                    </Link>
                  }
                >
                  <div className="space-y-4">
                    {/* 3W compact strip */}
                    <div className="grid grid-cols-3 divide-x divide-line rounded-lg border border-line bg-paper/40 text-center">
                      <div className="py-2">
                        <p className="num font-display text-base font-bold text-emerald-700">{vs?.three_way_approved ?? 0}</p>
                        <p className="text-[10.5px] font-medium text-ink-500">3W OK</p>
                      </div>
                      <div className="py-2">
                        <p className="num font-display text-base font-bold text-amber-700">{vs?.three_way_variance ?? 0}</p>
                        <p className="text-[10.5px] font-medium text-ink-500">Var</p>
                      </div>
                      <div className="py-2">
                        <p className="num font-display text-base font-bold text-red-700">{vs?.three_way_blocked ?? 0}</p>
                        <p className="text-[10.5px] font-medium text-ink-500">Block</p>
                      </div>
                    </div>

                    {data.issues_by_code.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {data.issues_by_code.slice(0, 4).map((iss) => (
                          <span
                            key={`${iss.code}-${iss.severity}`}
                            className={cx(
                              "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10.5px] font-semibold ring-1 ring-inset",
                              iss.severity === "error"
                                ? "bg-red-50 text-red-800 ring-red-200"
                                : "bg-amber-50 text-amber-800 ring-amber-200",
                            )}
                          >
                            {iss.code} · {iss.count}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Fraud Guard compact status */}
                    <div className="flex items-center justify-between rounded-lg border border-line bg-paper/40 px-3 py-2 text-xs">
                      <span className="flex items-center gap-1.5 font-semibold text-ink-700">
                        <Icon name="shield" size={13} className={(anomaliesRes.data?.total_count ?? 0) > 0 ? "text-amber-600" : "text-emerald-600"} />
                        Fraud Guard
                      </span>
                      {(anomaliesRes.data?.total_count ?? 0) > 0 ? (
                        <a href="#fraud-guard" className="num font-semibold text-amber-700 hover:underline">
                          {anomaliesRes.data!.total_count} alert{anomaliesRes.data!.total_count === 1 ? "" : "s"}
                        </a>
                      ) : (
                        <span className="font-medium text-emerald-700">Clean</span>
                      )}
                    </div>

                    {/* Compact timeline */}
                    <div className="border-t border-line pt-3">
                      <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-400">Recent Events</p>
                      {(data.recent_activity ?? []).length === 0 ? (
                        <p className="text-xs text-ink-400">No events yet.</p>
                      ) : (
                        <ul className="scrollbar-thin max-h-[195px] space-y-2.5 overflow-y-auto pr-1">
                          {(data.recent_activity ?? []).slice(0, 6).map((act, i) => {
                            const meta = ACTIVITY_META[act.kind] ?? ACTIVITY_META.three_way;
                            return (
                              <li key={`${act.kind}-${act.created_at}-${i}`}>
                                <Link href={act.href} className="group flex items-start gap-2.5">
                                  <span className={cx("mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border", meta.cls)}>
                                    <Icon name={meta.icon} size={12} />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-medium text-ink-800 group-hover:text-ember-700">
                                      {act.title}
                                    </p>
                                    <p className="flex items-center gap-1.5 truncate text-[11px] text-ink-400">
                                      <RelativeTime iso={act.created_at} />
                                    </p>
                                  </div>
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </div>
                </Card>
              </div>

              {/* Section 3 — Recent Invoices Ledger */}
              <Card
                flush
                className="dash-enter"
                title="Recent Invoices Ledger"
                description="Latest extracted invoices across every format."
              >
                <div className="border-b border-line px-3">
                  <FilterTabs<"all" | "needs_review" | "ok" | "approved">
                    label="Filter recent invoices"
                    value={invFilter}
                    onChange={setInvFilter}
                    options={[
                      { id: "all", label: "All", count: data.recent_invoices?.length ?? 0 },
                      { id: "needs_review", label: "Needs review", count: (data.recent_invoices ?? []).filter((i) => i.status === "needs_review").length, dot: "bg-amber-500" },
                      { id: "ok", label: "Checks passed", count: (data.recent_invoices ?? []).filter((i) => i.status === "ok").length, dot: "bg-emerald-500" },
                      { id: "approved", label: "Approved", count: (data.recent_invoices ?? []).filter((i) => i.status === "approved").length, dot: "bg-ember-500" },
                    ]}
                  />
                </div>
                {filteredRecent.length === 0 ? (
                  <EmptyState icon="file" compact title="No invoices match this filter" />
                ) : (
                  <>
                    {/* Mobile tappable card list */}
                    <ul className="divide-y divide-line md:hidden">
                      {filteredRecent.map((inv) => (
                        <li key={inv.id} className="relative px-4 py-3.5 transition-colors active:bg-ink-50">
                          <div className="flex items-start justify-between gap-3">
                            <Link
                              href={`/documents/${inv.document_id}`}
                              className="min-w-0 truncate text-[14px] font-semibold text-ink-900 after:absolute after:inset-0 after:content-['']"
                            >
                              {inv.invoice_number ?? inv.filename}
                            </Link>
                            <Money amount={inv.total} currency={inv.currency} className="shrink-0 text-[14px] font-semibold text-ink-900" />
                          </div>
                          <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-ink-500">
                            <span className="truncate">{inv.supplier_name ?? "—"}</span>
                            <span aria-hidden className="text-ink-300">·</span>
                            <span className="shrink-0 font-mono">{formatDate(inv.invoice_date)}</span>
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            <Badge value={inv.doc_role} />
                            <Badge value={inv.payment_status ?? "unpaid"} />
                            <Badge value={inv.status} />
                            {inv.issue_count > 0 && (
                              <span className="num rounded bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
                                {inv.issue_count} issue{inv.issue_count === 1 ? "" : "s"}
                              </span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>

                    {/* Desktop table */}
                    <div className="scrollbar-thin hidden overflow-x-auto md:block">
                      <table className="w-full min-w-[760px] text-sm">
                        <thead className="bg-ink-50/50 text-left text-xs font-semibold uppercase tracking-wider text-ink-400">
                          <tr className="border-b border-line">
                            <th scope="col" className="py-2.5 pl-5 pr-3 font-semibold">Invoice #</th>
                            <th scope="col" className="px-3 py-2.5 font-semibold">Supplier</th>
                            <th scope="col" className="hidden px-3 py-2.5 font-semibold lg:table-cell">Customer</th>
                            <th scope="col" className="px-3 py-2.5 font-semibold">Role</th>
                            <th scope="col" className="px-3 py-2.5 font-semibold">Date</th>
                            <th scope="col" className="px-3 py-2.5 text-right font-semibold">Total</th>
                            <th scope="col" className="px-3 py-2.5 font-semibold">Payment</th>
                            <th scope="col" className="px-3 py-2.5 font-semibold">Review</th>
                            <th scope="col" className="py-2.5 pr-5 text-right font-semibold">Issues</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {filteredRecent.map((inv) => (
                            <tr key={inv.id} className="group transition-colors hover:bg-ink-50/70">
                              <td className="py-3 pl-5 pr-3">
                                <Link
                                  href={`/documents/${inv.document_id}`}
                                  className="font-semibold text-ink-900 group-hover:text-ember-700 hover:underline"
                                >
                                  {inv.invoice_number ?? inv.filename}
                                </Link>
                              </td>
                              <td className="max-w-44 truncate px-3 py-3 text-ink-700">{inv.supplier_name ?? "—"}</td>
                              <td className="hidden max-w-44 truncate px-3 py-3 text-ink-500 lg:table-cell">{inv.customer_name ?? "—"}</td>
                              <td className="px-3 py-3"><Badge value={inv.doc_role} /></td>
                              <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-ink-500">{formatDate(inv.invoice_date)}</td>
                              <td className="px-3 py-3 text-right">
                                <Money amount={inv.total} currency={inv.currency} className="font-semibold text-ink-900" />
                              </td>
                              <td className="px-3 py-3"><Badge value={inv.payment_status ?? "unpaid"} /></td>
                              <td className="px-3 py-3"><Badge value={inv.status} /></td>
                              <td className="num py-3 pr-5 text-right">
                                {inv.issue_count > 0 ? (
                                  <span className="rounded bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
                                    {inv.issue_count}
                                  </span>
                                ) : (
                                  <span className="text-ink-300">0</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </Card>
            </>
          )}

          {/* Section 4 — Clean Theme-Native Studio & Directory Strip */}
          <div className="dash-enter flex flex-col gap-3.5 rounded-[var(--radius-card)] border border-line bg-white p-4 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-1.5">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink-900">
                <Icon name="layout" size={16} className="text-ember-600" />
                Invoice Studio
              </span>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-ink-500 sm:flex sm:flex-wrap sm:items-center sm:gap-x-5">
                <span className="num">
                  <strong className="font-semibold text-ink-900">20</strong> templates + <strong className="font-semibold text-ink-900">{ds?.saved_templates ?? 0}</strong> saved
                </span>
                <span className="num inline-flex items-center gap-1.5">
                  <Icon name="building" size={13} className="shrink-0 text-ink-400" />
                  <strong className="font-semibold text-ink-900">{ds?.saved_suppliers ?? 0}</strong> suppliers
                </span>
                <span className="num inline-flex items-center gap-1.5">
                  <Icon name="building" size={13} className="shrink-0 text-ink-400" />
                  <strong className="font-semibold text-ink-900">{ds?.saved_customers ?? 0}</strong> clients
                </span>
                <span className="num inline-flex items-center gap-1.5">
                  <Icon name="package" size={13} className="shrink-0 text-ink-400" />
                  <strong className="font-semibold text-ink-900">{ds?.catalog_items ?? 0}</strong> catalog items
                </span>
              </div>
            </div>
            <Link href="/create" className={cx(buttonClass("secondary", "sm"), "w-full sm:w-auto")}>
              Open Studio <Icon name="arrowRight" size={14} />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
