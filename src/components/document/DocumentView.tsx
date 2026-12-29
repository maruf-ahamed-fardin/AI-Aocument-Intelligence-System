"use client";

import Link from "next/link";
import { useState } from "react";
import { api, errorMessage, isActiveStatus, type DocRole, type InvoiceOut } from "@/lib/api";
import { cx, formatBytes, formatDateTime, formatMs, pageRange, plural } from "@/lib/format";
import { useApi, useInterval } from "@/lib/useApi";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { Alert, Badge, buttonClass, Card, EmptyState, ErrorBox, FileTypeIcon, Loading, Money, ProgressBar } from "@/components/ui";
import { EventsTimeline } from "./EventsTimeline";
import { DownloadButton, FileViewer } from "./FileViewer";
import { InvoiceEditor } from "./InvoiceEditor";

function Breadcrumb({ name }: { name?: string }) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-ink-400">
      <Link href="/" className="inline-flex items-center gap-1.5 font-medium text-ink-500 hover:text-ember-700">
        <Icon name="arrowLeft" size={15} /> Documents
      </Link>
      {name && (
        <>
          <Icon name="chevronRight" size={14} />
          <span className="max-w-[40ch] truncate text-ink-700" aria-current="page">{name}</span>
        </>
      )}
    </nav>
  );
}

