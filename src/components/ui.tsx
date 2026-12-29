import type { ReactNode } from "react";
import { cx, formatDateTime, formatRelative, groupDigits } from "@/lib/format";
import { Icon, type IconName } from "./Icon";

// ------------------------------------------------------------------ status pills

type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "brand" | "approved";

const TONE: Record<Tone, { pill: string; dot: string }> = {
  neutral: { pill: "bg-ink-50 text-ink-600 ring-ink-200", dot: "bg-ink-400" },
  info: { pill: "bg-tide-50 text-tide-700 ring-tide-200", dot: "bg-tide-500" },
  success: { pill: "bg-emerald-50 text-emerald-800 ring-emerald-200", dot: "bg-emerald-500" },
  warning: { pill: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500" },
  danger: { pill: "bg-red-50 text-red-800 ring-red-200", dot: "bg-red-500" },
  brand: { pill: "bg-ember-50 text-ember-800 ring-ember-200", dot: "bg-ember-500" },
  approved: { pill: "bg-ink-900 text-white ring-ink-900", dot: "bg-emerald-400" },
};

const STATUS: Record<string, { tone: Tone; label: string }> = {
  queued: { tone: "neutral", label: "Queued" },
  processing: { tone: "info", label: "Processing" },
  completed: { tone: "success", label: "Completed" },
  needs_review: { tone: "warning", label: "Needs review" },
  failed: { tone: "danger", label: "Failed" },
  ok: { tone: "success", label: "Checks passed" },
  approved: { tone: "approved", label: "Approved" },
  paid: { tone: "success", label: "Paid" },
  partial: { tone: "info", label: "Partial" },
  unpaid: { tone: "neutral", label: "Unpaid" },
  overdue: { tone: "danger", label: "Overdue" },
  match: { tone: "success", label: "Match" },
  mismatch: { tone: "danger", label: "Mismatch" },
  variance: { tone: "warning", label: "Variance" },
  blocked: { tone: "danger", label: "Blocked" },
  purchase_order: { tone: "info", label: "Purchase Order" },
  receipt: { tone: "brand", label: "Delivery Receipt" },
  invoice: { tone: "neutral", label: "Invoice" },
  missing_left: { tone: "warning", label: "Only in second" },
  missing_right: { tone: "warning", label: "Only in first" },
  error: { tone: "danger", label: "Error" },
  warning: { tone: "warning", label: "Warning" },
  info: { tone: "neutral", label: "Info" },
};

export function statusLabel(value: string): string {
  return STATUS[value]?.label ?? value.replace(/_/g, " ");
}

export function Badge({ value, label, tone, live }: { value: string; label?: string; tone?: Tone; live?: boolean }) {
  const t = TONE[tone ?? STATUS[value]?.tone ?? "neutral"];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        t.pill,
      )}
    >
      <span aria-hidden className={cx("h-1.5 w-1.5 rounded-full", t.dot, live && "live-dot")} />
      {label ?? statusLabel(value)}
    </span>
  );
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-md bg-ink-50 px-1.5 py-0.5 text-xs font-medium text-ink-600 ring-1 ring-inset ring-ink-100", className)}>
      {children}
    </span>
  );
}

// ------------------------------------------------------------------ progress

export function ProgressBar({ value, label, className }: { value: number; label?: string; className?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className={cx("flex min-w-0 items-center gap-2", className)}>
      <div
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-100"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? "Progress"}
      >
        <div className="h-full rounded-full bg-ember-500 transition-[width] duration-500 ease-out" style={{ width: `${Math.max(pct, 3)}%` }} />
      </div>
      <span className="num w-9 text-right text-xs font-medium text-ink-500">{Math.round(pct)}%</span>
    </div>
  );
}

// ------------------------------------------------------------------ layout

