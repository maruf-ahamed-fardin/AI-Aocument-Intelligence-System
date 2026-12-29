"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  api,
  errorMessage,
  FILE_TYPES,
  isActiveStatus,
  type DocStatus,
  type DocumentList,
  type StatsOut,
} from "@/lib/api";
import { cx } from "@/lib/format";
import { useApi, useInterval } from "@/lib/useApi";
import { DocumentsTable } from "@/components/dashboard/DocumentsTable";
import { StatsCards } from "@/components/dashboard/StatsCards";
import { UploadZone } from "@/components/dashboard/UploadZone";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import {
  Alert,
  buttonClass,
  Card,
  EmptyState,
  ErrorBox,
  FilterTabs,
  inputClass,
  PageHeader,
  selectClass,
  SkeletonRows,
} from "@/components/ui";

const PAGE_SIZE = 25;
type StatusFilter = "" | DocStatus;

export function DocumentsDashboard({
  initialStats,
  initialDocs,
}: {
  initialStats?: StatsOut;
  initialDocs?: DocumentList;
}) {
  const { notify } = useToast();
  const [status, setStatus] = useState<StatusFilter>("");
  const [fileType, setFileType] = useState("");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [bulkMsg, setBulkMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [exporting, setExporting] = useState<"csv" | "xlsx" | null>(null);
  const [mobileUploadOpen, setMobileUploadOpen] = useState(false);

  // Debounce filename search by 200ms so typing stays snappy and avoids spamming the API.
  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 200);
    return () => clearTimeout(id);
  }, [query]);

  const stats = useApi("stats", api.stats, false, initialStats);
  const anyActive = (stats.data?.by_status.queued ?? 0) + (stats.data?.by_status.processing ?? 0) > 0;

  const isDefaultView = !status && !fileType && !debouncedQuery && offset === 0;
  const listKey = JSON.stringify({ status, fileType, query: debouncedQuery, offset });
  const docs = useApi(
    `docs:${listKey}`,
    () => api.listDocuments({ status, file_type: fileType, q: debouncedQuery, limit: PAGE_SIZE, offset }),
    false,
    isDefaultView ? initialDocs : undefined,
  );
  const listActive = docs.data?.items.some((d) => isActiveStatus(d.status)) ?? false;
  const polling = anyActive || listActive;

  // Poll every 2 s while anything is queued or processing; stops on its own when nothing is.
  useInterval(() => {
    stats.reload();
    docs.reload();
  }, polling ? 2000 : false);

  function refresh() {
    stats.reload();
    docs.reload();
  }

  function filterBy(next: StatusFilter) {
    setStatus(next);
    setOffset(0);
  }

  async function handleExport(format: "csv" | "xlsx") {
    setExporting(format);
    try {
      const { blob, filename } = await api.exportInvoices(format, {
        file_type: fileType || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.rel = "noopener";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify(`Exported ${filename}`, "success");
    } catch (e) {
      notify(errorMessage(e), "error");
    } finally {
      setExporting(null);
    }
  }

  async function reprocessFailed() {
    setBulkBusy(true);
    setBulkMsg(null);
    try {
      const ids = await api.reprocessFailed();
      const text = ids.length
        ? `${ids.length} failed document${ids.length === 1 ? " was" : "s were"} sent back to the queue.`
        : "There are no failed documents.";
      setBulkMsg({ ok: true, text });
      notify(text, "success");
      refresh();
    } catch (e) {
      const msg = errorMessage(e);
      setBulkMsg({ ok: false, text: msg });
      notify(msg, "error");
    } finally {
      setBulkBusy(false);
    }
  }

  const by = stats.data?.by_status ?? {};
  const failedCount = by.failed ?? 0;
  const reviewCount = stats.data?.invoices_needing_review ?? 0;
  const total = docs.data?.total ?? 0;
  const filtered = Boolean(status || fileType || debouncedQuery);

  const statusOptions: { id: StatusFilter; label: string; count?: number; dot?: string }[] = [
    { id: "", label: "All documents", count: stats.data?.documents },
    { id: "needs_review", label: "Needs review", count: by.needs_review ?? 0, dot: "bg-amber-500" },
    { id: "completed", label: "Completed", count: by.completed ?? 0, dot: "bg-emerald-500" },
    { id: "processing", label: "Processing", count: by.processing ?? 0, dot: "bg-tide-500" },
    { id: "queued", label: "Queued", count: by.queued ?? 0, dot: "bg-ink-300" },
    { id: "failed", label: "Failed", count: failedCount, dot: "bg-red-500" },
  ];

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Workspace"
        title="Documents"
        description="Upload invoices in any format. Each one is read, checked against its own numbers, and sent to you only when something needs a person."
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <Link href="/dashboard" className={buttonClass("secondary", "sm")}>
              <Icon name="barChart" size={15} />
              <span>Dashboard</span>
            </Link>
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              disabled={exporting !== null}
              onClick={() => void handleExport("csv")}
            >
              <Icon name="download" size={15} />
              <span>{exporting === "csv" ? "Exporting…" : "CSV"}</span>
            </button>
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              disabled={exporting !== null}
              onClick={() => void handleExport("xlsx")}
            >
              <Icon name="fileSpreadsheet" size={15} />
              <span>{exporting === "xlsx" ? "Exporting…" : "Excel"}</span>
            </button>
            {failedCount > 0 && (
              <button type="button" className={buttonClass("danger", "sm")} onClick={reprocessFailed} disabled={bulkBusy}>
                <Icon name="refresh" size={15} />
                {bulkBusy ? "Re-queuing…" : `Retry ${failedCount} failed`}
              </button>
            )}
            <button type="button" className={buttonClass("secondary", "sm")} onClick={refresh} aria-label="Refresh">
              <Icon name="refresh" size={15} />
              <span>Refresh</span>
            </button>
          </div>
        }
      />

      {stats.error && <ErrorBox message={stats.error} onRetry={stats.reload} />}
      {bulkMsg && (bulkMsg.ok ? <Alert tone="success">{bulkMsg.text}</Alert> : <ErrorBox message={bulkMsg.text} />)}

      {reviewCount > 0 && status !== "needs_review" && (
        <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-amber-200 bg-gradient-to-r from-amber-50 to-white p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
          <div className="flex items-center gap-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-500 text-white shadow-sm">
              <Icon name="pencil" size={19} />
            </span>
            <div className="min-w-0">
              <p className="font-display font-semibold text-ink-900">
                {reviewCount} invoice{reviewCount === 1 ? " is" : "s are"} waiting for your review
              </p>
              <p className="text-sm text-ink-500">A number didn&apos;t add up, a field was missing, or the AI wasn&apos;t sure.</p>
            </div>
          </div>
          <button type="button" className={cx(buttonClass("primary"), "w-full sm:w-auto")} onClick={() => filterBy("needs_review")}>
            Review now <Icon name="arrowRight" size={16} />
          </button>
        </div>
      )}

      <StatsCards stats={stats.data} />

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
        <div id="upload" className="scroll-mt-20 xl:sticky xl:top-8">
          {(stats.data?.documents ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => setMobileUploadOpen((o) => !o)}
              aria-expanded={mobileUploadOpen}
              className={cx(
                buttonClass("secondary"),
                "mb-3 flex w-full items-center justify-between xl:hidden",
              )}
            >
              <span className="flex items-center gap-2">
                <Icon name="upload" size={16} />
                {mobileUploadOpen ? "Hide upload panel" : "Upload invoices"}
              </span>
              <Icon name={mobileUploadOpen ? "chevronUp" : "chevronDown"} size={16} />
            </button>
          )}
          <div className={(stats.data?.documents ?? 0) > 0 && !mobileUploadOpen ? "hidden xl:block" : "block"}>
            <Card title="Upload" description="Processing starts as soon as files arrive.">
              <UploadZone onUploaded={refresh} />
            </Card>
          </div>
        </div>

        <Card
          flush
          title={
            <span className="flex items-center gap-2">
              All documents
              {polling && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-ember-50 px-2 py-0.5 text-xs font-semibold text-ember-700">
                  <span aria-hidden className="live-dot h-1.5 w-1.5 rounded-full bg-ember-500" /> Live
                </span>
              )}
            </span>
          }
          description={docs.data ? `${total} document${total === 1 ? "" : "s"}${filtered ? " match these filters" : ""}` : undefined}
        >
          <div className="border-b border-line px-3">
            <FilterTabs<StatusFilter> label="Filter by status" value={status} onChange={filterBy} options={statusOptions} />
          </div>
          <div className="flex flex-col gap-2 border-b border-line bg-paper/50 px-3.5 py-3 sm:flex-row sm:items-center sm:px-5">
            <div className="relative flex-1 sm:max-w-xs">
              <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
              <input
                aria-label="Filter by file name"
                className={`${inputClass} h-10 bg-white pl-9 sm:h-9`}
                value={query}
                maxLength={200}
                placeholder="Search file names…"
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOffset(0);
                }}
              />
            </div>
            <select
              aria-label="Filter by file type"
              className={`${selectClass} h-10 sm:h-9 sm:w-36`}
              value={fileType}
              onChange={(e) => {
                setFileType(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">All file types</option>
              {FILE_TYPES.map((t) => (
                <option key={t} value={t}>{t === "image" ? "Images" : t.toUpperCase()}</option>
              ))}
            </select>
            {filtered && (
              <button
                type="button"
                className={buttonClass("ghost", "sm")}
                onClick={() => {
                  setStatus("");
                  setFileType("");
                  setQuery("");
                  setDebouncedQuery("");
                  setOffset(0);
                }}
              >
                <Icon name="x" size={14} /> Clear
              </button>
            )}
            <span className="num text-xs text-ink-400 sm:ml-auto">
              {docs.data ? `${total} ${total === 1 ? "result" : "results"}` : ""}
            </span>
          </div>

          {docs.error && <div className="p-5"><ErrorBox message={docs.error} onRetry={docs.reload} /></div>}
          {docs.loading && <SkeletonRows rows={5} />}
          {docs.data && docs.data.items.length === 0 && (
            filtered ? (
              <EmptyState
                icon="search"
                title="Nothing matches these filters"
                action={
                  <button
                    type="button"
                    className={buttonClass("secondary", "sm")}
                    onClick={() => {
                      setStatus("");
                      setFileType("");
                      setQuery("");
                      setDebouncedQuery("");
                      setOffset(0);
                    }}
                  >
                    Clear filters
                  </button>
                }
              >
                Try another status or file type.
              </EmptyState>
            ) : (
              <EmptyState icon="inbox" title="No documents yet">
                Drop your first invoice into the upload panel. PDFs, phone photos, scans and spreadsheets all work.
              </EmptyState>
            )
          )}
          {docs.data && docs.data.items.length > 0 && (
            <>
              <DocumentsTable
                docs={docs.data.items}
                onChanged={() => {
                  docs.reload();
                  stats.reload();
                }}
              />
              {total > PAGE_SIZE && (
                <div className="flex flex-col items-center gap-2.5 border-t border-line px-4 py-3 text-xs text-ink-500 sm:flex-row sm:justify-between sm:px-5">
                  <span className="num">
                    {offset + 1}–{offset + docs.data.items.length} of {total}
                  </span>
                  <span className="flex gap-2">
                    <button
                      type="button"
                      className={buttonClass("secondary", "sm")}
                      disabled={offset === 0}
                      onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                    >
                      <Icon name="arrowLeft" size={14} /> Previous
                    </button>
                    <button
                      type="button"
                      className={buttonClass("secondary", "sm")}
                      disabled={offset + PAGE_SIZE >= total}
                      onClick={() => setOffset(offset + PAGE_SIZE)}
                    >
                      Next <Icon name="arrowRight" size={14} />
                    </button>
                  </span>
                </div>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