function InvoicePicker({ invoices, current, onPick }: { invoices: InvoiceOut[]; current: string; onPick: (id: string) => void }) {
  return (
    <div role="tablist" aria-label="Invoices in this document" className="scrollbar-thin -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {invoices.map((inv) => {
        const active = inv.id === current;
        return (
          <button
            key={inv.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onPick(inv.id)}
            className={cx(
              "min-w-44 shrink-0 rounded-lg border px-3.5 py-2.5 text-left transition-all",
              active ? "border-ember-400 bg-ember-50/60 ring-2 ring-ember-500/15" : "border-line bg-white hover:border-ink-300",
            )}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-semibold text-ink-900">{inv.invoice_number ?? "No number"}</span>
              <span
                aria-label={inv.status === "needs_review" ? "needs review" : inv.status}
                className={cx("h-2 w-2 shrink-0 rounded-full", inv.status === "needs_review" ? "bg-amber-500" : inv.status === "approved" ? "bg-ink-900" : "bg-emerald-500")}
              />
            </span>
            <span className="mt-0.5 flex items-center justify-between gap-2 text-xs text-ink-400">
              <span>{pageRange(inv.page_start, inv.page_end, inv.sheet_name) || `#${inv.invoice_index + 1}`}</span>
              <Money amount={inv.total} currency={inv.currency} className="font-medium text-ink-600" />
            </span>
          </button>
        );
      })}
    </div>
  );
}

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

  const { notify } = useToast();
  const [selected, setSelected] = useState<string | null>(null);
  const [editorDirty, setEditorDirty] = useState(false);
  const [savedInvoices, setSavedInvoices] = useState<Record<string, InvoiceOut>>({});
  const [reprocessing, setReprocessing] = useState(false);
  const [roleBusy, setRoleBusy] = useState(false);
  const [reprocessError, setReprocessError] = useState<string | null>(null);

  async function updateRole(nextRole: DocRole) {
    setRoleBusy(true);
    try {
      await api.setDocumentRole(id, nextRole);
      doc.reload();
      notify(`Tagged as ${nextRole === "purchase_order" ? "Purchase Order" : nextRole === "receipt" ? "Delivery Receipt" : "Invoice"}.`, "success");
    } catch (e) {
      notify(errorMessage(e), "error");
    } finally {
      setRoleBusy(false);
    }
  }

  async function reprocess() {
    setReprocessing(true);
    setReprocessError(null);
    try {
      await api.reprocess(id);
      setSavedInvoices({});
      setEditorDirty(false);
      setGeneration((g) => g + 1);
      doc.reload();
      notify("Document sent back to the queue for reprocessing.", "success");
    } catch (e) {
      const msg = errorMessage(e);
      setReprocessError(msg);
      notify(msg, "error");
    } finally {
      setReprocessing(false);
    }
  }

  if (doc.error && !doc.data) {
    return (
      <div className="space-y-5">
        <Breadcrumb />
        <ErrorBox message={doc.error} onRetry={doc.reload} />
      </div>
    );
  }
  if (!doc.data) {
    return (
      <div className="space-y-5">
        <Breadcrumb />
        <Loading label="Loading document…" />
      </div>
    );
  }

  const d = doc.data;
  const invoices = (results.data?.invoices ?? []).map((inv) => savedInvoices[inv.id] ?? inv);
  const current = invoices.find((i) => i.id === selected) ?? invoices[0];
  const nextReview = current
    ? invoices.find((i) => i.id !== current.id && i.status === "needs_review")
    : undefined;
  const unit = ["xlsx", "xls", "csv"].includes(d.file_type) ? "sheet" : "page";
  const reviewCount = invoices.filter((i) => i.status === "needs_review").length;

  function pickInvoice(nextId: string) {
    if (nextId === current?.id) return;
    if (editorDirty && !window.confirm("You have unsaved changes on this invoice. Discard them and switch?")) {
      return;
    }
    setEditorDirty(false);
    setSelected(nextId);
  }

  return (
    <div className="space-y-6">
      <Breadcrumb name={d.filename} />

      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-3 sm:gap-4">
          <FileTypeIcon type={d.file_type} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="min-w-0 break-all text-xl font-bold text-ink-900 sm:truncate sm:break-normal sm:text-2xl" title={d.filename}>{d.filename}</h1>
              <Badge value={d.status} live={active} />
            </div>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-500">
              <span>{d.file_type.toUpperCase()}</span>
              <span aria-hidden className="text-ink-300">·</span>
              <span>{formatBytes(d.size_bytes)}</span>
              {d.page_count !== null && (
                <>
                  <span aria-hidden className="text-ink-300">·</span>
                  <span>{plural(d.page_count, unit)}</span>
                </>
              )}
              <span aria-hidden className="text-ink-300">·</span>
              <span>Uploaded {formatDateTime(d.created_at)}</span>
              {d.processing_ms !== null && (
                <>
                  <span aria-hidden className="text-ink-300">·</span>
                  <span>Read in {formatMs(d.processing_ms)}</span>
                </>
              )}
              {d.attempts > 1 && (
                <>
                  <span aria-hidden className="text-ink-300">·</span>
                  <span>{d.attempts} attempts</span>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <label htmlFor="doc-role-select" className="sr-only">Document type for 3-way match</label>
          <select
            id="doc-role-select"
            value={d.doc_role ?? "invoice"}
            disabled={roleBusy}
            onChange={(e) => void updateRole(e.target.value as DocRole)}
            title="Document role used in 3-Way Matching"
            className="select-chevron h-10 w-full cursor-pointer rounded-lg border border-line-strong bg-white px-3 text-sm font-medium text-ink-800 shadow-sm transition hover:border-ink-300 disabled:opacity-60 sm:w-auto"
          >
            <option value="invoice">Role: Invoice</option>
            <option value="purchase_order">Role: Purchase Order</option>
            <option value="receipt">Role: Delivery Receipt</option>
          </select>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
            <DownloadButton doc={d} />
            <button
              type="button"
              className={cx(buttonClass(d.status === "failed" ? "primary" : "secondary"), "w-full sm:w-auto")}
              disabled={active || reprocessing}
              onClick={reprocess}
              title={active ? "Already processing" : "Read the document again from the start"}
            >
              <Icon name="refresh" size={16} />
              {reprocessing ? "Re-queuing…" : "Reprocess"}
            </button>
          </div>
        </div>
      </header>

      {active && (
        <div className="rounded-lg border border-tide-200 bg-tide-50/60 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink-800">
              <span aria-hidden className="live-dot h-2 w-2 rounded-full bg-ember-500" />
              {d.status === "queued" ? "Waiting for a free worker…" : "Reading the document…"}
            </p>
            {d.page_count !== null && (
              <span className="num text-sm text-ink-500">{d.pages_done} of {plural(d.page_count, unit)} done</span>
            )}
          </div>
          <ProgressBar value={d.progress} label="Processing progress" className="mt-3 max-w-xl" />
        </div>
      )}
      {d.error && <Alert tone="danger" title="Processing failed">{d.error}</Alert>}
      {reprocessError && <ErrorBox message={reprocessError} />}
      {d.duplicate_of_id && (
        <Alert tone="info" title="This exact file was uploaded before">
          <Link href={`/documents/${d.duplicate_of_id}`} className="font-semibold underline underline-offset-2">Open the earlier upload</Link>
        </Alert>
      )}
      {doc.error && <p className="text-xs text-red-700">Could not refresh: {doc.error}</p>}

      {/* Review workspace: the original next to what was extracted from it */}
      <div className="grid grid-cols-1 items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] xl:grid-cols-2">
        <Card className="xl:sticky xl:top-6">
          <FileViewer doc={d} pages={pages.data} pagesLoading={active || pages.loading} pagesError={pages.error} />
        </Card>

        <Card
          title={results.data ? `${plural(invoices.length, "invoice")} found` : "Extracted invoices"}
          description={reviewCount ? `${reviewCount} need${reviewCount === 1 ? "s" : ""} review` : results.data && invoices.length ? "Check, correct and approve" : undefined}
        >
          {active ? (
            <EmptyState icon="clock" compact title="Still reading">Fields appear here as soon as processing finishes.</EmptyState>
          ) : results.error ? (
            <ErrorBox message={results.error} onRetry={results.reload} />
          ) : results.loading ? (
            <Loading label="Loading results…" />
          ) : invoices.length === 0 || !current ? (
            <EmptyState icon={d.status === "failed" ? "alert" : "file"} compact title={d.status === "failed" ? "Nothing was extracted" : "No invoices found"}>
              {d.status === "failed"
                ? "The file couldn't be processed. Fix the cause above and reprocess."
                : "The document was read, but nothing in it looked like an invoice."}
            </EmptyState>
          ) : (
            <div className="space-y-6">
              {invoices.length > 1 && <InvoicePicker invoices={invoices} current={current.id} onPick={pickInvoice} />}
              <InvoiceEditor
                key={`${current.id}:${phase}`}
                invoice={current}
                onDirtyChange={setEditorDirty}
                hasNextReview={Boolean(nextReview)}
                onSaved={(updated) => {
                  setSavedInvoices((s) => ({ ...s, [updated.id]: updated }));
                  setEditorDirty(false);
                  doc.reload();
                }}
                onSavedAndNext={(updated) => {
                  setSavedInvoices((s) => ({ ...s, [updated.id]: updated }));
                  setEditorDirty(false);
                  doc.reload();
                  if (nextReview) setSelected(nextReview.id);
                }}
              />
            </div>
          )}
        </Card>
      </div>

      <details className="group rounded-lg border border-line bg-white shadow-[var(--shadow-card)]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-4">
          <span>
            <span className="block font-display text-[0.95rem] font-semibold text-ink-900">Processing log</span>
            <span className="block text-xs text-ink-500">Every step this document went through, with timings and retries</span>
          </span>
          <Icon name="chevronDown" size={18} className="text-ink-400 transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-line px-5 py-5">
          <EventsTimeline events={d.events} />
        </div>
      </details>
    </div>
  );
}
