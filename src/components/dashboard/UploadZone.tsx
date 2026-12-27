"use client";

import Link from "next/link";
import { useRef, useState, type DragEvent } from "react";
import { api, errorMessage, type UploadResult } from "@/lib/api";
import { cx, formatBytes } from "@/lib/format";
import { ACCEPT_ATTR, checkFiles, MAX_FILE_MB, MAX_FILES, type LocalRejection } from "@/lib/upload";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { ErrorBox, ProgressBar, Spinner } from "@/components/ui";

const FORMATS = ["PDF", "JPG", "PNG", "TIFF", "XLSX", "XLS", "CSV"];

interface Outcome {
  server: UploadResult[];
  local: LocalRejection[];
}

export function UploadZone({ onUploaded }: { onUploaded: () => void }) {
  const { notify } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [sending, setSending] = useState<{ count: number; bytes: number; pct: number } | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(files: File[]) {
    if (!files.length || sending) return;
    const { accepted, rejected } = checkFiles(files);
    setError(null);
    setOutcome(null);
    if (!accepted.length) {
      setOutcome({ server: [], local: rejected });
      notify(`${rejected.length} file${rejected.length === 1 ? "" : "s"} could not be uploaded.`, "error");
      return;
    }
    setSending({ count: accepted.length, bytes: accepted.reduce((n, f) => n + f.size, 0), pct: 0 });
    try {
      const res = await api.uploadDocumentsWithProgress(accepted, (pct) => {
        setSending((cur) => (cur ? { ...cur, pct } : cur));
      });
      setOutcome({ server: res, local: rejected });
      const queued = res.filter((r) => r.accepted).length;
      const failed = res.filter((r) => !r.accepted).length + rejected.length;
      if (queued > 0) {
        onUploaded();
        notify(
          failed > 0
            ? `${queued} queued, ${failed} rejected.`
            : `${queued} file${queued === 1 ? "" : "s"} queued for processing.`,
          failed > 0 ? "info" : "success",
        );
      } else if (failed > 0) {
        notify(`${failed} file${failed === 1 ? "" : "s"} rejected.`, "error");
      }
    } catch (e) {
      const msg = errorMessage(e);
      setError(msg);
      notify(msg, "error");
      if (rejected.length) setOutcome({ server: [], local: rejected });
    } finally {
      setSending(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragging(false);
    void upload(Array.from(e.dataTransfer.files));
  }

  const acceptedCount = outcome?.server.filter((r) => r.accepted).length ?? 0;
  const rejectedCount = (outcome?.server.filter((r) => !r.accepted).length ?? 0) + (outcome?.local.length ?? 0);

  return (
    <div className="space-y-4">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          if (!dragging) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        aria-busy={sending !== null}
        className={cx(
          "group relative flex cursor-pointer flex-col items-center rounded-2xl border-[1.5px] border-dashed px-5 py-9 text-center transition-all",
          "has-[:focus-visible]:border-ember-500 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-ember-500/15",
          dragging ? "border-ember-500 bg-ember-50" : "border-ink-200 bg-ink-50/50 hover:border-ember-400 hover:bg-ember-50/40",
          sending && "pointer-events-none",
        )}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT_ATTR}
          className="sr-only"
          disabled={sending !== null}
          onChange={(e) => void upload(Array.from(e.target.files ?? []))}
        />
        <span
          className={cx(
            "grid h-14 w-14 place-items-center rounded-2xl shadow-sm ring-1 transition-transform",
            dragging ? "scale-105 bg-ember-500 text-white ring-ember-500" : "bg-white text-ember-600 ring-ember-100 group-hover:-translate-y-0.5",
          )}
        >
          {sending ? <Spinner className="h-6 w-6 border-[3px]" /> : <Icon name="upload" size={26} />}
        </span>
        {sending ? (
          <>
            <p className="mt-4 font-display text-base font-semibold text-ink-900">
              Sending {sending.count} file{sending.count === 1 ? "" : "s"}…
            </p>
            <p className="mt-1 text-sm text-ink-500">{formatBytes(sending.bytes)} · processing starts right after</p>
            <ProgressBar value={sending.pct} label="Upload progress" className="mt-4 w-full max-w-xs" />
          </>
        ) : (
          <>
            <p className="mt-4 font-display text-base font-semibold text-ink-900">
              {dragging ? "Drop to upload" : "Drop invoices here"}
            </p>
            <p className="mt-1 text-sm text-ink-500">
              or <span className="font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">browse your files</span>
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-1.5" aria-label="Supported formats">
              {FORMATS.map((f) => (
                <span key={f} className="rounded-md bg-white px-1.5 py-0.5 text-xs font-bold tracking-wide text-ink-500 ring-1 ring-inset ring-ink-100">
                  {f}
                </span>
              ))}
            </div>
            <p className="mt-3 text-xs text-ink-400">Up to {MAX_FILES} files · {MAX_FILE_MB} MB each · scans and multi-invoice PDFs welcome</p>
          </>
        )}
      </label>

      {error && <ErrorBox message={error} />}

      {outcome && (outcome.server.length > 0 || outcome.local.length > 0) && (
        <div className="overflow-hidden rounded-xl border border-line" aria-live="polite">
          <div className="flex items-center justify-between gap-2 border-b border-line bg-ink-50/60 px-3.5 py-2 text-xs">
            <span className="font-semibold text-ink-700">
              {acceptedCount > 0 && `${acceptedCount} queued`}
              {acceptedCount > 0 && rejectedCount > 0 && " · "}
              {rejectedCount > 0 && <span className="text-red-700">{rejectedCount} not accepted</span>}
            </span>
            <button type="button" onClick={() => setOutcome(null)} className="rounded-md p-0.5 text-ink-400 hover:bg-white hover:text-ink-700" aria-label="Dismiss upload results">
              <Icon name="x" size={16} />
            </button>
          </div>
          <ul className="scrollbar-thin max-h-64 divide-y divide-line overflow-y-auto text-sm" aria-label="Upload results">
            {outcome.server.map((r, i) => (
              <li key={`s-${r.filename}-${i}`} className="flex items-start gap-2.5 px-3.5 py-2.5">
                <Icon
                  name={r.accepted ? "checkCircle" : "alert"}
                  size={17}
                  className={cx("mt-0.5 shrink-0", r.accepted ? "text-emerald-600" : "text-red-600")}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink-800" title={r.filename}>{r.filename}</p>
                  {r.accepted ? (
                    <p className="text-xs text-ink-500">
                      Queued for processing
                      {r.duplicate_of_id && (
                        <>
                          {" · "}
                          <Link href={`/documents/${r.duplicate_of_id}`} className="font-medium text-ember-700 hover:underline">
                            same file uploaded before
                          </Link>
                        </>
                      )}
                    </p>
                  ) : (
                    <p className="text-xs text-red-700">{r.error}</p>
                  )}
                </div>
                {r.accepted && r.document_id && (
                  <Link href={`/documents/${r.document_id}`} className="shrink-0 text-xs font-semibold text-tide-600 hover:underline">
                    Open
                  </Link>
                )}
              </li>
            ))}
            {outcome.local.map((r, i) => (
              <li key={`l-${r.filename}-${i}`} className="flex items-start gap-2.5 px-3.5 py-2.5">
                <Icon name="alert" size={17} className="mt-0.5 shrink-0 text-red-600" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink-800" title={r.filename}>{r.filename}</p>
                  <p className="text-xs text-red-700">{r.reason}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
