"use client";

import { useState } from "react";
import {
  api,
  EDITABLE_FIELDS,
  errorMessage,
  type EditableField,
  type InvoiceCorrection,
  type InvoiceOut,
  type IssueOut,
  type LineItemIn,
} from "@/lib/api";
import { cx, fieldLabel, formatDateTime, pageRange } from "@/lib/format";
import { Badge, buttonClass, ErrorBox, inputClass } from "@/components/ui";

type FormValues = Record<EditableField, string>;
interface Row extends Record<keyof LineItemIn, string> {
  key: number;
}

let rowSeq = 0;
const newRowKey = () => ++rowSeq;

function valuesFrom(inv: InvoiceOut): FormValues {
  const v = {} as FormValues;
  for (const f of EDITABLE_FIELDS) v[f] = inv[f] ?? "";
  return v;
}

function rowsFrom(inv: InvoiceOut): Row[] {
  return inv.line_items.map((li) => ({
    key: newRowKey(),
    description: li.description ?? "",
    quantity: li.quantity ?? "",
    unit_price: li.unit_price ?? "",
    amount: li.amount ?? "",
  }));
}

const toNullable = (s: string): string | null => (s.trim() === "" ? null : s.trim());

function rowsPayload(rows: Row[]): LineItemIn[] {
  return rows.map((r) => ({
    description: toNullable(r.description),
    quantity: toNullable(r.quantity),
    unit_price: toNullable(r.unit_price),
    amount: toNullable(r.amount),
  }));
}

function ConfidenceIndicator({ value }: { value: number | undefined }) {
  const missing = value === undefined || value === null;
  const tone = missing || value < 0.6 ? "bg-red-500" : value < 0.8 ? "bg-amber-400" : "bg-emerald-500";
  const label = missing ? "no confidence" : `${Math.round(value * 100)}%`;
  return (
    <span className="flex items-center gap-1 text-[11px] font-normal text-slate-500" title={`Extraction confidence: ${label}`}>
      <span aria-hidden className={cx("inline-block h-2 w-2 rounded-full", tone)} />
      {label}
    </span>
  );
}

const MONEY_FIELDS = new Set<EditableField>(["subtotal", "tax", "total"]);

function IssueList({ issues }: { issues: IssueOut[] }) {
  if (issues.length === 0) {
    return <p className="text-sm text-emerald-700">No validation issues.</p>;
  }
  const sorted = [...issues].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1));
  return (
    <ul className="space-y-1.5">
      {sorted.map((i, idx) => (
        <li
          key={`${i.code}-${i.field ?? ""}-${idx}`}
          className={cx(
            "rounded-md border px-3 py-1.5 text-sm",
            i.severity === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-900",
          )}
        >
          <span className="mr-2 font-mono text-[11px] font-semibold uppercase">{i.code}</span>
          {i.field && <span className="mr-2 text-xs opacity-80">[{fieldLabel(i.field)}]</span>}
          {i.message}
        </li>
      ))}
    </ul>
  );
}

function CorrectionValue({ field, value }: { field: string; value: string | null }) {
  if (value === null) return <span className="italic text-slate-400">empty</span>;
  if (field === "line_items") {
    return (
      <details className="inline-block align-top">
        <summary className="cursor-pointer text-blue-700">view</summary>
        <pre className="mt-1 max-h-48 max-w-md overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-2 font-mono text-[11px]">
          {(() => {
            try {
              return JSON.stringify(JSON.parse(value), null, 1);
            } catch {
              return value;
            }
          })()}
        </pre>
      </details>
    );
  }
  return <span className="font-mono text-xs">{value}</span>;
}

