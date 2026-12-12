"use client";

import Link from "next/link";
import { useState } from "react";
import { api, errorMessage, isActiveStatus, type InvoiceOut } from "@/lib/api";
import { formatBytes, formatDateTime, formatMoney, formatMs, pageRange } from "@/lib/format";
import { useApi, useInterval } from "@/lib/useApi";
import { Badge, buttonClass, Card, Empty, ErrorBox, Loading, ProgressBar, Tabs } from "@/components/ui";
import { EventsTimeline } from "./EventsTimeline";
import { FileViewer } from "./FileViewer";
import { InvoiceEditor } from "./InvoiceEditor";

export function DocumentView({ id }: { id: string }) {
  const doc = useApi(`doc:${id}`, () => api.getDocument(id));
  const active = doc.data ? isActiveStatus(doc.data.status) : false;
  useInterval(doc.reload, active ? 2000 : false);

  // Results and pages are (re)loaded when processing finishes and after every reprocess, but not
  // when a correction only flips the document status (that would discard other unsaved edits).
  const [generation, setGeneration] = useState(0);
  const phase = doc.data ? (active ? "active" : `done:${doc.data.attempts}:${generation}`) : null;
  const results = useApi(phase && !active ? `results:${id}:${phase}` : null, () => api.getResults(id));
  const pages = useApi(phase && !active ? `pages:${id}:${phase}` : null, () => api.getPages(id));

  const [selected, setSelected] = useState<string | null>(null);
  const [savedInvoices, setSavedInvoices] = useState<Record<string, InvoiceOut>>({});
  const [reprocessing, setReprocessing] = useState(false);
  const [reprocessError, setReprocessError] = useState<string | null>(null);

  async function reprocess() {
    setReprocessing(true);
    setReprocessError(null);
    try {
      await api.reprocess(id);
      setSavedInvoices({});
      setGeneration((g) => g + 1);
      doc.reload();
    } catch (e) {
      setReprocessError(errorMessage(e));
    } finally {
      setReprocessing(false);
    }
  }

  if (doc.error && !doc.data) {
    return (
      <div className="space-y-4">
        <BackLink />
        <ErrorBox message={doc.error} onRetry={doc.reload} />
      </div>
    );
  }
  if (!doc.data) return <Loading label="Loading document…" />;

  const d = doc.data;
  const invoices = (results.data?.invoices ?? []).map((inv) => savedInvoices[inv.id] ?? inv);
  const current = invoices.find((i) => i.id === selected) ?? invoices[0];

  return (
    <div className="space-y-5">
      <BackLink />

      {/* Header */}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h1 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              <span className="truncate" title={d.filename}>{d.filename}</span>
              <Badge value={d.status} />
            </h1>
            <p className="text-xs text-slate-500">
              {d.file_type.toUpperCase()} · {formatBytes(d.size_bytes)} · uploaded {formatDateTime(d.created_at)}
              {d.page_count !== null && ` · ${d.page_count} page${d.page_count === 1 ? "" : "s"}`}
              {d.processing_ms !== null && ` · processed in ${formatMs(d.processing_ms)}`}
              {d.attempts > 1 && ` · ${d.attempts} attempts`}
            </p>
            {d.duplicate_of_id && (
              <p className="text-xs text-amber-700">
                Same file was uploaded before:{" "}
                <Link href={`/documents/${d.duplicate_of_id}`} className="underline">open original upload</Link>
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={buttonClass(d.status === "failed" ? "primary" : "secondary", "sm")}
              disabled={active || reprocessing}
              onClick={reprocess}
              title={active ? "Already processing" : "Run extraction again"}
            >
              {reprocessing ? "Re-queuing…" : "Reprocess"}
            </button>
          </div>
        </div>
        {active && (
          <div className="mt-3 max-w-md space-y-1">
            <ProgressBar value={d.progress} label="Processing progress" />
            <p className="text-xs text-slate-500">
              {d.status === "queued" ? "Waiting in queue…" : "Processing…"}
              {d.page_count !== null && ` ${d.pages_done}/${d.page_count} pages done`}
            </p>
          </div>
        )}
        {d.error && <div className="mt-3"><ErrorBox message={d.error} /></div>}
        {reprocessError && <div className="mt-3"><ErrorBox message={reprocessError} /></div>}
        {doc.error && <p className="mt-2 text-xs text-red-700">Refresh failed: {doc.error}</p>}
      </Card>

      {/* Two-column review */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card title="Document">
          <FileViewer doc={d} pages={pages.data} pagesLoading={active || pages.loading} pagesError={pages.error} />
        </Card>

        <Card title={`Extracted invoices${results.data ? ` (${invoices.length})` : ""}`}>
          {active ? (
            <Loading label="Extraction in progress — results appear when processing finishes." />
          ) : results.error ? (
            <ErrorBox message={results.error} onRetry={results.reload} />
          ) : results.loading ? (
            <Loading label="Loading results…" />
          ) : invoices.length === 0 ? (
            <Empty>{d.status === "failed" ? "Processing failed — no invoices were extracted." : "No invoices were found in this document."}</Empty>
          ) : (
            <div className="space-y-4">
              {invoices.length > 1 && (
                <Tabs<string>
                  label="Invoices"
                  value={current.id}
                  onChange={setSelected}
                  tabs={invoices.map((inv) => ({
                    id: inv.id,
                    label: (
                      <span className="flex flex-col items-start text-left leading-tight">
                        <span>
                          #{inv.invoice_index + 1} {inv.invoice_number ?? "(no number)"}
                          {inv.status === "needs_review" && <span className="ml-1 text-amber-600" aria-label="needs review">●</span>}
                        </span>
                        <span className="text-[11px] font-normal text-slate-500">
                          {pageRange(inv.page_start, inv.page_end, inv.sheet_name)} · {formatMoney(inv.total, inv.currency)}
                        </span>
                      </span>
                    ),
                  }))}
                />
              )}
              <InvoiceEditor
                key={`${current.id}:${phase}`}
                invoice={current}
                onSaved={(updated) => {
                  setSavedInvoices((s) => ({ ...s, [updated.id]: updated }));
                  doc.reload();
                }}
              />
            </div>
          )}
        </Card>
      </div>

      <Card title="Processing history">
        <EventsTimeline events={d.events} />
      </Card>
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/" className="text-sm text-blue-700 hover:underline">
      ← Back to dashboard
    </Link>
  );
}
