"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { api, errorMessage, isActiveStatus, isProcessedStatus, type DocumentOut } from "@/lib/api";
import { cx, formatBytes, plural } from "@/lib/format";
import { useAuth } from "@/components/AuthProvider";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { Badge, buttonClass, FileTypeIcon, ProgressBar, RelativeTime } from "@/components/ui";

type SortKey = "created_at" | "filename" | "invoice_count" | "issue_count";
type SortDir = "asc" | "desc";

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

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

/** Phones: one card per document with touch-safe multi-select checkbox. */
function DocumentCards({
  docs,
  selected,
  onToggle,
}: {
  docs: DocumentOut[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <ul className="divide-y divide-line md:hidden">
      {docs.map((d) => {
        const active = isActiveStatus(d.status);
        const checked = selected.includes(d.id);
        return (
          <li
            key={d.id}
            className={cx(
              "relative px-4 py-3.5 transition-colors active:bg-ink-50/70",
              checked && "bg-ember-50/40",
            )}
          >
            <div className="flex items-start gap-3">
              <div className="relative z-10 flex shrink-0 items-center pt-1">
                <input
                  type="checkbox"
                  checked={checked}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => onToggle(d.id)}
                  aria-label={`Select ${d.filename}`}
                  className="h-4 w-4 cursor-pointer rounded border-ink-300 accent-ember-600"
                />
              </div>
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

export function DocumentsTable({
  docs,
  onChanged,
}: {
  docs: DocumentOut[];
  onChanged?: () => void;
}) {
  const { notify } = useToast();
  const { canEdit, hasUsers } = useAuth();
  const allowMutate = !hasUsers || canEdit;

  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "filename" ? "asc" : "desc");
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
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
  const allChecked = docs.length > 0 && activeSelected.length === docs.length;
  const canCompareSelected =
    activeSelected.length === 2 &&
    activeSelected.every((id) => {
      const doc = docs.find((d) => d.id === id);
      return doc ? isProcessedStatus(doc.status) : false;
    });

  function toggleAll() {
    if (allChecked) {
      setSelectedIds([]);
    } else {
      setSelectedIds(docs.map((d) => d.id));
    }
  }

  async function runBulk(action: "approve" | "mark_paid" | "delete") {
    if (activeSelected.length === 0) return;
    if (action === "delete") {
      const ok = window.confirm(
        `Delete ${activeSelected.length} selected document${activeSelected.length === 1 ? "" : "s"}? This cannot be undone.`,
      );
      if (!ok) return;
    }
    setBusy(action);
    try {
      const res = await api.bulkDocumentAction(activeSelected, action);
      const label =
        action === "approve"
          ? "Approved"
          : action === "mark_paid"
            ? "Marked paid"
            : "Deleted";
      const summary =
        res.skipped > 0
          ? `${label} ${res.affected} · Skipped ${res.skipped}`
          : `${label} ${res.affected}`;
      notify(res.errors.length > 0 ? `${summary} (${res.errors[0]})` : summary, res.skipped > 0 ? "info" : "success");
      setSelectedIds([]);
      onChanged?.();
    } catch (e) {
      notify(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  }

  async function runBulkExport(format: "xlsx" | "quickbooks_csv" | "xero_csv") {
    if (activeSelected.length === 0) return;
    setBusy(format);
    try {
      const { blob, filename } = await api.bulkDocumentExport(activeSelected, format);
      triggerDownload(blob, filename);
      notify(`Exported ${filename}`, "success");
    } catch (e) {
      notify(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {activeSelected.length > 0 && (
        <div className="flex flex-col gap-2.5 border-b border-ember-200 bg-ember-50/70 px-4 py-2.5 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
          <span className="num font-semibold text-ink-900">
            {activeSelected.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {allowMutate && (
              <>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void runBulk("approve")}
                  className={buttonClass("primary", "sm")}
                >
                  <Icon name="check" size={13} /> {busy === "approve" ? "Approving…" : "Approve"}
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void runBulk("mark_paid")}
                  className={buttonClass("secondary", "sm")}
                >
                  <Icon name="checkCircle" size={13} /> {busy === "mark_paid" ? "Updating…" : "Mark Paid"}
                </button>
              </>
            )}
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void runBulkExport("xlsx")}
              className={buttonClass("secondary", "sm")}
            >
              <Icon name="fileSpreadsheet" size={13} /> {busy === "xlsx" ? "…" : "Excel"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void runBulkExport("quickbooks_csv")}
              className={buttonClass("secondary", "sm")}
            >
              {busy === "quickbooks_csv" ? "…" : "QuickBooks"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void runBulkExport("xero_csv")}
              className={buttonClass("secondary", "sm")}
            >
              {busy === "xero_csv" ? "…" : "Xero"}
            </button>
            {canCompareSelected && (
              <Link
                href={`/cross-verify?left=${encodeURIComponent(activeSelected[0])}&right=${encodeURIComponent(activeSelected[1])}`}
                className={buttonClass("accent", "sm")}
              >
                <Icon name="compare" size={13} /> Cross-verify
              </Link>
            )}
            {allowMutate && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void runBulk("delete")}
                className={buttonClass("danger", "sm")}
              >
                <Icon name="trash" size={13} /> {busy === "delete" ? "…" : "Delete"}
              </button>
            )}
            <button type="button" onClick={() => setSelectedIds([])} className={buttonClass("ghost", "sm")}>
              Clear
            </button>
          </div>
        </div>
      )}

      <DocumentCards docs={sorted} selected={activeSelected} onToggle={toggleSelect} />
      <div className="scrollbar-thin hidden overflow-x-auto md:block">
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="border-b border-line bg-ink-50/50 text-left text-xs font-semibold uppercase tracking-wider text-ink-400">
              <th scope="col" className="w-9 py-2.5 pl-4 pr-1">
                <input
                  type="checkbox"
                  checked={allChecked}
                  onChange={toggleAll}
                  aria-label="Select all documents on this page"
                  className="h-4 w-4 cursor-pointer rounded border-ink-300 accent-ember-600"
                />
              </th>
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
              const checked = activeSelected.includes(d.id);
              return (
                <tr key={d.id} className={cx("group relative transition-colors", checked ? "bg-ember-50/40" : "hover:bg-ink-50/70")}>
                  <td className="relative z-10 py-3 pl-4 pr-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelect(d.id)}
                      aria-label={`Select ${d.filename}`}
                      className="h-4 w-4 cursor-pointer rounded border-ink-300 accent-ember-600"
                    />
                  </td>
                  <td className="py-3 pl-2 pr-3">
                    <div className="flex items-center gap-3">
                      <FileTypeIcon type={d.file_type} size="sm" />
                      <div className="min-w-0">
                        <Link
                          href={`/documents/${d.id}`}
                          className="block truncate font-semibold text-ink-900 after:absolute after:inset-0 after:content-[''] group-hover:text-ember-700"
                          title={d.filename}
                        >
                          {d.filename}
                        </Link>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-400">
                          <span>{d.file_type.toUpperCase()}</span>
                          <span>· {formatBytes(d.size_bytes)}</span>
                          {d.page_count !== null && d.page_count > 1 && <span>· {d.page_count}p</span>}
                          {d.duplicate_of_id && (
                            <span className="rounded bg-amber-50 px-1.5 py-px font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                              Duplicate
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-3 align-middle"><StatusCell d={d} /></td>
                  <td className="num px-2 py-3 text-right align-middle text-ink-700">{isActiveStatus(d.status) ? "—" : d.invoice_count}</td>
                  <td className="num px-2 py-3 text-right align-middle">
                    {isActiveStatus(d.status) ? (
                      <span className="text-ink-300">—</span>
                    ) : d.issue_count > 0 ? (
                      <span className="inline-flex min-w-[24px] justify-center rounded-md bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                        {d.issue_count}
                      </span>
                    ) : (
                      <span className="text-ink-300">0</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2 py-3 align-middle text-xs text-ink-500">
                    <RelativeTime iso={d.created_at} />
                  </td>
                  <td className="py-3 pr-4 text-right align-middle text-ink-300 group-hover:text-ink-600">
                    <Icon name="chevronRight" size={16} />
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
