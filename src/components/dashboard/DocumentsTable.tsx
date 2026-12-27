"use client";

import Link from "next/link";
import { isActiveStatus, type DocumentOut } from "@/lib/api";
import { cx, formatBytes, formatDateTime, formatRelative, plural } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { Badge, FileTypeIcon, ProgressBar } from "@/components/ui";

function StatusCell({ d }: { d: DocumentOut }) {
  if (isActiveStatus(d.status)) {
    return (
      <div className="w-44 space-y-1.5">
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
        <p className="max-w-56 truncate text-xs text-red-700" title={d.error}>{d.error}</p>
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
                  {d.file_type.toUpperCase()} · {formatBytes(d.size_bytes)} · {formatRelative(d.created_at)}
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

export function DocumentsTable({ docs }: { docs: DocumentOut[] }) {
  return (
    <>
    <DocumentCards docs={docs} />
    <div className="hidden overflow-x-auto md:block">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-line bg-ink-50/50 text-left text-xs font-semibold uppercase tracking-wider text-ink-400">
            <th scope="col" className="py-2.5 pl-5 pr-3 font-semibold">Document</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
            <th scope="col" className="px-3 py-2.5 text-right font-semibold">Invoices</th>
            <th scope="col" className="px-3 py-2.5 text-right font-semibold">Issues</th>
            <th scope="col" className="px-3 py-2.5 font-semibold">Uploaded</th>
            <th scope="col" className="w-10 py-2.5 pr-5"><span className="sr-only">Open</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {docs.map((d) => (
            <tr key={d.id} className="group relative transition-colors hover:bg-ink-50/70">
              <td className="max-w-[22rem] py-3 pl-5 pr-3">
                <div className="flex items-center gap-3">
                  <FileTypeIcon type={d.file_type} />
                  <div className="min-w-0">
                    {/* The link covers the whole row, so any part of it opens the document. */}
                    <Link
                      href={`/documents/${d.id}`}
                      className="block truncate font-semibold text-ink-900 after:absolute after:inset-0 after:content-[''] group-hover:text-ember-700"
                      title={d.filename}
                    >
                      {d.filename}
                    </Link>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-400">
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
              <td className="px-3 py-3 align-middle"><StatusCell d={d} /></td>
              <td className="num px-3 py-3 text-right font-medium text-ink-700">{isActiveStatus(d.status) ? "—" : d.invoice_count}</td>
              <td className="num px-3 py-3 text-right">
                {d.issue_count > 0 ? (
                  <span className="inline-flex min-w-6 justify-center rounded-md bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
                    {d.issue_count}
                  </span>
                ) : (
                  <span className="text-ink-300">0</span>
                )}
              </td>
              <td className="whitespace-nowrap px-3 py-3 text-ink-500" title={formatDateTime(d.created_at)}>
                {formatRelative(d.created_at)}
              </td>
              <td className="py-3 pr-5 text-right">
                <Icon name="chevronRight" size={18} className={cx("inline text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-ember-600")} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}
