"use client";

import { useEffect, useState } from "react";
import { api, errorMessage, type DocumentOut, type PageOut } from "@/lib/api";
import { Badge, Empty, ErrorBox, Loading, Tabs } from "@/components/ui";

type Tab = "original" | "text";

/** Whether the browser can render the original file inline. */
function viewerKind(doc: DocumentOut): "pdf" | "image" | "none" {
  if (doc.file_type === "pdf") return "pdf";
  if (doc.file_type === "image" && /^image\/(png|jpe?g|gif|webp)$/i.test(doc.mime_type)) return "image";
  return "none"; // TIFF and spreadsheets: show extracted text instead
}

function OriginalFile({ doc }: { doc: DocumentOut }) {
  const kind = viewerKind(doc);
  const [state, setState] = useState<{ id: string; url?: string; error?: string } | null>(null);

  // Fetch as a blob (so the X-API-Key header can be sent) and show it from an object URL.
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
  if (current?.error) return <ErrorBox message={`Could not load the original file: ${current.error}`} />;
  if (!current?.url) return <Loading label="Loading original file…" />;
  if (kind === "pdf") {
    return (
      <iframe
        src={current.url}
        title={`Original document: ${doc.filename}`}
        className="h-[75vh] w-full rounded-md border border-slate-200 bg-slate-100"
      />
    );
  }
  return (
    // Object URLs of user uploads are not suitable for next/image optimisation.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={current.url}
      alt={`Original document: ${doc.filename}`}
      className="max-h-[75vh] w-full rounded-md border border-slate-200 bg-slate-100 object-contain"
    />
  );
}

/** Downloads through fetch (not a plain link) so the X-API-Key header is sent when auth is on. */
function DownloadButton({ doc }: { doc: DocumentOut }) {
  const [error, setError] = useState<string | null>(null);
  const download = async () => {
    setError(null);
    try {
      const blob = await api.getFileBlob(doc.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e: unknown) {
      setError(errorMessage(e));
    }
  };
  return (
    <>
      <button type="button" onClick={download} className="text-blue-700 underline">
        Download original
      </button>
      {error && <span className="ml-2 text-red-700">({error})</span>}
    </>
  );
}

export function PagesText({ pages, loading, error }: { pages: PageOut[] | undefined; loading: boolean; error?: string }) {
  if (error) return <ErrorBox message={error} />;
  if (loading) return <Loading label="Loading extracted text…" />;
  if (!pages || pages.length === 0) return <Empty>No extracted text yet.</Empty>;
  return (
    <div className="max-h-[75vh] space-y-3 overflow-y-auto pr-1">
      {pages.map((p) => (
        <article key={`${p.page_number}-${p.sheet_name ?? ""}`} className="rounded-md border border-slate-200">
          <header className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">
              {p.sheet_name ? `Sheet "${p.sheet_name}"` : `Page ${p.page_number}`}
            </span>
            <Badge value={p.method === "failed" ? "failed" : "info"} label={p.method} />
            {p.ocr_confidence !== null && (
              <span title="Mean Tesseract word confidence">
                OCR confidence {Math.round(p.ocr_confidence <= 1 ? p.ocr_confidence * 100 : p.ocr_confidence)}%
              </span>
            )}
          </header>
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words p-3 font-mono text-xs leading-relaxed text-slate-800">
            {p.text || "(empty)"}
          </pre>
        </article>
      ))}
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
    <div className="space-y-3">
      <Tabs<Tab>
        label="Document view"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "original", label: "Original" },
          { id: "text", label: `Extracted text${pages ? ` (${pages.length})` : ""}` },
        ]}
      />
      {tab === "original" ? (
        kind === "none" ? (
          <div className="space-y-3">
            <p className="rounded-md bg-slate-100 px-3 py-2 text-xs text-slate-600">
              {isTiff
                ? "TIFF images cannot be displayed by browsers — showing the OCR text instead."
                : isSheet
                  ? "Spreadsheet contents as extracted per sheet."
                  : "This file type cannot be previewed — showing the extracted text."}{" "}
              <DownloadButton doc={doc} />
            </p>
            <PagesText pages={pages} loading={pagesLoading} error={pagesError} />
          </div>
        ) : (
          <OriginalFile doc={doc} />
        )
      ) : (
        <PagesText pages={pages} loading={pagesLoading} error={pagesError} />
      )}
    </div>
  );
}