export function InvoiceEditor({ invoice, onSaved }: { invoice: InvoiceOut; onSaved: (inv: InvoiceOut) => void }) {
  const [inv, setInv] = useState(invoice);
  const [values, setValues] = useState<FormValues>(() => valuesFrom(invoice));
  const [rows, setRows] = useState<Row[]>(() => rowsFrom(invoice));
  const [reviewer, setReviewer] = useState("");
  const [busy, setBusy] = useState<"save" | "approve" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const original = valuesFrom(inv);
  const changedFields = EDITABLE_FIELDS.filter((f) => values[f].trim() !== original[f]);
  const linesChanged =
    JSON.stringify(rowsPayload(rows)) !==
    JSON.stringify(
      inv.line_items.map((li) => ({
        description: li.description,
        quantity: li.quantity,
        unit_price: li.unit_price,
        amount: li.amount,
      })),
    );
  const dirty = changedFields.length > 0 || linesChanged;

  const issuesFor = (field: string) => inv.issues.filter((i) => i.field === field);
  const lineIssues = inv.issues.filter((i) => i.field?.startsWith("line_items"));
  const rowHasIssue = (position: number) => lineIssues.some((i) => i.field === `line_items[${position}]`);

  async function submit(approve: boolean) {
    setBusy(approve ? "approve" : "save");
    setError(null);
    setNotice(null);
    const body: InvoiceCorrection = { reviewer: toNullable(reviewer) };
    if (changedFields.length) {
      body.fields = Object.fromEntries(changedFields.map((f) => [f, toNullable(values[f])]));
    }
    if (linesChanged) body.line_items = rowsPayload(rows);
    if (approve) body.approve = true;
    try {
      const updated = await api.correctInvoice(inv.id, body);
      setInv(updated);
      setValues(valuesFrom(updated));
      setRows(rowsFrom(updated));
      setNotice(approve ? "Invoice approved." : dirty ? "Corrections saved and re-validated." : "Re-validated — nothing changed.");
      onSaved(updated);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  function reset() {
    setValues(valuesFrom(inv));
    setRows(rowsFrom(inv));
    setError(null);
    setNotice(null);
  }

  const updateRow = (key: number, k: keyof LineItemIn, v: string) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [k]: v } : r)));

  const idp = `inv-${inv.id}`;
  const errors = inv.issues.filter((i) => i.severity === "error").length;
  const warnings = inv.issues.length - errors;

  return (
    <div className="space-y-5">
      {/* Summary line */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
        <Badge value={inv.status} />
        {inv.corrected && <Badge value="info" label="manually corrected" />}
        <span>{pageRange(inv.page_start, inv.page_end, inv.sheet_name) || "Location unknown"}</span>
        <span>·</span>
        <span>extracted by {inv.extraction_method}</span>
        <span>·</span>
        <span className={errors ? "text-red-700" : undefined}>{errors} errors</span>
        <span className={warnings ? "text-amber-700" : undefined}>{warnings} warnings</span>
      </div>

      {/* Fields */}
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-slate-900">Extracted fields</legend>
        <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
          {EDITABLE_FIELDS.map((f) => {
            const fieldIssues = issuesFor(f);
            const hasError = fieldIssues.length > 0;
            const evidence = inv.evidence[f];
            const raw = inv.raw_values[f];
            const changed = values[f].trim() !== original[f];
            return (
              <div key={f}>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor={`${idp}-${f}`} className="text-xs font-medium text-slate-600">
                    {fieldLabel(f)}
                    {changed && <span className="ml-1 text-blue-600">(edited)</span>}
                  </label>
                  <ConfidenceIndicator value={inv.field_confidence[f]} />
                </div>
                <input
                  id={`${idp}-${f}`}
                  type={f === "invoice_date" ? "date" : "text"}
                  inputMode={MONEY_FIELDS.has(f) ? "decimal" : undefined}
                  placeholder={f === "currency" ? "e.g. EUR" : MONEY_FIELDS.has(f) ? "0.00" : undefined}
                  value={values[f]}
                  onChange={(e) => setValues((v) => ({ ...v, [f]: e.target.value }))}
                  aria-invalid={hasError || undefined}
                  aria-describedby={evidence || hasError ? `${idp}-${f}-help` : undefined}
                  className={cx(inputClass, hasError && "border-red-400 ring-2 ring-red-400/40", MONEY_FIELDS.has(f) && "text-right tabular-nums")}
                  title={evidence ? `Evidence: “${evidence}”` : undefined}
                />
                <div id={`${idp}-${f}-help`} className="mt-0.5 space-y-0.5">
                  {evidence && (
                    <p className="truncate text-[11px] italic text-slate-500" title={evidence}>
                      “{evidence}”
                    </p>
                  )}
                  {raw && raw !== values[f] && raw !== evidence && (
                    <p className="truncate text-[11px] text-slate-400" title={raw}>raw: {raw}</p>
                  )}
                  {fieldIssues.map((i, idx) => (
                    <p key={idx} className={cx("text-[11px]", i.severity === "error" ? "text-red-700" : "text-amber-700")}>
                      {i.message}
                    </p>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </fieldset>

      {/* Line items */}
      <fieldset>
        <div className="mb-2 flex items-center justify-between">
          <legend className="text-sm font-semibold text-slate-900">
            Line items {linesChanged && <span className="text-xs font-normal text-blue-600">(edited)</span>}
          </legend>
          <button
            type="button"
            className={buttonClass("secondary", "sm")}
            onClick={() => setRows((rs) => [...rs, { key: newRowKey(), description: "", quantity: "", unit_price: "", amount: "" }])}
          >
            + Add row
          </button>
        </div>
        <div className={cx("overflow-x-auto rounded-md border", lineIssues.length ? "border-red-300" : "border-slate-200")}>
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th scope="col" className="w-8 px-2 py-1.5 font-medium">#</th>
                <th scope="col" className="px-2 py-1.5 font-medium">Description</th>
                <th scope="col" className="w-20 px-2 py-1.5 text-right font-medium">Qty</th>
                <th scope="col" className="w-28 px-2 py-1.5 text-right font-medium">Unit price</th>
                <th scope="col" className="w-28 px-2 py-1.5 text-right font-medium">Amount</th>
                <th scope="col" className="w-10 px-2 py-1.5"><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-2 py-3 text-center text-xs text-slate-500">No line items.</td>
                </tr>
              )}
              {rows.map((r, idx) => {
                const pos = idx + 1;
                const bad = !linesChanged && rowHasIssue(pos);
                const cell = cx(inputClass, "px-1.5 py-1", bad && "border-red-400");
                return (
                  <tr key={r.key} className={bad ? "bg-red-50" : undefined}>
                    <td className="px-2 py-1 text-xs text-slate-500">{pos}</td>
                    <td className="px-1 py-1">
                      <input aria-label={`Line ${pos} description`} className={cell} value={r.description}
                        onChange={(e) => updateRow(r.key, "description", e.target.value)} />
                    </td>
                    <td className="px-1 py-1">
                      <input aria-label={`Line ${pos} quantity`} inputMode="decimal" className={cx(cell, "text-right tabular-nums")} value={r.quantity}
                        onChange={(e) => updateRow(r.key, "quantity", e.target.value)} />
                    </td>
                    <td className="px-1 py-1">
                      <input aria-label={`Line ${pos} unit price`} inputMode="decimal" className={cx(cell, "text-right tabular-nums")} value={r.unit_price}
                        onChange={(e) => updateRow(r.key, "unit_price", e.target.value)} />
                    </td>
                    <td className="px-1 py-1">
                      <input aria-label={`Line ${pos} amount`} inputMode="decimal" className={cx(cell, "text-right tabular-nums")} value={r.amount}
                        onChange={(e) => updateRow(r.key, "amount", e.target.value)} />
                    </td>
                    <td className="px-1 py-1 text-center">
                      <button
                        type="button"
                        aria-label={`Remove line ${pos}`}
                        className="rounded px-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {inv.currency && <p className="mt-1 text-[11px] text-slate-500">Amounts in {inv.currency}.</p>}
      </fieldset>

      {/* Issues */}
      <section aria-label="Validation issues">
        <h3 className="mb-2 text-sm font-semibold text-slate-900">Validation issues</h3>
        <IssueList issues={inv.issues} />
      </section>

      {/* Actions */}
      <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3">
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-48">
            <label htmlFor={`${idp}-reviewer`} className="mb-1 block text-xs font-medium text-slate-600">Reviewer (optional)</label>
            <input id={`${idp}-reviewer`} className={inputClass} value={reviewer} maxLength={128}
              onChange={(e) => setReviewer(e.target.value)} placeholder="Your name" />
          </div>
          <button type="button" className={buttonClass("primary")} disabled={!dirty || busy !== null} onClick={() => void submit(false)}>
            {busy === "save" ? "Saving…" : "Save corrections"}
          </button>
          <button
            type="button"
            className={buttonClass("success")}
            disabled={busy !== null || (inv.status === "approved" && !dirty)}
            onClick={() => void submit(true)}
            title={dirty ? "Saves your unsaved edits and approves the invoice" : "Accept the invoice even if warnings remain"}
          >
            {busy === "approve" ? "Approving…" : dirty ? "Save & approve" : inv.status === "approved" ? "Approved" : "Approve"}
          </button>
          {dirty && (
            <button type="button" className={buttonClass("secondary")} onClick={reset} disabled={busy !== null}>
              Discard changes
            </button>
          )}
        </div>
        {dirty && (
          <p className="text-xs text-slate-500">
            Unsaved: {[...changedFields.map(fieldLabel), ...(linesChanged ? ["Line items"] : [])].join(", ")}
          </p>
        )}
        {error && <ErrorBox message={error} />}
        {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
      </div>

      {/* Correction history */}
      <section aria-label="Correction history">
        <h3 className="mb-2 text-sm font-semibold text-slate-900">Correction history</h3>
        {inv.corrections.length === 0 ? (
          <p className="text-sm text-slate-500">No manual corrections.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 text-sm">
            {[...inv.corrections]
              .sort((a, b) => b.created_at.localeCompare(a.created_at))
              .map((c, idx) => (
                <li key={idx} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-3 py-2">
                  <span className="w-36 shrink-0 text-xs text-slate-500">{formatDateTime(c.created_at)}</span>
                  <span className="font-medium">{fieldLabel(c.field)}</span>
                  <span className="flex flex-wrap items-start gap-1.5">
                    <CorrectionValue field={c.field} value={c.old_value} />
                    <span className="text-slate-400">→</span>
                    <CorrectionValue field={c.field} value={c.new_value} />
                  </span>
                  {c.reviewer && <span className="ml-auto text-xs text-slate-500">by {c.reviewer}</span>}
                </li>
              ))}
          </ul>
        )}
      </section>
    </div>
  );
}
