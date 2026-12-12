import type { EventOut } from "@/lib/api";
import { cx, formatDateTime, formatMs } from "@/lib/format";
import { Icon, type IconName } from "@/components/Icon";
import { EmptyState } from "@/components/ui";

const STYLE: Record<string, { ring: string; icon: IconName; text: string }> = {
  succeeded: { ring: "bg-emerald-50 text-emerald-600 ring-emerald-200", icon: "check", text: "text-emerald-700" },
  failed: { ring: "bg-red-50 text-red-600 ring-red-200", icon: "x", text: "text-red-700" },
  error: { ring: "bg-red-50 text-red-600 ring-red-200", icon: "x", text: "text-red-700" },
  retry: { ring: "bg-amber-50 text-amber-600 ring-amber-200", icon: "refresh", text: "text-amber-700" },
  warning: { ring: "bg-amber-50 text-amber-600 ring-amber-200", icon: "alert", text: "text-amber-700" },
  started: { ring: "bg-tide-50 text-tide-500 ring-tide-200", icon: "clock", text: "text-tide-600" },
  info: { ring: "bg-ink-50 text-ink-500 ring-ink-200", icon: "info", text: "text-ink-500" },
};

// Step names written by backend/app/services/processing.py.
const STEP_LABEL: Record<string, string> = {
  upload: "Uploaded",
  ingest: "Opened the file",
  ocr: "Read scanned pages",
  extract: "Extracted and checked invoices",
  index: "Indexed for search",
  complete: "Finished",
  reprocess: "Sent for reprocessing",
};

export function EventsTimeline({ events }: { events: EventOut[] }) {
  if (events.length === 0) return <EmptyState icon="clock" compact title="Nothing has happened yet" />;
  return (
    <ol className="relative space-y-4 before:absolute before:bottom-3 before:left-[13px] before:top-3 before:w-px before:bg-line">
      {events.map((e, i) => {
        const s = STYLE[e.status] ?? { ring: "bg-ink-50 text-ink-400 ring-ink-200", icon: "clock" as IconName, text: "text-ink-500" };
        return (
          <li key={`${e.created_at}-${i}`} className="relative flex gap-3.5">
            <span className={cx("relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full ring-1 ring-inset", s.ring)}>
              <Icon name={s.icon} size={14} />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-sm">
                <span className="font-semibold text-ink-800">{STEP_LABEL[e.step] ?? e.step}</span>
                <span className={cx("text-xs font-medium", s.text)}>{e.status}</span>
                {e.duration_ms !== null && <span className="num text-xs text-ink-400">{formatMs(e.duration_ms)}</span>}
                {e.attempt > 1 && <span className="text-xs font-medium text-amber-700">attempt {e.attempt}</span>}
                <span className="ml-auto text-xs text-ink-400">{formatDateTime(e.created_at)}</span>
              </div>
              {e.message && <p className="mt-0.5 break-words text-xs leading-relaxed text-ink-500">{e.message}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
