"use client";

import { useState } from "react";
import { api, DOC_STATUSES, errorMessage, FILE_TYPES, isActiveStatus } from "@/lib/api";
import { useApi, useInterval } from "@/lib/useApi";
import { DocumentsTable } from "@/components/dashboard/DocumentsTable";
import { StatsCards } from "@/components/dashboard/StatsCards";
import { UploadZone } from "@/components/dashboard/UploadZone";
import { buttonClass, Card, Empty, ErrorBox, inputClass, Loading } from "@/components/ui";

const PAGE_SIZE = 25;

export default function DashboardPage() {
  const [status, setStatus] = useState("");
  const [fileType, setFileType] = useState("");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [bulkMsg, setBulkMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const stats = useApi("stats", api.stats);
  const anyActive =
    (stats.data?.by_status.queued ?? 0) + (stats.data?.by_status.processing ?? 0) > 0;

  const listKey = JSON.stringify({ status, fileType, query, offset });
  const docs = useApi(`docs:${listKey}`, () =>
    api.listDocuments({ status, file_type: fileType, q: query.trim(), limit: PAGE_SIZE, offset }),
  );
  const listActive = docs.data?.items.some((d) => isActiveStatus(d.status)) ?? false;
  const polling = anyActive || listActive;

  // Poll every 2s while anything is queued/processing; stops automatically when nothing is.
  useInterval(() => {
    stats.reload();
    docs.reload();
  }, polling ? 2000 : false);

  function refresh() {
    stats.reload();
    docs.reload();
  }

  async function reprocessFailed() {
    setBulkBusy(true);
    setBulkMsg(null);
    try {
      const ids = await api.reprocessFailed();
      setBulkMsg({ ok: true, text: ids.length ? `Re-queued ${ids.length} failed document(s).` : "No failed documents." });
      refresh();
    } catch (e) {
      setBulkMsg({ ok: false, text: errorMessage(e) });
    } finally {
      setBulkBusy(false);
    }
  }

  const failedCount = stats.data?.by_status.failed ?? 0;
  const total = docs.data?.total ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <p className="text-sm text-slate-500">Upload invoices, track processing and open documents for review.</p>
      </div>

      {stats.error && <ErrorBox message={stats.error} onRetry={stats.reload} />}
      <StatsCards stats={stats.data} />

      <Card title="Upload documents">
        <UploadZone onUploaded={refresh} />
      </Card>

      <Card
        title={
          <span className="flex items-center gap-2">
            Documents
            {polling && <span className="text-xs font-normal text-blue-600">· live updating</span>}
          </span>
        }
        actions={
          <>
            <button type="button" className={buttonClass("secondary", "sm")} onClick={refresh}>
              Refresh
            </button>
            <button
              type="button"
              className={buttonClass("danger", "sm")}
              onClick={reprocessFailed}
              disabled={bulkBusy || failedCount === 0}
              title={failedCount === 0 ? "No failed documents" : undefined}
            >
              {bulkBusy ? "Re-queuing…" : `Reprocess all failed${failedCount ? ` (${failedCount})` : ""}`}
            </button>
          </>
        }
      >
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="w-44">
            <label htmlFor="f-status" className="mb-1 block text-xs font-medium text-slate-600">Status</label>
            <select
              id="f-status"
              className={inputClass}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">All statuses</option>
              {DOC_STATUSES.map((s) => (
                <option key={s} value={s}>{s.replace("_", " ")}</option>
              ))}
            </select>
          </div>
          <div className="w-36">
            <label htmlFor="f-type" className="mb-1 block text-xs font-medium text-slate-600">File type</label>
            <select
              id="f-type"
              className={inputClass}
              value={fileType}
              onChange={(e) => {
                setFileType(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">All types</option>
              {FILE_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="w-60">
            <label htmlFor="f-q" className="mb-1 block text-xs font-medium text-slate-600">Filename contains</label>
            <input
              id="f-q"
              className={inputClass}
              value={query}
              placeholder="e.g. invoice_2024"
              onChange={(e) => {
                setQuery(e.target.value);
                setOffset(0);
              }}
            />
          </div>
        </div>

        {bulkMsg && (
          <div className="mb-3">
            {bulkMsg.ok ? (
              <div role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                {bulkMsg.text}
              </div>
            ) : (
              <ErrorBox message={bulkMsg.text} />
            )}
          </div>
        )}

        {docs.error && <ErrorBox message={docs.error} onRetry={docs.reload} />}
        {docs.loading && <Loading label="Loading documents…" />}
        {docs.data && docs.data.items.length === 0 && (
          <Empty>{status || fileType || query ? "No documents match these filters." : "No documents yet — upload some above."}</Empty>
        )}
        {docs.data && docs.data.items.length > 0 && (
          <>
            <DocumentsTable docs={docs.data.items} />
            <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
              <span>
                Showing {offset + 1}–{offset + docs.data.items.length} of {total}
              </span>
              <span className="flex gap-2">
                <button
                  type="button"
                  className={buttonClass("secondary", "sm")}
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className={buttonClass("secondary", "sm")}
                  disabled={offset + PAGE_SIZE >= total}
                  onClick={() => setOffset(offset + PAGE_SIZE)}
                >
                  Next
                </button>
              </span>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
