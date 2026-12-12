import type { StatsOut } from "@/lib/api";
import { formatMs } from "@/lib/format";

function Stat({ label, value, hint, tone }: { label: string; value: string | number; hint?: string; tone?: "amber" | "red" }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div
        className={
          tone === "red" ? "mt-1 text-2xl font-semibold text-red-700"
            : tone === "amber" ? "mt-1 text-2xl font-semibold text-amber-700"
              : "mt-1 text-2xl font-semibold text-slate-900"
        }
      >
        {value}
      </div>
      {hint && <div className="mt-0.5 truncate text-xs text-slate-500" title={hint}>{hint}</div>}
    </div>
  );
}

export function StatsCards({ stats }: { stats: StatsOut | undefined }) {
  const s = stats;
  const inFlight = (s?.by_status.queued ?? 0) + (s?.by_status.processing ?? 0);
  const failed = s?.by_status.failed ?? 0;
  const types = s ? Object.entries(s.by_type).map(([k, v]) => `${k}: ${v}`).join(" · ") : undefined;
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
      <Stat label="Documents" value={s?.documents ?? "—"} hint={types || undefined} />
      <Stat label="In progress" value={s ? inFlight : "—"} hint="queued + processing" />
      <Stat label="Failed" value={s ? failed : "—"} tone={failed ? "red" : undefined} />
      <Stat label="Invoices" value={s?.invoices ?? "—"} />
      <Stat
        label="Needs review"
        value={s?.invoices_needing_review ?? "—"}
        hint={s ? `${s.open_issues} open issues` : undefined}
        tone={s?.invoices_needing_review ? "amber" : undefined}
      />
      <Stat label="Avg processing" value={s ? formatMs(s.avg_processing_ms) : "—"} hint="per document" />
    </div>
  );
}
