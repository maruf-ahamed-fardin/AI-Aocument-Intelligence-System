"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { isActiveStatus, isProcessedStatus, type DocumentOut } from "@/lib/api";
import { formatBytes, plural } from "@/lib/format";
import { cx } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { Badge, buttonClass, FileTypeIcon, ProgressBar, RelativeTime } from "@/components/ui";

type SortKey = "created_at" | "filename" | "invoice_count" | "issue_count";
type SortDir = "asc" | "desc";

function StatusCell({ d }: { d: DocumentOut }) {
  if (isActiveStatus(d.status)) {
    return (
      <div className="w-full max-w-[130px] space-y-1.5">
        <Badge value={d.status} live />
        <ProgressBar value={d.progress} label={`Progress for ${d.filename}`} />
        {d.page_count !== null && d.page_count > 1 && (
          <p className="num text-xs text-ink-400">{d.pages_done} of {d.page_count} pages</p>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <Badge value={d.status} />
      {d.status === "failed" && d.error && (
        <p className="truncate text-xs text-red-700" title={d.error}>{d.error}</p>
      )}
    </div>
  );
}

/** Phones: one card per document instead of a squeezed table. */
function DocumentCards({ docs }: { docs: DocumentOut[] }) {
  return (
    <ul className="divide-y divide-line md:hidden">
      {docs.map((d) => {
        const active = isActiveStatus(d.status);
        return (
          <li key={d.id} className="relative px-4 py-3.5 active:bg-ink-50/70">
            <div className="flex items-start gap-3">
              <FileTypeIcon type={d.file_type} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/documents/${d.id}`}
                    className="min-w-0 truncate text-sm font-semibold text-ink-900 after:absolute after:inset-0 after:content-['']"
                    title={d.filename}
                  >
                    {d.filename}
                  </Link>
                  <Icon name="chevronRight" size={16} className="mt-0.5 shrink-0 text-ink-300" />
                </div>
                <p className="mt-0.5 text-xs text-ink-400">
                  {d.file_type.toUpperCase()} · {formatBytes(d.size_bytes)} · <RelativeTime iso={d.created_at} />
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Badge value={d.status} live={active} />
                  {!active && (
                    <span className="text-xs text-ink-500">{plural(d.invoice_count, "invoice")}</span>
                  )}
                  {d.issue_count > 0 && (
                    <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                      {plural(d.issue_count, "issue")}
                    </span>
                  )}
                  {d.duplicate_of_id && (
                    <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">Duplicate</span>
                  )}
                </div>
                {active && <ProgressBar value={d.progress} label={`Progress for ${d.filename}`} className="mt-2.5" />}
                {d.status === "failed" && d.error && <p className="mt-1.5 line-clamp-2 text-xs text-red-700">{d.error}</p>}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function SortHeader({
  label,
  sortKey,
  activeKey,
  dir,
  onSort,
  align = "left",
}: {
  label: string;
  sortKey: SortKey;
  activeKey: SortKey;
  dir: SortDir;
  onSort: (k: SortKey) => void;
  align?: "left" | "right";
}) {
  const active = activeKey === sortKey;
  return (
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      className={cx(
        "inline-flex items-center gap-1 uppercase tracking-wider transition-colors hover:text-ink-800",
        align === "right" && "flex-row-reverse",
        active ? "text-ink-800" : "text-ink-400",
      )}
    >
      {label}
      <Icon
        name={active ? (dir === "asc" ? "chevronUp" : "chevronDown") : "arrowUpDown"}
        size={13}
        className={active ? "text-ember-600" : "opacity-60"}
      />
    </button>
  );
}

export function DocumentsTable({ docs }: { docs: DocumentOut[] }) {
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "filename" ? "asc" : "desc");
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  }

  const sorted = useMemo(() => {
    const arr = [...docs];
    const mult = sortDir === "asc" ? 1 : -1;
    arr.sort((a, b) => {
      if (sortKey === "filename") return a.filename.localeCompare(b.filename) * mult;
      if (sortKey === "invoice_count") return (a.invoice_count - b.invoice_count) * mult;
      if (sortKey === "issue_count") return (a.issue_count - b.issue_count) * mult;
      return a.created_at.localeCompare(b.created_at) * mult;
    });
    return arr;
  }, [docs, sortKey, sortDir]);

  const activeSelected = selectedIds.filter((id) => docs.some((d) => d.id === id));

  return (
    <>
      {activeSelected.length > 0 && (
        <div className="hidden items-center justify-between gap-3 border-b border-ember-200 bg-ember-50/70 px-5 py-2.5 text-xs md:flex">
          <span className="font-medium text-ink-800">
            {activeSelected.length === 1
              ? "Select 1 more processed document to compare side by side."
              : "2 documents selected for cross-verification."}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setSelectedIds([])} className={buttonClass("ghost", "sm")}>
              Clear
            </button>
            {activeSelected.length === 2 && (
              <Link
                href={`/cross-verify?left=${encodeURIComponent(activeSelected[0])}&right=${encodeURIComponent(activeSelected[1])}`}
                className={buttonClass("accent", "sm")}
              >
                <Icon name="compare" size={14} />
                Cross-verify selected
              </Link>
            )}
          </div>
        </div>
      )}

      <DocumentCards docs={sorted} />
      <div className="scrollbar-thin hidden overflow-x-auto md:block">
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="border-b border-line bg-ink-50/50 text-left text-xs font-semibold uppercase tracking-wider text-ink-400">
              <th scope="col" className="w-9 py-2.5 pl-4 pr-1"><span className="sr-only">Select to compare</span></th>
              <th scope="col" aria-sort={sortKey === "filename" ? (sortDir === "asc" ? "ascending" : "descending") : "none"} className="py-2.5 pl-2 pr-3 font-semibold">
                <SortHeader label="Document" sortKey="filename" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
              </th>
              <th scope="col" className="w-[138px] px-2 py-2.5 font-semibold">Status</th>
              <th scope="col" aria-sort={sortKey === "invoice_count" ? (sortDir === "asc" ? "ascending" : "descending") : "none"} className="w-[74px] px-2 py-2.5 text-right font-semibold">
                <SortHeader label="Invoices" sortKey="invoice_count" activeKey={sortKey} dir={sortDir} onSort={toggleSort} align="right" />
              </th>
              <th scope="col" aria-sort={sortKey === "issue_count" ? (sortDir === "asc" ? "ascending" : "descending") : "none"} className="w-[66px] px-2 py-2.5 text-right font-semibold">
                <SortHeader label="Issues" sortKey="issue_count" activeKey={sortKey} dir={sortDir} onSort={toggleSort} align="right" />
              </th>
              <th scope="col" aria-sort={sortKey === "created_at" ? (sortDir === "asc" ? "ascending" : "descending") : "none"} className="w-[94px] px-2 py-2.5 font-semibold">
                <SortHeader label="Uploaded" sortKey="created_at" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
              </th>
              <th scope="col" className="w-8 py-2.5 pr-4"><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {sorted.map((d) => {
              const selectable = isProcessedStatus(d.status);
              const checked = activeSelected.includes(d.id);
              return (
                <tr key={d.id} className={cx("group relative transition-colors", checked ? "bg-ember-50/40" : "hover:bg-ink-50/70")}>
                  <td className="relative z-10 py-3 pl-4 pr-1">
                    {selectable && (
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(d.id)}
                        aria-label={`Select ${d.filename} to cross-verify`}
                        className="h-4 w-4 cursor-pointer rounded border-ink-300 accent-ember-600"
                      />
                    )}
                  </td>
                  <td className="min-w-0 py-3 pl-2 pr-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <FileTypeIcon type={d.file_type} />
                      <div className="min-w-0 flex-1">
                        {/* The link covers the whole row, so any part of it opens the document. */}
                        <Link
                          href={`/documents/${d.id}`}
                          className="block truncate font-semibold text-ink-900 after:absolute after:inset-0 after:content-[''] group-hover:text-ember-700"
                          title={d.filename}
                        >
                          {d.filename}
                        </Link>
                        <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-ink-400">
                          <span>{d.file_type.toUpperCase()}</span>
                          <span aria-hidden>·</span>
                          <span>{formatBytes(d.size_bytes)}</span>
                          {d.page_count !== null && d.page_count > 0 && !isActiveStatus(d.status) && (
                            <>
                              <span aria-hidden>·</span>
                              <span>{plural(d.page_count, ["xlsx", "xls", "csv"].includes(d.file_type) ? "sheet" : "page")}</span>
                            </>
                          )}
                          {d.duplicate_of_id && (
                            <span className="ml-1 rounded bg-amber-50 px-1 py-px text-xs font-semibold uppercase tracking-wide text-amber-800 ring-1 ring-inset ring-amber-200">
                              Duplicate
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-3 align-middle"><StatusCell d={d} /></td>
                  <td className="num px-2 py-3 text-right font-medium text-ink-700">{isActiveStatus(d.status) ? "—" : d.invoice_count}</td>
                  <td className="num px-2 py-3 text-right">
                    {d.issue_count > 0 ? (
                      <span className="inline-flex min-w-6 justify-center rounded-md bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
                        {d.issue_count}
                      </span>
                    ) : (
                      <span className="text-ink-300">0</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2 py-3 text-ink-500">
                    <RelativeTime iso={d.created_at} />
                  </td>
                  <td className="py-3 pr-4 text-right">
                    <Icon name="chevronRight" size={18} className="inline text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-ember-600" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
