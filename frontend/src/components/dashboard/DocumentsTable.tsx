"use client";

import Link from "next/link";
import { isActiveStatus, type DocumentOut } from "@/lib/api";
import { formatBytes, formatDateTime } from "@/lib/format";
import { Badge, ProgressBar } from "@/components/ui";

export function DocumentsTable({ docs }: { docs: DocumentOut[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
            <th scope="col" className="py-2 pr-3 font-medium">File</th>
            <th scope="col" className="px-3 py-2 font-medium">Type</th>
            <th scope="col" className="px-3 py-2 font-medium">Status</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Invoices</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Issues</th>
            <th scope="col" className="py-2 pl-3 font-medium">Uploaded</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {docs.map((d) => (
            <tr key={d.id} className="hover:bg-slate-50">
              <td className="max-w-xs py-2 pr-3">
                <Link href={`/documents/${d.id}`} className="block truncate font-medium text-blue-700 hover:underline" title={d.filename}>
                  {d.filename}
                </Link>
                <span className="text-xs text-slate-500">
                  {formatBytes(d.size_bytes)}
                  {d.duplicate_of_id && <span className="ml-2 text-amber-700">duplicate</span>}
                </span>
              </td>
              <td className="px-3 py-2 uppercase text-slate-600">{d.file_type}</td>
              <td className="px-3 py-2">
                {isActiveStatus(d.status) ? (
                  <div className="space-y-1">
                    <Badge value={d.status} />
                    <ProgressBar value={d.progress} label={`Progress for ${d.filename}`} />
                    {d.page_count !== null && (
                      <div className="text-xs text-slate-500">
                        {d.pages_done}/{d.page_count} pages
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Badge value={d.status} />
                    {d.status === "failed" && d.error && (
                      <div className="max-w-56 truncate text-xs text-red-700" title={d.error}>{d.error}</div>
                    )}
                  </div>
                )}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">{d.invoice_count}</td>
              <td className="px-3 py-2 text-right tabular-nums">
                {d.issue_count > 0 ? <span className="font-medium text-amber-700">{d.issue_count}</span> : 0}
              </td>
              <td className="whitespace-nowrap py-2 pl-3 text-slate-600">{formatDateTime(d.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
