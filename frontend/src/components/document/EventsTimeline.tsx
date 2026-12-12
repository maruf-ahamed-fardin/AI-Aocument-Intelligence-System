import type { EventOut } from "@/lib/api";
import { cx, formatDateTime, formatMs } from "@/lib/format";
import { Empty } from "@/components/ui";

const DOT: Record<string, string> = {
  succeeded: "bg-emerald-500",
  failed: "bg-red-500",
  error: "bg-red-500",
  retry: "bg-amber-500",
  warning: "bg-amber-500",
  started: "bg-blue-500",
};

export function EventsTimeline({ events }: { events: EventOut[] }) {
  if (events.length === 0) return <Empty>No processing events yet.</Empty>;
  return (
    <ol className="relative ml-2 border-l border-slate-200">
      {events.map((e, i) => (
        <li key={`${e.created_at}-${i}`} className="mb-3 ml-4">
          <span
            aria-hidden
            className={cx("absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white", DOT[e.status] ?? "bg-slate-400")}
          />
          <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <span className="font-medium text-slate-900">{e.step}</span>
            <span
              className={cx(
                "text-xs",
                e.status === "failed" || e.status === "error" ? "text-red-700" : e.status === "succeeded" ? "text-emerald-700" : "text-slate-500",
              )}
            >
              {e.status}
            </span>
            {e.duration_ms !== null && <span className="text-xs text-slate-500">{formatMs(e.duration_ms)}</span>}
            {e.attempt > 1 && <span className="text-xs text-amber-700">attempt {e.attempt}</span>}
            <span className="text-xs text-slate-400">{formatDateTime(e.created_at)}</span>
          </div>
          {e.message && <p className="break-words text-xs text-slate-600">{e.message}</p>}
        </li>
      ))}
    </ol>
  );
}