export function PageHeader({ eyebrow, title, description, actions }: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3.5 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
      <div className="min-w-0 max-w-2xl">
        {eyebrow && <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-ember-600 sm:mb-1.5 sm:text-xs">{eyebrow}</p>}
        <h1 className="text-[1.4rem] font-bold leading-[1.2] text-ink-900 sm:text-[1.7rem]">{title}</h1>
        {description && <p className="mt-1 text-[13.5px] leading-relaxed text-ink-500 sm:mt-1.5 sm:text-[0.95rem]">{description}</p>}
      </div>
      {actions && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{actions}</div>}
    </div>
  );
}

export function Card({ id, title, description, actions, children, className, bodyClassName, flush }: {
  id?: string;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** No inner padding (tables that run edge to edge). */
  flush?: boolean;
}) {
  return (
    <section id={id} className={cx("scroll-mt-20 rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)]", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-2.5 border-b border-line px-4 py-3 sm:gap-3 sm:px-5 sm:py-4">
          <div className="min-w-0">
            {title && <h2 className="text-[0.95rem] font-semibold text-ink-900">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-ink-500">{description}</p>}
          </div>
          {actions && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{actions}</div>}
        </header>
      )}
      <div className={cx(!flush && "p-3.5 sm:p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

// ------------------------------------------------------------------ feedback

const ALERT: Record<"danger" | "warning" | "info" | "success", { box: string; icon: IconName; iconColor: string }> = {
  danger: { box: "border-red-200 bg-red-50/70 text-red-900", icon: "alert", iconColor: "text-red-600" },
  warning: { box: "border-amber-200 bg-amber-50 text-amber-900", icon: "alert", iconColor: "text-amber-600" },
  info: { box: "border-tide-200 bg-tide-50 text-tide-700", icon: "info", iconColor: "text-tide-500" },
  success: { box: "border-emerald-200 bg-emerald-50 text-emerald-900", icon: "checkCircle", iconColor: "text-emerald-600" },
};

export function Alert({ tone = "info", title, children, action }: {
  tone?: keyof typeof ALERT;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const a = ALERT[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cx("flex items-start gap-3 rounded-xl border px-4 py-3 text-sm", a.box)}>
      <Icon name={a.icon} size={18} className={cx("mt-0.5 shrink-0", a.iconColor)} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cx("break-words", Boolean(title) && "mt-0.5 opacity-90")}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Alert
      tone="danger"
      action={
        onRetry && (
          <button type="button" onClick={onRetry} className="text-sm font-semibold underline underline-offset-2 hover:no-underline">
            Try again
          </button>
        )
      }
    >
      <span className="whitespace-pre-wrap">{message}</span>
    </Alert>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cx("inline-block h-4 w-4 animate-spin rounded-full border-2 border-ink-200 border-t-ember-500", className)} />;
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2.5 py-6 text-sm text-ink-500" role="status">
      <Spinner />
      {label}
    </div>
  );
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-5" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="skeleton h-9 w-9 shrink-0" />
          <div className="flex-1 space-y-1.5">
            <div className="skeleton h-3 w-2/5" />
            <div className="skeleton h-2.5 w-1/4" />
          </div>
          <div className="skeleton h-5 w-20" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon = "inbox", title, children, action, compact }: {
  icon?: IconName;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cx("flex flex-col items-center text-center", compact ? "px-4 py-8" : "px-6 py-14")}>
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-ink-50 text-ink-400 ring-1 ring-inset ring-ink-100">
        <Icon name={icon} size={22} />
      </span>
      <p className="mt-4 font-display text-[0.95rem] font-semibold text-ink-800">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm leading-relaxed text-ink-500">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Kept for older call sites: a simple centred message. */
export function Empty({ children }: { children: ReactNode }) {
  return <div className="py-8 text-center text-sm text-ink-500">{children}</div>;
}

// ------------------------------------------------------------------ controls

const BTN = {
  primary: "bg-ink-800 text-white shadow-sm hover:bg-ink-900 active:bg-ink-950 disabled:bg-ink-300",
  accent: "bg-ember-600 text-white shadow-sm hover:bg-ember-700 disabled:bg-ember-200 disabled:text-white",
  secondary: "border border-line-strong bg-white text-ink-700 shadow-sm hover:border-ink-300 hover:bg-ink-50 disabled:text-ink-300 disabled:hover:bg-white",
  ghost: "text-ink-600 hover:bg-ink-50 hover:text-ink-900 disabled:text-ink-300",
  success: "bg-emerald-700 text-white shadow-sm hover:bg-emerald-800 disabled:bg-emerald-200",
  danger: "border border-red-200 bg-white text-red-700 shadow-sm hover:bg-red-50 disabled:border-line disabled:text-ink-300 disabled:hover:bg-white",
};

export type ButtonVariant = keyof typeof BTN;

export function buttonClass(variant: ButtonVariant = "secondary", size: "sm" | "md" | "lg" = "md"): string {
  return cx(
    "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold transition-colors disabled:cursor-not-allowed",
    size === "sm" ? "h-9 px-3 text-[13px] sm:h-8 sm:text-xs" : size === "lg" ? "h-12 px-5 text-base sm:h-11 sm:text-[0.95rem]" : "h-11 px-4 text-[15px] sm:h-10 sm:text-sm",
    BTN[variant],
  );
}

export const inputClass =
  "block h-11 w-full rounded-lg border border-line-strong bg-white px-3 text-base text-ink-900 sm:h-10 sm:text-sm shadow-[inset_0_1px_1px_rgb(28_28_28/0.04)] transition-colors placeholder:text-ink-300 hover:border-ink-300 focus:border-ember-500 focus:outline-none focus:ring-4 focus:ring-ember-500/15 disabled:bg-ink-50 aria-[invalid=true]:border-red-400 aria-[invalid=true]:ring-4 aria-[invalid=true]:ring-red-500/10";

export const textareaClass =
  "block min-h-[88px] w-full resize-y rounded-lg border border-line-strong bg-white px-3 py-2 text-base leading-relaxed text-ink-900 sm:text-sm shadow-[inset_0_1px_1px_rgb(28_28_28/0.04)] transition-colors placeholder:text-ink-300 hover:border-ink-300 focus:border-ember-500 focus:outline-none focus:ring-4 focus:ring-ember-500/15 disabled:bg-ink-50 aria-[invalid=true]:border-red-400 aria-[invalid=true]:ring-4 aria-[invalid=true]:ring-red-500/10";

export const selectClass = cx(inputClass, "select-chevron cursor-pointer");

export const labelClass = "mb-1.5 block text-xs font-semibold text-ink-600";

/** Underlined tabs for switching views of the same thing. */
export function Tabs<T extends string>({ tabs, value, onChange, label }: {
  tabs: { id: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="scrollbar-none flex gap-4 overflow-x-auto overflow-y-hidden border-b border-line sm:gap-5">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === value}
          onClick={() => onChange(t.id)}
          className={cx(
            "shrink-0 rounded-t-md border-b-2 pb-2.5 pt-1 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ember-500/40",
            t.id === value ? "border-ember-500 text-ink-900" : "border-transparent text-ink-400 hover:text-ink-700",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Pill-style segmented control for a small set of exclusive options. */
export function Segmented<T extends string>({ options, value, onChange, label, size = "md", fullWidth = false }: {
  options: { id: T; label: ReactNode; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md";
  fullWidth?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx(
        "scrollbar-none max-w-full gap-1 overflow-x-auto rounded-xl bg-ink-50 p-1 ring-1 ring-inset ring-ink-100",
        fullWidth ? "flex w-full sm:inline-flex sm:w-auto" : "inline-flex w-fit",
      )}
    >
      {options.map((o) => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.id)}
            className={cx(
              "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-semibold transition-all",
              fullWidth && "flex-1 sm:flex-initial",
              size === "sm" ? "h-8 px-2.5 text-xs sm:h-7" : "h-9 px-3 text-[13px] sm:h-8",
              active ? "bg-white text-ink-900 shadow-[0_1px_2px_rgb(28_28_28/0.12)] ring-1 ring-ink-100" : "text-ink-500 hover:text-ink-800",
            )}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={cx("num rounded-md px-1.5 text-xs", active ? "bg-ember-100 text-ember-800" : "bg-white/70 text-ink-400")}>
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** View tabs for filtering a list: status dot, label and count; the active view is underlined. */
export function FilterTabs<T extends string>({ options, value, onChange, label }: {
  options: { id: T; label: string; count?: number; dot?: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="scrollbar-none flex gap-1 overflow-x-auto">
      {options.map((o) => {
        const active = o.id === value;
        const empty = o.count === 0 && !active;
        return (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.id)}
            className={cx(
              "group relative flex shrink-0 items-center gap-2 px-3 pb-3 pt-3.5 text-[13px] font-semibold transition-colors",
              active ? "text-ink-900" : empty ? "text-ink-300 hover:text-ink-500" : "text-ink-500 hover:text-ink-900",
            )}
          >
            {o.dot && <span aria-hidden className={cx("h-2 w-2 rounded-full", o.dot, empty && "opacity-40")} />}
            {o.label}
            {o.count !== undefined && (
              <span
                className={cx(
                  "num min-w-5 rounded-md px-1.5 py-px text-center text-xs font-semibold transition-colors",
                  active ? "bg-ink-900 text-white" : "bg-ink-50 text-ink-500 group-hover:bg-ink-100",
                )}
              >
                {o.count}
              </span>
            )}
            <span
              aria-hidden
              className={cx(
                "absolute inset-x-2 bottom-0 h-[2px] rounded-full transition-colors",
                active ? "bg-ink-900" : "bg-transparent group-hover:bg-ink-200",
              )}
            />
          </button>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ data display

const FILE_TILE: Record<string, { bg: string; icon: IconName; label: string }> = {
  pdf: { bg: "bg-red-50 text-red-600 ring-red-100", icon: "file", label: "PDF" },
  image: { bg: "bg-tide-50 text-tide-500 ring-tide-100", icon: "image", label: "IMG" },
  xlsx: { bg: "bg-emerald-50 text-emerald-700 ring-emerald-100", icon: "sheet", label: "XLSX" },
  xls: { bg: "bg-emerald-50 text-emerald-700 ring-emerald-100", icon: "sheet", label: "XLS" },
  csv: { bg: "bg-teal-50 text-teal-700 ring-teal-100", icon: "sheet", label: "CSV" },
};

export function FileTypeIcon({ type, size = "md" }: { type: string; size?: "sm" | "md" | "lg" }) {
  const t = FILE_TILE[type] ?? { bg: "bg-ink-50 text-ink-500 ring-ink-100", icon: "file" as IconName, label: type.toUpperCase() };
  const box = size === "sm" ? "h-8 w-8 rounded-lg" : size === "lg" ? "h-12 w-12 rounded-xl" : "h-10 w-10 rounded-lg";
  return (
    <span className={cx("relative grid shrink-0 place-items-center ring-1 ring-inset", box, t.bg)} title={t.label}>
      <Icon name={t.icon} size={size === "lg" ? 22 : size === "sm" ? 16 : 19} />
      <span className="sr-only">{t.label}</span>
    </span>
  );
}

/** A money value from the API, grouped for reading but never converted to a float. */
export function Money({ amount, currency, className, muted }: {
  amount: string | null | undefined;
  currency?: string | null;
  className?: string;
  muted?: boolean;
}) {
  if (amount === null || amount === undefined || amount === "") return <span className="text-ink-300">—</span>;
  return (
    <span className={cx("num whitespace-nowrap", className)}>
      {groupDigits(amount)}
      {currency && <span className={cx("ml-1 text-[0.8em] font-medium", muted !== false && "text-ink-400")}>{currency}</span>}
    </span>
  );
}

export function RelativeTime({ iso, className }: { iso: string | null | undefined; className?: string }) {
  return (
    <time
      dateTime={iso ?? undefined}
      title={formatDateTime(iso)}
      suppressHydrationWarning
      className={className}
    >
      {formatRelative(iso)}
    </time>
  );
}

export function KeyValue({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wider text-ink-400">{label}</dt>
      <dd className="mt-0.5 truncate text-sm text-ink-800">{children}</dd>
    </div>
  );
}
