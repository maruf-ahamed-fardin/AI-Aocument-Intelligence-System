"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { cx } from "@/lib/format";
import { Icon } from "./Icon";

export type ToastTone = "success" | "error" | "info";

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  notify: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue>({ notify: () => {} });

let toastSeq = 0;

export function useToast() {
  return useContext(ToastContext);
}

const TONE_STYLE: Record<ToastTone, { box: string; icon: "checkCircle" | "alert" | "info"; iconCls: string }> = {
  success: { box: "border-emerald-200 bg-white text-ink-900", icon: "checkCircle", iconCls: "text-emerald-600" },
  error: { box: "border-red-200 bg-white text-ink-900", icon: "alert", iconCls: "text-red-600" },
  info: { box: "border-line-strong bg-white text-ink-900", icon: "info", iconCls: "text-tide-500" },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, tone: ToastTone = "info") => {
      const id = ++toastSeq;
      setItems((prev) => [...prev.slice(-3), { id, message, tone }]);
      setTimeout(() => dismiss(id), 4000);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
      >
        {items.map((t) => {
          const s = TONE_STYLE[t.tone];
          return (
            <div
              key={t.id}
              role={t.tone === "error" ? "alert" : "status"}
              className={cx(
                "toast-in pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm shadow-[var(--shadow-raised)]",
                s.box,
              )}
            >
              <Icon name={s.icon} size={17} className={cx("mt-0.5 shrink-0", s.iconCls)} />
              <p className="min-w-0 flex-1 font-medium leading-snug">{t.message}</p>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="rounded p-0.5 text-ink-400 hover:bg-ink-50 hover:text-ink-700"
              >
                <Icon name="x" size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
