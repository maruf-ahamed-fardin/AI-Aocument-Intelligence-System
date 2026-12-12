"use client";

import Link from "next/link";
import { useRef, useState, type DragEvent } from "react";
import { api, errorMessage, type UploadResult } from "@/lib/api";
import { cx } from "@/lib/format";
import { Badge, buttonClass, ErrorBox } from "@/components/ui";

const ACCEPT = ".pdf,.jpg,.jpeg,.png,.tif,.tiff,.xlsx,.xls,.csv";

export function UploadZone({ onUploaded }: { onUploaded: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [results, setResults] = useState<UploadResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(files: File[]) {
    if (!files.length || uploading) return;
    setUploading(true);
    setError(null);
    setResults(null);
    try {
      const res = await api.uploadDocuments(files);
      setResults(res);
      if (res.some((r) => r.accepted)) onUploaded();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    void upload(Array.from(e.dataTransfer.files));
  }

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cx(
          "flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors",
          dragging ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-slate-50",
        )}
      >
        <p className="text-sm font-medium text-slate-700">
          {uploading ? "Uploading…" : "Drag and drop invoices here"}
        </p>
        <p className="text-xs text-slate-500">PDF, JPG, PNG, TIFF, XLSX, XLS, CSV · multiple files allowed</p>
        <label className={cx(buttonClass("primary", "sm"), "mt-1 cursor-pointer", uploading && "pointer-events-none opacity-60")}>
          Choose files
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPT}
            className="sr-only"
            disabled={uploading}
            onChange={(e) => void upload(Array.from(e.target.files ?? []))}
          />
        </label>
      </div>

      {error && <ErrorBox message={error} />}

      {results && (
        <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 text-sm" aria-label="Upload results">
          {results.map((r, i) => (
            <li key={`${r.filename}-${i}`} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0 truncate font-medium text-slate-800">{r.filename}</span>
              <span className="flex flex-wrap items-center gap-2 text-xs">
                {r.accepted ? (
                  <>
                    <Badge value="ok" label={`accepted${r.file_type ? ` · ${r.file_type}` : ""}`} />
                    {r.duplicate_of_id && (
                      <Link href={`/documents/${r.duplicate_of_id}`} className="text-amber-700 underline">
                        duplicate of an earlier upload
                      </Link>
                    )}
                    {r.document_id && (
                      <Link href={`/documents/${r.document_id}`} className="text-blue-700 underline">
                        open
                      </Link>
                    )}
                  </>
                ) : (
                  <>
                    <Badge value="failed" label="rejected" />
                    <span className="text-red-700">{r.error}</span>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
