"use client";

import Link from "next/link";
import { useState } from "react";
import {
  api,
  errorMessage,
  isProcessedStatus,
  type CrossVerifyOut,
  type CrossVerifyPair,
  type DocumentOut,
  type FieldCompareStatus,
} from "@/lib/api";
import { cx, fieldLabel, formatDateTime } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { Badge, buttonClass, Card, Empty, ErrorBox, inputClass, labelClass, Loading } from "@/components/ui";

const CELL: Record<FieldCompareStatus, string> = {
  match: "bg-emerald-50 text-emerald-900",
  mismatch: "bg-red-50 text-red-900 font-medium",
  missing_left: "bg-amber-50 text-amber-900",
  missing_right: "bg-amber-50 text-amber-900",
};

function Value({ v }: { v: string | null }) {
  return v === null ? <span className="italic text-slate-400">missing</span> : <span className="font-mono text-xs">{v}</span>;
}

function PairView({ pair }: { pair: CrossVerifyPair }) {
  return (
    <div className="rounded-md border border-slate-200">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-sm">
        <span className="font-semibold">Invoice {pair.invoice_number ?? "(no number)"}</span>
        <Badge value={pair.status} label={pair.status.replace("_", " ")} />
        {pair.matched_by && (
          <span className="text-xs text-slate-500">matched by {pair.matched_by.replace(/_/g, " ")}</span>
        )}
      </div>
      {pair.status === "missing_right" && (
        <p className="px-3 py-2 text-sm text-amber-800">Found only in the left document.</p>
      )}
      {pair.status === "missing_left" && (
        <p className="px-3 py-2 text-sm text-amber-800">Found only in the right document.</p>
      )}
      {pair.fields.length > 0 && (
        <table className="min-w-full text-sm">
          <thead className="text-left text-xs text-slate-500">
            <tr>
              <th scope="col" className="px-3 py-1.5 font-medium">Field</th>
              <th scope="col" className="px-3 py-1.5 font-medium">Left</th>
              <th scope="col" className="px-3 py-1.5 font-medium">Right</th>
              <th scope="col" className="px-3 py-1.5 font-medium">Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pair.fields.map((f) => (
              <tr key={f.field} className={CELL[f.status]}>
                <th scope="row" className="px-3 py-1.5 text-left font-medium">{fieldLabel(f.field)}</th>
                <td className="px-3 py-1.5"><Value v={f.left} /></td>
                <td className="px-3 py-1.5"><Value v={f.right} /></td>
                <td className="px-3 py-1.5 text-xs">{f.status.replace("_", " ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {pair.line_items.length > 0 && (
        <div className="border-t border-slate-200 px-3 py-2">
          <h4 className="mb-1 text-xs font-semibold text-slate-600">Line items</h4>
          <ul className="space-y-1 text-sm">
            {pair.line_items.map((li, i) => (
              <li key={i} className={cx("rounded px-2 py-1", CELL[li.status])}>
                <span className="mr-2">{li.description ?? "(no description)"}</span>
                <span className="text-xs">— {li.status.replace("_", " ")}</span>
                {Object.entries(li.differences).map(([k, lr]) => (
                  <span key={k} className="ml-3 text-xs">
                    {fieldLabel(k)}: <span className="font-mono">{lr?.[0] ?? "—"}</span> vs <span className="font-mono">{lr?.[1] ?? "—"}</span>
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function ResultView({ cv, names }: { cv: CrossVerifyOut; names: Map<string, string> }) {
  const s = cv.summary;
  const name = (id: string) => names.get(id) ?? id;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge value={cv.status} />
        <Link href={`/documents/${cv.left_document_id}`} className="text-blue-700 hover:underline">{name(cv.left_document_id)}</Link>
        <span className="text-slate-400">vs</span>
        <Link href={`/documents/${cv.right_document_id}`} className="text-blue-700 hover:underline">{name(cv.right_document_id)}</Link>
        <span className="text-xs text-slate-500">· {formatDateTime(cv.created_at)}</span>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4 lg:grid-cols-7">
        {([
          ["Left invoices", s.left_invoices],
          ["Right invoices", s.right_invoices],
          ["Paired", s.matched],
          ["Matching", s.matches],
          ["Mismatching", s.mismatches],
          ["Only in left", s.missing_in_right],
          ["Only in right", s.missing_in_left],
        ] as const).map(([label, n]) => (
          <div key={label} className="rounded-md border border-slate-200 px-2 py-2">
            <dt className="text-[11px] uppercase tracking-wide text-slate-500">{label}</dt>
            <dd className={cx("text-lg font-semibold",
              label === "Mismatching" && n > 0 && "text-red-700",
              label.startsWith("Only") && n > 0 && "text-amber-700",
              label === "Matching" && n > 0 && "text-emerald-700")}>{n}</dd>
          </div>
        ))}
      </dl>
      {cv.result.pairs.length === 0 ? (
        <Empty>Neither document contains invoices.</Empty>
      ) : (
        <div className="space-y-3">
          {cv.result.pairs.map((p, i) => <PairView key={`${p.left_invoice_id}-${p.right_invoice_id}-${i}`} pair={p} />)}
        </div>
      )}
    </div>
  );
}

function docLabel(d: DocumentOut) {
  return `${d.filename} · ${d.file_type} · ${d.invoice_count} invoice${d.invoice_count === 1 ? "" : "s"}`;
}

export default function CrossVerifyPage() {
  const docs = useApi("cv-docs", () => api.listDocuments({ limit: 500 }));
  const history = useApi("cv-history", () => api.listCrossVerifications(20));
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<CrossVerifyOut | null>(null);

  const processed = (docs.data?.items ?? []).filter((d) => isProcessedStatus(d.status));
  const names = new Map((docs.data?.items ?? []).map((d) => [d.id, d.filename]));

  async function run() {
    setRunning(true);
    setError(null);
    try {
      const cv = await api.crossVerify(left, right);
      setShown(cv);
      history.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Cross-verify</h1>
        <p className="text-sm text-slate-500">
          Compare two processed documents (e.g. a PDF invoice against an Excel export) field by field.
        </p>
      </div>

      <Card title="Compare documents">
        {docs.error && <ErrorBox message={docs.error} onRetry={docs.reload} />}
        {docs.loading && <Loading label="Loading documents…" />}
        {docs.data && processed.length < 2 && (
          <Empty>At least two processed documents (completed or needs review) are required.</Empty>
        )}
        {docs.data && processed.length >= 2 && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {([["Left document", left, setLeft, "cv-left"], ["Right document", right, setRight, "cv-right"]] as const).map(
                ([label, value, setter, id]) => (
                  <div key={id}>
                    <label htmlFor={id} className={labelClass}>{label}</label>
                    <select id={id} className={inputClass} value={value} onChange={(e) => setter(e.target.value)}>
                      <option value="">Select a document…</option>
                      {processed.map((d) => (
                        <option key={d.id} value={d.id}>{docLabel(d)}</option>
                      ))}
                    </select>
                  </div>
                ),
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className={buttonClass("primary")} disabled={!left || !right || left === right || running} onClick={run}>
                {running ? "Comparing…" : "Run cross-verification"}
              </button>
              {left && left === right && <span className="text-xs text-amber-700">Choose two different documents.</span>}
            </div>
            {error && <ErrorBox message={error} />}
          </div>
        )}
      </Card>

      {shown && (
        <Card title="Result" actions={<button type="button" className={buttonClass("secondary", "sm")} onClick={() => setShown(null)}>Close</button>}>
          <ResultView cv={shown} names={names} />
        </Card>
      )}

      <Card title="Previous runs">
        {history.error && <ErrorBox message={history.error} onRetry={history.reload} />}
        {history.loading && <Loading />}
        {history.data && history.data.length === 0 && <Empty>No cross-verifications yet.</Empty>}
        {history.data && history.data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                <tr className="border-b border-slate-200">
                  <th scope="col" className="py-2 pr-3 font-medium">When</th>
                  <th scope="col" className="px-3 py-2 font-medium">Left</th>
                  <th scope="col" className="px-3 py-2 font-medium">Right</th>
                  <th scope="col" className="px-3 py-2 font-medium">Result</th>
                  <th scope="col" className="px-3 py-2 font-medium">Summary</th>
                  <th scope="col" className="py-2 pl-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.data.map((cv) => (
                  <tr key={cv.id} className={shown?.id === cv.id ? "bg-blue-50" : undefined}>
                    <td className="whitespace-nowrap py-2 pr-3 text-slate-600">{formatDateTime(cv.created_at)}</td>
                    <td className="max-w-48 truncate px-3 py-2">{names.get(cv.left_document_id) ?? cv.left_document_id}</td>
                    <td className="max-w-48 truncate px-3 py-2">{names.get(cv.right_document_id) ?? cv.right_document_id}</td>
                    <td className="px-3 py-2"><Badge value={cv.status} /></td>
                    <td className="px-3 py-2 text-xs text-slate-600">
                      {cv.summary.matches} match · {cv.summary.mismatches} mismatch ·{" "}
                      {cv.summary.missing_in_left + cv.summary.missing_in_right} unpaired
                    </td>
                    <td className="py-2 pl-3 text-right">
                      <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setShown(cv)}>
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
