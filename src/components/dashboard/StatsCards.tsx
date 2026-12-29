import type { StatsOut } from "@/lib/api";
import { cx, formatMs } from "@/lib/format";

function Metric({ label, value, foot, tone, live }: {
  label: string;
  value: string | number;
  foot?: string;
  tone?: "amber" | "red";
  live?: boolean;
}) {
  return (
    <div className="min-w-0 bg-white px-3.5 py-3 sm:px-5 sm:py-4">
      <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-500">
        {live && <span aria-hidden className="live-dot h-1.5 w-1.5 rounded-full bg-ember-500" />}
        {label}
      </dt>
      <dd
        className={cx(
          "num mt-1.5 font-display text-[1.4rem] font-bold leading-none sm:text-[1.65rem]",
          tone === "red" ? "text-red-700" : tone === "amber" ? "text-amber-600" : "text-ink-900",
        )}
      >
        {value}
      </dd>
      {foot && <dd className="mt-1.5 truncate text-xs text-ink-400" title={foot}>{foot}</dd>}
    </div>
  );
}

export function StatsCards({ stats }: { stats: StatsOut | undefined }) {
  const s = stats;
  const inFlight = (s?.by_status.queued ?? 0) + (s?.by_status.processing ?? 0);
  const failed = s?.by_status.failed ?? 0;
  const types = s
    ? Object.entries(s.by_type)
      .filter(([, n]) => n)
      .map(([k, v]) => `${v} ${k.toUpperCase()}`)
      .join(" · ")
    : undefined;
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line shadow-[var(--shadow-card)] sm:grid-cols-3 2xl:grid-cols-6">
      <Metric label="Documents" value={s?.documents ?? "—"} foot={types || "No uploads yet"} />
      <Metric label="Invoices found" value={s?.invoices ?? "—"} foot="across all documents" />
      <Metric
        label="Waiting for review"
        value={s?.invoices_needing_review ?? "—"}
        foot={s ? `${s.open_issues} open issue${s.open_issues === 1 ? "" : "s"}` : undefined}
        tone={s?.invoices_needing_review ? "amber" : undefined}
      />
      <Metric label="In progress" value={s ? inFlight : "—"} foot="queued or processing" live={inFlight > 0} />
      <Metric label="Failed" value={s ? failed : "—"} foot={failed ? "can be reprocessed" : "nothing failed"} tone={failed ? "red" : undefined} />
      <Metric label="Avg. processing" value={s ? formatMs(s.avg_processing_ms) : "—"} foot="per document" />
    </dl>
  );
}
