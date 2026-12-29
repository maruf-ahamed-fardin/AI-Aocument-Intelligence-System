"use client";

import { useEffect, useState } from "react";
import { api, errorMessage, type DocumentOut, type PageOut } from "@/lib/api";
import { cx } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { buttonClass, Chip, EmptyState, ErrorBox, Loading, Tabs } from "@/components/ui";

type Tab = "original" | "text";

/** Whether the browser can render the original file inline. */
function viewerKind(doc: DocumentOut): "pdf" | "image" | "none" {
  if (doc.file_type === "pdf") return "pdf";
  if (doc.file_type === "image" && /^image\/(png|jpe?g|gif|webp)$/i.test(doc.mime_type)) return "image";
  return "none"; // TIFF and spreadsheets: show extracted text instead
}

const VIEW_HEIGHT = "h-[56vh] min-h-[380px] sm:h-[min(84vh,960px)] sm:min-h-[560px]";

type PdfViewMode = "fit" | "width" | "toolbar";

const PDF_VIEW_HASH: Record<PdfViewMode, string> = {
  fit: "#toolbar=0&navpanes=0&view=Fit",
  width: "#toolbar=0&navpanes=0&view=FitH",
  toolbar: "#toolbar=1&navpanes=0&view=FitH",
};

function OriginalFile({ doc }: { doc: DocumentOut }) {
  const kind = viewerKind(doc);
  const [state, setState] = useState<{ id: string; url?: string; error?: string } | null>(null);
  const [pdfView, setPdfView] = useState<PdfViewMode>("fit");
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);

  // Fetched as a blob (so the X-API-Key header can be sent) and shown from a local object URL.
  useEffect(() => {
    if (kind === "none") return;
    const ctrl = new AbortController();
    let url: string | undefined;
    api.getFileBlob(doc.id, ctrl.signal).then(
      (blob) => {
        url = URL.createObjectURL(blob);
        setState({ id: doc.id, url });
      },
      (e: unknown) => {
        if (!ctrl.signal.aborted) setState({ id: doc.id, error: errorMessage(e) });
      },
    );
    return () => {
      ctrl.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [doc.id, kind]);

  if (kind === "none") return null;
  const current = state?.id === doc.id ? state : null;
  if (current?.error) return <ErrorBox message={`The original file could not be loaded: ${current.error}`} />;
  if (!current?.url) {
    return (
      <div className={cx("grid place-items-center rounded-xl bg-ink-50", VIEW_HEIGHT)}>
        <Loading label="Loading the original…" />
      </div>
    );
  }
  if (kind === "pdf") {
    return (
      <div className="space-y-2.5">
        <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-ink-50/60 px-2.5 py-1.5 text-xs">
          <div className="flex items-center gap-1" role="group" aria-label="PDF view mode">
            {(
              [
                { id: "fit", label: "Fit page" },
                { id: "width", label: "Fit width" },
                { id: "toolbar", label: "PDF tools" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPdfView(opt.id)}
                className={cx(
                  "rounded-md px-2 py-1 font-medium transition-colors sm:px-2.5",
                  pdfView === opt.id
                    ? "bg-white text-ink-900 shadow-sm ring-1 ring-line"
                    : "text-ink-600 hover:bg-white/70 hover:text-ink-900",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => window.open(current.url, "_blank", "noopener,noreferrer")}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 font-medium text-ink-600 transition-colors hover:bg-white hover:text-ink-900"
            title="Open PDF in a new tab"
          >
            <Icon name="external" size={13} />
            <span className="sm:hidden">Full screen</span>
            <span className="max-sm:hidden">Open full screen</span>
          </button>
        </div>
        <iframe
          key={`${doc.id}-${pdfView}`}
          src={`${current.url}${PDF_VIEW_HASH[pdfView]}`}
          title={`Original document: ${doc.filename}`}
          className={cx("w-full rounded-xl border border-line bg-white", VIEW_HEIGHT)}
        />
      </div>
    );
  }
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-ink-50/60 px-2.5 py-1.5 text-xs">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(50, z - 25))}
            disabled={zoom <= 50}
            aria-label="Zoom out"
            className="grid h-7 w-7 place-items-center rounded-md text-ink-600 transition-colors hover:bg-white hover:text-ink-900 disabled:opacity-40"
          >
            <Icon name="zoomOut" size={15} />
          </button>
          <span className="num w-11 text-center font-semibold text-ink-700">{zoom}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(250, z + 25))}
            disabled={zoom >= 250}
            aria-label="Zoom in"
            className="grid h-7 w-7 place-items-center rounded-md text-ink-600 transition-colors hover:bg-white hover:text-ink-900 disabled:opacity-40"
          >
            <Icon name="zoomIn" size={15} />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(100);
              setRotation(0);
            }}
            className="ml-1 rounded-md px-2 py-1 font-medium text-ink-600 transition-colors hover:bg-white hover:text-ink-900"
          >
            Reset
          </button>
        </div>
        <button
          type="button"
          onClick={() => setRotation((r) => (r + 90) % 360)}
          aria-label="Rotate image 90 degrees clockwise"
          className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 font-medium text-ink-600 transition-colors hover:bg-white hover:text-ink-900"
        >
          <Icon name="rotateCw" size={14} />
          Rotate
        </button>
      </div>
      <div className={cx("scrollbar-thin overflow-auto rounded-xl border border-line bg-[repeating-conic-gradient(var(--color-ink-50)_0_25%,white_0_50%)] bg-[length:16px_16px] p-3", VIEW_HEIGHT)}>
        {/* Object URLs of user uploads are not suitable for next/image optimisation. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={current.url}
          alt={`Original document: ${doc.filename}`}
          style={{
            width: `${zoom}%`,
            maxWidth: zoom > 100 ? "none" : "100%",
            transform: rotation ? `rotate(${rotation}deg)` : undefined,
            transformOrigin: "center center",
          }}
          className="mx-auto h-auto rounded-md shadow-[var(--shadow-raised)] transition-transform duration-200"
        />
      </div>
    </div>
  );
}

/** Downloads through fetch (not a plain link) so the X-API-Key header is sent when auth is on. */
export function DownloadButton({ doc, className }: { doc: DocumentOut; className?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setError(null);
    setBusy(true);
    try {
      const blob = await api.getFileBlob(doc.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.filename;
      a.rel = "noopener";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex flex-col items-stretch sm:items-end">
      <button type="button" onClick={download} disabled={busy} className={className ?? `${buttonClass("secondary")} w-full sm:w-auto`}>
        <Icon name="download" size={16} />
        {busy ? "Preparing…" : "Download"}
      </button>
      {error && <span className="mt-1 text-xs text-red-700">{error}</span>}
    </span>
  );
}

const METHOD_LABEL: Record<string, string> = {
  text: "Digital text",
  ocr: "OCR (Tesseract)",
  vision: "AI vision",
  spreadsheet: "Spreadsheet",
  failed: "Could not read",
};

export function PagesText({ pages, loading, error }: { pages: PageOut[] | undefined; loading: boolean; error?: string }) {
  if (error) return <ErrorBox message={error} />;
  if (loading) return <Loading label="Loading the extracted text…" />;
  if (!pages || pages.length === 0) return <EmptyState icon="file" compact title="No text yet">Text appears here once the document has been read.</EmptyState>;
  return (
    <div className={cx("scrollbar-thin space-y-3 overflow-y-auto pr-1", VIEW_HEIGHT)}>
      {pages.map((p) => {
        const conf = p.ocr_confidence === null ? null : Math.round(p.ocr_confidence <= 1 ? p.ocr_confidence * 100 : p.ocr_confidence);
        return (
          <article id={`page-${p.page_number}`} key={`${p.page_number}-${p.sheet_name ?? ""}`} className="scroll-mt-4 overflow-hidden rounded-xl border border-line">
            <header className="flex flex-wrap items-center gap-2 border-b border-line bg-ink-50/60 px-3.5 py-2 text-xs">
              <span className="font-semibold text-ink-800">{p.sheet_name ? `Sheet “${p.sheet_name}”` : `Page ${p.page_number}`}</span>
              <Chip className={p.method === "failed" ? "bg-red-50 text-red-700 ring-red-100" : undefined}>{METHOD_LABEL[p.method] ?? p.method}</Chip>
              {conf !== null && (
                <span className="ml-auto text-ink-500" title="Average OCR word confidence">
                  {conf}% OCR confidence
                </span>
              )}
            </header>
            <pre className="scrollbar-thin max-h-[28rem] overflow-auto whitespace-pre-wrap break-words bg-white p-4 font-mono text-[12px] leading-relaxed text-ink-700">
              {p.text || "(this page has no text)"}
            </pre>
          </article>
        );
      })}
    </div>
  );
}

export function FileViewer({ doc, pages, pagesLoading, pagesError }: {
  doc: DocumentOut;
  pages: PageOut[] | undefined;
  pagesLoading: boolean;
  pagesError?: string;
}) {
  const kind = viewerKind(doc);
  const [tab, setTab] = useState<Tab>("original");
  const isTiff = doc.file_type === "image" && kind === "none";
  const isSheet = ["xlsx", "xls", "csv"].includes(doc.file_type);

  return (
    <div className="space-y-4">
      <Tabs<Tab>
        label="Document view"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "original", label: isSheet ? "Sheets" : "Original" },
          { id: "text", label: `What the system read${pages ? ` · ${pages.length}` : ""}` },
        ]}
      />
      {tab === "original" && kind === "none" ? (
        <div className="space-y-3">
          <p className="flex items-start gap-2 rounded-xl bg-tide-50 px-3.5 py-2.5 text-xs text-tide-700">
            <Icon name="info" size={16} className="mt-px shrink-0" />
            {isTiff
              ? "Browsers can't display TIFF images, so the text read from each page is shown instead. Use Download to see the original."
              : isSheet
                ? "Spreadsheet contents, sheet by sheet, exactly as they were read."
                : "This file type can't be previewed; showing the text that was read from it."}
          </p>
          <PagesText pages={pages} loading={pagesLoading} error={pagesError} />
        </div>
      ) : tab === "original" ? (
        <OriginalFile doc={doc} />
      ) : (
        <PagesText pages={pages} loading={pagesLoading} error={pagesError} />
      )}
    </div>
  );
}
