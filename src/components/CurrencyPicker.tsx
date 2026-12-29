"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  filterCurrencies,
  getCurrencyMeta,
  getDashboardDefaultCurrency,
  getDefaultCurrency,
  setDefaultCurrency,
  subscribeDefaultCurrency,
  type CurrencyMeta,
} from "@/lib/currencies";
import { cx } from "@/lib/format";
import { Icon } from "./Icon";
import { useToast } from "./Toast";

export function CurrencyPicker({
  value,
  onChange,
  allowAll = false,
  activeCounts,
  size = "md",
  ariaLabel = "Select currency",
  id,
}: {
  value: string;
  onChange: (code: string) => void;
  allowAll?: boolean;
  activeCounts?: Record<string, number>;
  size?: "sm" | "md";
  ariaLabel?: string;
  id?: string;
}) {
  const { notify } = useToast();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const defaultCurrency = useSyncExternalStore(
    subscribeDefaultCurrency,
    allowAll ? getDashboardDefaultCurrency : getDefaultCurrency,
    () => "BDT",
  );

  useEffect(() => {
    if (!open) return;
    setTimeout(() => searchRef.current?.focus(), 20);
    function onDocClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const items = useMemo(() => {
    const filtered = filterCurrencies(query);
    if (query.trim()) return filtered;
    // Pin user's saved default currency first, then currencies with invoices, then the rest.
    return [...filtered].sort((a: CurrencyMeta, b: CurrencyMeta) => {
      if (a.code === defaultCurrency) return -1;
      if (b.code === defaultCurrency) return 1;
      const ac = activeCounts?.[a.code] ?? 0;
      const bc = activeCounts?.[b.code] ?? 0;
      if ((ac > 0) !== (bc > 0)) return ac > 0 ? -1 : 1;
      if (ac !== bc) return bc - ac;
      return 0;
    });
  }, [query, activeCounts, defaultCurrency]);

  const selected = value ? getCurrencyMeta(value) : null;

  function pick(code: string) {
    onChange(code);
    setOpen(false);
    setQuery("");
  }

  function saveAsDefault(code: string) {
    const saved = setDefaultCurrency(code);
    onChange(saved);
    notify(`${saved || "All currencies"} saved as your default.`, "success");
    setOpen(false);
    setQuery("");
  }

  return (
    <div ref={containerRef} className={cx("relative", size === "md" ? "w-full" : "inline-block")}>
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cx(
          "flex items-center justify-between gap-2 rounded-lg border border-line-strong bg-white text-ink-900 shadow-[inset_0_1px_1px_rgb(28_28_28/0.04)] transition-colors hover:border-ink-300 focus:border-ember-500 focus:outline-none focus:ring-4 focus:ring-ember-500/15",
          size === "sm" ? "h-8 min-w-[118px] px-2.5 text-xs font-semibold" : "h-11 w-full px-3 text-sm font-medium sm:h-10",
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {selected ? (
            <>
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-ember-50 px-1 font-mono text-[11px] font-bold text-ember-700">
                {selected.symbol}
              </span>
              <span className="font-semibold text-ink-900">{selected.code}</span>
              {size === "md" && <span className="truncate text-xs font-normal text-ink-400">· {selected.name}</span>}
            </>
          ) : (
            <span className="font-semibold text-ink-800">All currencies</span>
          )}
        </span>
        <Icon name="chevronDown" size={14} className={cx("shrink-0 text-ink-400 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 top-[calc(100%+6px)] z-50 w-[min(288px,calc(100vw-1.75rem))] overflow-hidden rounded-lg border border-line-strong bg-white shadow-[var(--shadow-raised)]"
        >
          <div className="border-b border-line p-2">
            <div className="relative">
              <Icon name="search" size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search BDT, USD, Taka, Euro…"
                className="h-9 w-full rounded-md border border-line bg-paper/70 pl-8 pr-7 text-xs text-ink-900 placeholder:text-ink-400 focus:border-ember-500 focus:bg-white focus:outline-none sm:h-8"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-700"
                >
                  <Icon name="x" size={13} />
                </button>
              )}
            </div>
          </div>

          <ul className="scrollbar-thin max-h-64 overflow-y-auto p-1">
            {allowAll && !query.trim() && (
              <li className="group flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => pick("")}
                  className={cx(
                    "flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2.5 py-2.5 text-left text-xs transition-colors sm:py-2",
                    value === "" ? "bg-ember-50 font-semibold text-ember-800" : "text-ink-700 hover:bg-ink-50",
                  )}
                >
                  <span>All currencies</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {defaultCurrency === "" && (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                        Default
                      </span>
                    )}
                    {value === "" && <Icon name="check" size={13} className="text-ember-600" />}
                  </span>
                </button>
                {defaultCurrency !== "" && (
                  <button
                    type="button"
                    onClick={() => saveAsDefault("")}
                    title="Save All currencies as default"
                    aria-label="Set All currencies as default"
                    className="inline-flex shrink-0 rounded px-1.5 py-1 text-[10px] font-semibold text-ink-400 transition hover:bg-ember-50 hover:text-ember-700 sm:hidden sm:group-hover:inline-flex"
                  >
                    Set
                  </button>
                )}
              </li>
            )}

            {items.length === 0 ? (
              <li className="px-3 py-5 text-center text-xs text-ink-400">No currency matches &ldquo;{query}&rdquo;</li>
            ) : (
              items.map((c) => {
                const isSelected = value.toUpperCase() === c.code;
                const isDefault = c.code === defaultCurrency;
                const count = activeCounts?.[c.code] ?? 0;
                return (
                  <li key={c.code} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => pick(c.code)}
                      className={cx(
                        "flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2.5 py-2.5 text-left text-xs transition-colors sm:py-2",
                        isSelected ? "bg-ember-50 font-semibold text-ember-800" : "text-ink-700 hover:bg-ink-50",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="inline-flex h-5 w-7 shrink-0 items-center justify-center rounded bg-ink-50 font-mono text-[11px] font-bold text-ink-700">
                          {c.symbol}
                        </span>
                        <span className="font-semibold text-ink-900">{c.code}</span>
                        <span className="truncate text-ink-400">{c.name}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {isDefault && (
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                            Default
                          </span>
                        )}
                        {count > 0 && (
                          <span className="num rounded bg-ink-100 px-1.5 py-0.5 text-[10px] font-semibold text-ink-600">
                            {count}
                          </span>
                        )}
                        {isSelected && <Icon name="check" size={13} className="text-ember-600" />}
                      </span>
                    </button>
                    {!isDefault && (
                      <button
                        type="button"
                        onClick={() => saveAsDefault(c.code)}
                        title={`Save ${c.code} as default`}
                        aria-label={`Set ${c.code} as default currency`}
                        className="inline-flex shrink-0 rounded px-1.5 py-1 text-[10px] font-semibold text-ink-400 transition hover:bg-ember-50 hover:text-ember-700 sm:hidden sm:group-hover:inline-flex"
                      >
                        Set
                      </button>
                    )}
                  </li>
                );
              })
            )}
          </ul>

          {/* Persistent default currency footer */}
          <div className="border-t border-line bg-paper/70 px-2.5 py-2 text-[11px]">
            {value !== defaultCurrency ? (
              <button
                type="button"
                onClick={() => saveAsDefault(value)}
                className="flex w-full items-center justify-center gap-1.5 rounded-md border border-ember-200 bg-white px-2.5 py-1.5 font-semibold text-ember-700 transition hover:bg-ember-50"
              >
                <Icon name="bookmark" size={12} />
                Set {selected ? selected.code : "All currencies"} as default
              </button>
            ) : (
              <p className="flex items-center justify-center gap-1.5 text-ink-500">
                <Icon name="checkCircle" size={12} className="text-emerald-600" />
                <span><strong className="font-semibold text-ink-800">{defaultCurrency || "All currencies"}</strong> is your default</span>
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
