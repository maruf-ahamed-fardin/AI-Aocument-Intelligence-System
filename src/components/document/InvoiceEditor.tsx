"use client";

import { useEffect, useState } from "react";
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
import { absUnits, sumUnits, toUnits, TOLERANCE_UNITS, unitsToString } from "@/lib/decimal";
import { cx, fieldLabel, formatDateTime, groupDigits, pageRange } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { Alert, Badge, buttonClass, Chip, ErrorBox, inputClass } from "@/components/ui";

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

const MONEY_FIELDS = new Set<EditableField>(["subtotal", "tax", "total"]);

const GROUPS: { title: string; fields: { f: EditableField; span: string }[] }[] = [
  {
    title: "Invoice details",
    fields: [
      { f: "invoice_number", span: "sm:col-span-3" },
      { f: "invoice_date", span: "sm:col-span-2" },
      { f: "currency", span: "sm:col-span-1" },
    ],
  },
  {
    title: "Parties",
    fields: [
      { f: "supplier_name", span: "sm:col-span-3" },
      { f: "customer_name", span: "sm:col-span-3" },
    ],
  },
  {
    title: "Amounts",
    fields: [
      { f: "subtotal", span: "sm:col-span-2" },
      { f: "tax", span: "sm:col-span-2" },
      { f: "total", span: "sm:col-span-2" },
    ],
  },
];

const METHOD: Record<string, string> = {
  llm: "Read by AI",
  spreadsheet: "Mapped from spreadsheet",
  heuristic: "Pattern matching",
};

/** Three-step meter: how sure the extraction was about one field. */
function Confidence({ value }: { value: number | undefined }) {
  const missing = value === undefined || value === null;
  const level = missing ? 0 : value >= 0.8 ? 3 : value >= 0.6 ? 2 : 1;
  const color = level === 3 ? "bg-emerald-500" : level === 2 ? "bg-amber-400" : "bg-red-500";
  const text = missing ? "No confidence score" : `${Math.round(value * 100)}% confident`;
  return (
    <span className="flex items-center gap-1.5" title={text}>
      <span aria-hidden className="flex items-end gap-[2px]">
        {[1, 2, 3].map((i) => (
          <span key={i} className={cx("w-[3px] rounded-sm", i === 1 ? "h-1.5" : i === 2 ? "h-2" : "h-2.5", i <= level ? color : "bg-ink-200")} />
        ))}
      </span>
      <span className="num text-xs font-medium text-ink-400">{missing ? "—" : `${Math.round(value * 100)}%`}</span>
      <span className="sr-only">{text}</span>
    </span>
  );
}

function IssueSummary({ issues }: { issues: IssueOut[] }) {
  if (issues.length === 0) {
    return (
      <Alert tone="success" title="Every check passed">
        Totals, tax and line items are consistent, and no required field is missing.
      </Alert>
    );
  }
  const sorted = [...issues].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1));
  const errors = issues.filter((i) => i.severity === "error").length;
  return (
    <section
      aria-label="Validation issues"
      className={cx("overflow-hidden rounded-lg border", errors ? "border-red-200" : "border-amber-200")}
    >
      <header className={cx("flex items-center gap-2 px-4 py-2.5 text-sm font-semibold", errors ? "bg-red-50 text-red-900" : "bg-amber-50 text-amber-900")}>
        <Icon name="alert" size={17} className={errors ? "text-red-600" : "text-amber-600"} />
        {issues.length === 1 ? "1 thing needs your attention" : `${issues.length} things need your attention`}
      </header>
      <ul className="divide-y divide-line bg-white">
        {sorted.map((i, idx) => (
          <li key={`${i.code}-${i.field ?? ""}-${idx}`} className="flex items-start gap-3 px-4 py-2.5 text-sm">
            <span
              aria-hidden
              className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-full", i.severity === "error" ? "bg-red-500" : "bg-amber-400")}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-ink-800">{i.message}</p>
                {(i.code === "POSSIBLE_DUPLICATE" || i.code === "PRICE_SPIKE") && (
                  <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-amber-900 ring-1 ring-inset ring-amber-300">
                    <Icon name="shield" size={11} /> Fraud Guard
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-ink-400">
                {i.severity === "error" ? "Error" : "Warning"}
                {i.field && <> · {fieldLabel(i.field.replace(/\[\d+\]$/, ""))}</>}
                <span className="font-mono"> · {i.code}</span>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CorrectionValue({ field, value }: { field: string; value: string | null }) {
  if (value === null) return <span className="italic text-ink-300">empty</span>;
  if (field === "line_items") {
    let pretty = value;
    try {
      pretty = JSON.stringify(JSON.parse(value), null, 1);
    } catch {
      /* show as is */
    }
    return (
      <details className="inline-block align-top">
        <summary className="cursor-pointer text-xs font-medium text-tide-600">view rows</summary>
        <pre className="mt-1 max-h-48 max-w-md overflow-auto whitespace-pre-wrap rounded-lg bg-ink-50 p-2 font-mono text-xs">{pretty}</pre>
      </details>
    );
  }
  return <span className="rounded bg-ink-50 px-1.5 py-0.5 font-mono text-xs text-ink-700">{value}</span>;
}

/** Live check that the line items add up, using exact decimal arithmetic. */
function LineTotals({ rows, subtotal, total, currency }: { rows: Row[]; subtotal: string; total: string; currency: string }) {
  if (rows.length === 0) return null;
  const sum = sumUnits(rows.map((r) => (r.amount.trim() === "" ? null : r.amount)));
  const target = toUnits(subtotal) ?? toUnits(total);
  const targetLabel = toUnits(subtotal) !== null ? "subtotal" : "total";
  let state: "ok" | "off" | "unknown" = "unknown";
  if (sum !== null && target !== null) state = absUnits(sum - target) <= TOLERANCE_UNITS ? "ok" : "off";
  return (
    <div
      className={cx(
        "flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2.5 text-sm",
        state === "off" ? "border-red-200 bg-red-50/60" : state === "ok" ? "border-line bg-emerald-50/50" : "border-line bg-ink-50/50",
      )}
    >
      <span className="text-ink-500">Line items add up to</span>
      <span className="flex items-center gap-2">
        <span className="num font-semibold text-ink-900">
          {sum === null ? "—" : groupDigits(unitsToString(sum))}
          {currency && <span className="ml-1 text-xs font-medium text-ink-400">{currency}</span>}
        </span>
        {state === "ok" && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
            <Icon name="check" size={14} /> matches {targetLabel}
          </span>
        )}
        {state === "off" && sum !== null && target !== null && (
          <span className="text-xs font-semibold text-red-700">
            {groupDigits(unitsToString(absUnits(sum - target)))} {sum > target ? "over" : "under"} the {targetLabel}
          </span>
        )}
        {state === "unknown" && <span className="text-xs text-ink-400">{sum === null ? "some amounts are blank" : `no ${targetLabel} to compare`}</span>}
      </span>
    </div>
  );
}

export function InvoiceEditor({
  invoice,
  onSaved,
  onDirtyChange,
  hasNextReview,
  onSavedAndNext,
}: {
  invoice: InvoiceOut;
  onSaved: (inv: InvoiceOut) => void;
  onDirtyChange?: (dirty: boolean) => void;
  hasNextReview?: boolean;
  onSavedAndNext?: (inv: InvoiceOut) => void;
}) {
  const { notify } = useToast();
  const [inv, setInv] = useState(invoice);
  const [values, setValues] = useState<FormValues>(() => valuesFrom(invoice));
  const [rows, setRows] = useState<Row[]>(() => rowsFrom(invoice));
  const [reviewer, setReviewer] = useState("");
  const [busy, setBusy] = useState<"save" | "approve" | "next" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [payBusy, setPayBusy] = useState(false);
  const [partialOpen, setPartialOpen] = useState(false);
  const [partialInput, setPartialInput] = useState(inv.amount_paid ?? "");
  const [dueInput, setDueInput] = useState(inv.due_date ?? "");
  const [shareBusy, setShareBusy] = useState(false);

  async function updatePayment(patch: {
    payment_status?: "unpaid" | "partial" | "paid";
    amount_paid?: string | null;
    due_date?: string | null;
  }) {
    setPayBusy(true);
    try {
      const updated = await api.updateInvoicePayment(inv.id, patch);
      setInv(updated);
      setDueInput(updated.due_date ?? "");
      setPartialInput(updated.amount_paid ?? "");
      setPartialOpen(false);
      onSaved(updated);
      notify(`Payment updated: ${updated.payment_status ?? "unpaid"}.`, "success");
    } catch (e) {
      notify(errorMessage(e), "error");
    } finally {
      setPayBusy(false);
    }
  }

  async function createShare() {
    setShareBusy(true);
    try {
      const res = await api.createShareLink(inv.id);
      const updated = { ...inv, share_token: res.share_token };
      setInv(updated);
      onSaved(updated);
      notify("Client share link created.", "success");
    } catch (e) {
      notify(errorMessage(e), "error");
    } finally {
      setShareBusy(false);
    }
  }

  async function revokeShare() {
    setShareBusy(true);
    try {
      await api.revokeShareLink(inv.id);
      const updated = { ...inv, share_token: null };
      setInv(updated);
      onSaved(updated);
      notify("Share link revoked.", "info");
    } catch (e) {
      notify(errorMessage(e), "error");
    } finally {
      setShareBusy(false);
    }
  }

  const shareUrl =
    inv.share_token && typeof window !== "undefined"
      ? `${window.location.origin}/share/${inv.share_token}`
      : inv.share_token
        ? `/share/${inv.share_token}`
        : "";

  const original = valuesFrom(inv);
  const changedFields = EDITABLE_FIELDS.filter((f) => values[f].trim() !== original[f]);
  const linesChanged =
    JSON.stringify(rowsPayload(rows)) !==
    JSON.stringify(inv.line_items.map((li) => ({ description: li.description, quantity: li.quantity, unit_price: li.unit_price, amount: li.amount })));
  const dirty = changedFields.length > 0 || linesChanged;

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const issuesFor = (field: string) => inv.issues.filter((i) => i.field === field);
  const lineIssues = inv.issues.filter((i) => i.field?.startsWith("line_items"));
  const rowHasIssue = (position: number) => lineIssues.some((i) => i.field === `line_items[${position}]`);

  async function submit(approve: boolean, goNext = false) {
    setBusy(goNext ? "next" : approve ? "approve" : "save");
    setError(null);
    setNotice(null);
    const body: InvoiceCorrection = { reviewer: toNullable(reviewer) };
    if (changedFields.length) body.fields = Object.fromEntries(changedFields.map((f) => [f, toNullable(values[f])]));
    if (linesChanged) body.line_items = rowsPayload(rows);
    if (approve) body.approve = true;
    try {
      const updated = await api.correctInvoice(inv.id, body);
      setInv(updated);
      setValues(valuesFrom(updated));
      setRows(rowsFrom(updated));
      const msg = approve ? "Invoice approved." : dirty ? "Saved. Every check was run again." : "Checked again — nothing changed.";
      setNotice(msg);
      notify(msg, "success");
      if (goNext && onSavedAndNext) {
        onSavedAndNext(updated);
      } else {
        onSaved(updated);
      }
    } catch (e) {
      const msg = errorMessage(e);
      setError(msg);
      notify(msg, "error");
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
  const location = pageRange(inv.page_start, inv.page_end, inv.sheet_name);

  return (
    <div
      className="space-y-6"
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && busy === null && !(inv.status === "approved" && !dirty)) {
          e.preventDefault();
          void submit(true, Boolean(hasNextReview));
        }
      }}
    >
      {/* Summary */}
      <div className="flex flex-wrap items-center gap-2">
        <Badge value={inv.status} />
        {inv.corrected && <Chip><Icon name="pencil" size={12} /> Corrected by a person</Chip>}
        {location && <Chip>{location}</Chip>}
        <Chip>{METHOD[inv.extraction_method] ?? inv.extraction_method}</Chip>
      </div>

      <IssueSummary issues={inv.issues} />

      {/* Fields */}
      {GROUPS.map((g) => (
        <fieldset key={g.title}>
          <legend className="mb-3 text-xs font-bold uppercase tracking-[0.12em] text-ink-400">{g.title}</legend>
          <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-6">
            {g.fields.map(({ f, span }) => {
              const fieldIssues = issuesFor(f);
              const hasIssue = fieldIssues.length > 0;
              const evidence = inv.evidence[f];
              const raw = inv.raw_values[f];
              const changed = values[f].trim() !== original[f];
              return (
                <div key={f} className={span}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor={`${idp}-${f}`} className="flex items-center gap-1.5 text-xs font-semibold text-ink-600">
                      {fieldLabel(f)}
                      {changed && <span className="rounded bg-tide-50 px-1 text-xs font-bold uppercase tracking-wide text-tide-600">edited</span>}
                    </label>
                    <Confidence value={inv.field_confidence[f]} />
                  </div>
                  <input
                    id={`${idp}-${f}`}
                    type={f === "invoice_date" ? "date" : "text"}
                    inputMode={MONEY_FIELDS.has(f) ? "decimal" : undefined}
                    placeholder={f === "currency" ? "EUR" : MONEY_FIELDS.has(f) ? "0.00" : "Not found"}
                    maxLength={f === "currency" ? 3 : 256}
                    value={values[f]}
                    onChange={(e) => setValues((v) => ({ ...v, [f]: f === "currency" ? e.target.value.toUpperCase() : e.target.value }))}
                    aria-invalid={hasIssue || undefined}
                    aria-describedby={evidence || hasIssue ? `${idp}-${f}-help` : undefined}
                    className={cx(
                      inputClass,
                      MONEY_FIELDS.has(f) && "num text-right font-medium",
                      f === "total" && "font-semibold",
                      changed && "border-tide-500 bg-tide-50/30",
                    )}
                  />
                  <div id={`${idp}-${f}-help`} className="mt-1 space-y-0.5">
                    {fieldIssues.map((i, idx) => (
                      <p key={idx} className={cx("text-xs font-medium", i.severity === "error" ? "text-red-700" : "text-amber-700")}>
                        {i.message}
                      </p>
                    ))}
                    {evidence && (
                      <p className="flex items-start gap-1 text-xs text-ink-400" title={`Found in the document: “${evidence}”`}>
                        <Icon name="quote" size={12} className="mt-px shrink-0 text-ink-300" />
                        <span className="truncate italic">{evidence}</span>
                      </p>
                    )}
                    {raw && raw !== values[f] && raw !== evidence && (
                      <p className="truncate text-xs text-ink-300" title={raw}>as written: {raw}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}

      {/* Line items */}
      <fieldset>
        <div className="mb-3 flex items-center justify-between gap-2">
          <legend className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-ink-400">
            Line items <span className="num rounded bg-ink-50 px-1.5 text-ink-500">{rows.length}</span>
            {linesChanged && <span className="rounded bg-tide-50 px-1 text-xs font-bold tracking-wide text-tide-600">EDITED</span>}
          </legend>
          <button
            type="button"
            className={buttonClass("ghost", "sm")}
            onClick={() => setRows((rs) => [...rs, { key: newRowKey(), description: "", quantity: "", unit_price: "", amount: "" }])}
          >
            <Icon name="plus" size={14} /> Add row
          </button>
        </div>
        <div className={cx("overflow-hidden rounded-lg border", lineIssues.length && !linesChanged ? "border-red-200" : "border-line")}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-ink-50/60 text-left text-xs font-semibold uppercase tracking-wider text-ink-400">
                <tr>
                  <th scope="col" className="w-9 px-3 py-2 font-semibold">#</th>
                  <th scope="col" className="min-w-48 px-1.5 py-2 font-semibold">Description</th>
                  <th scope="col" className="w-20 px-1.5 py-2 text-right font-semibold">Qty</th>
                  <th scope="col" className="w-28 px-1.5 py-2 text-right font-semibold">Unit price</th>
                  <th scope="col" className="w-32 px-1.5 py-2 text-right font-semibold">Amount</th>
                  <th scope="col" className="w-10 px-2 py-2"><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-sm text-ink-400">
                      No line items were found. Add rows if the invoice lists them.
                    </td>
                  </tr>
                )}
                {rows.map((r, idx) => {
                  const pos = idx + 1;
                  const bad = !linesChanged && rowHasIssue(pos);
                  const cell = cx(inputClass, "h-8 border-transparent bg-transparent px-2 shadow-none hover:border-line-strong focus:bg-white", bad && "text-red-800");
                  return (
                    <tr key={r.key} className={cx("group", bad ? "bg-red-50/60" : "hover:bg-ink-50/40")}>
                      <td className="num px-3 py-1 text-xs text-ink-400">{pos}</td>
                      <td className="px-1 py-1">
                        <input aria-label={`Line ${pos} description`} className={cell} value={r.description} maxLength={500}
                          onChange={(e) => updateRow(r.key, "description", e.target.value)} />
                      </td>
                      <td className="px-1 py-1">
                        <input aria-label={`Line ${pos} quantity`} inputMode="decimal" className={cx(cell, "num text-right")} value={r.quantity}
                          onChange={(e) => updateRow(r.key, "quantity", e.target.value)} />
                      </td>
                      <td className="px-1 py-1">
                        <input aria-label={`Line ${pos} unit price`} inputMode="decimal" className={cx(cell, "num text-right")} value={r.unit_price}
                          onChange={(e) => updateRow(r.key, "unit_price", e.target.value)} />
                      </td>
                      <td className="px-1 py-1">
                        <input aria-label={`Line ${pos} amount`} inputMode="decimal" className={cx(cell, "num text-right font-medium")} value={r.amount}
                          onChange={(e) => updateRow(r.key, "amount", e.target.value)} />
                      </td>
                      <td className="px-2 py-1 text-center">
                        <button
                          type="button"
                          aria-label={`Remove line ${pos}`}
                          className="grid h-7 w-7 place-items-center rounded-md text-ink-300 opacity-60 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 focus-visible:opacity-100"
                          onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <LineTotals rows={rows} subtotal={values.subtotal} total={values.total} currency={values.currency} />
        </div>
      </fieldset>

      {/* Actions: docked flush to the bottom edge while scrolling through a long invoice */}
      <div className="sticky bottom-0 z-10 rounded-t-lg rounded-b-none border border-b-0 border-line bg-white px-3.5 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgb(28_28_28/0.16)]">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-auto sm:min-w-40 sm:max-w-56 sm:flex-1">
            <label htmlFor={`${idp}-reviewer`} className="sr-only">Your name (optional)</label>
            <input id={`${idp}-reviewer`} className={cx(inputClass, "h-10")} value={reviewer} maxLength={128} autoComplete="name"
              onChange={(e) => setReviewer(e.target.value)} placeholder="Your name (optional)" />
          </div>
          <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:ml-auto sm:w-auto">
            {dirty && (
              <button type="button" className={buttonClass("ghost")} onClick={reset} disabled={busy !== null}>
                Discard
              </button>
            )}
            <button type="button" className={buttonClass("secondary")} disabled={!dirty || busy !== null} onClick={() => void submit(false)}>
              {busy === "save" ? "Saving…" : "Save changes"}
            </button>
            <button
              type="button"
              className={buttonClass("success")}
              disabled={busy !== null || (inv.status === "approved" && !dirty)}
              onClick={() => void submit(true)}
              title={dirty ? "Saves your edits and approves the invoice (Ctrl/Cmd + Enter)" : "Accept the invoice as it is (Ctrl/Cmd + Enter)"}
            >
              <Icon name="check" size={16} />
              {busy === "approve" ? "Approving…" : dirty ? "Save & approve" : inv.status === "approved" ? "Approved" : "Approve"}
            </button>
            {hasNextReview && (
              <button
                type="button"
                className={buttonClass("accent")}
                disabled={busy !== null}
                onClick={() => void submit(true, true)}
                title="Approve this invoice and jump to the next one needing review"
              >
                {busy === "next" ? "Moving…" : "Approve & next"}
                <Icon name="arrowRight" size={15} />
              </button>
            )}
          </div>
        </div>
        {dirty && (
          <p className="mt-2 text-xs text-ink-500">
            <span className="font-semibold text-tide-600">Unsaved:</span>{" "}
            {[...changedFields.map(fieldLabel), ...(linesChanged ? ["Line items"] : [])].join(", ")}
          </p>
        )}
        {error && <div className="mt-2.5"><ErrorBox message={error} /></div>}
        {notice && !dirty && (
          <p role="status" className="mt-2 flex items-center gap-1.5 text-sm font-medium text-emerald-700">
            <Icon name="checkCircle" size={16} /> {notice}
          </p>
        )}
      </div>

      {/* Payment Lifecycle & Client Share Portal */}
      <section className="space-y-3 rounded-lg border border-line bg-paper/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-ink-600">Payment &amp; Client Share</h3>
            <Badge value={inv.payment_status ?? "unpaid"} />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="text-ink-500">
              Paid: <strong className="num font-semibold text-emerald-700">{inv.currency ?? ""} {inv.amount_paid ?? "0.00"}</strong>
            </span>
            {inv.balance_due !== undefined && inv.balance_due !== null && (
              <span className="text-ink-500">
                Due: <strong className="num font-semibold text-ink-900">{inv.currency ?? ""} {inv.balance_due}</strong>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={payBusy || inv.payment_status === "paid"}
            onClick={() => void updatePayment({ payment_status: "paid" })}
            className={buttonClass("success", "sm")}
          >
            <Icon name="check" size={14} /> Mark Paid
          </button>
          <button
            type="button"
            disabled={payBusy}
            onClick={() => setPartialOpen((v) => !v)}
            className={buttonClass("secondary", "sm")}
          >
            Partial payment
          </button>
          {(inv.payment_status === "paid" || inv.payment_status === "partial") && (
            <button
              type="button"
              disabled={payBusy}
              onClick={() => void updatePayment({ payment_status: "unpaid" })}
              className={buttonClass("ghost", "sm")}
            >
              Mark Unpaid
            </button>
          )}
          <div className="ml-auto flex items-center gap-1.5">
            <label htmlFor={`${idp}-due`} className="text-xs font-medium text-ink-500">Due:</label>
            <input
              id={`${idp}-due`}
              type="date"
              value={dueInput}
              onChange={(e) => setDueInput(e.target.value)}
              className="h-8 rounded-lg border border-line-strong bg-white px-2 font-mono text-xs text-ink-800"
            />
            {dueInput !== (inv.due_date ?? "") && (
              <button
                type="button"
                disabled={payBusy}
                onClick={() => void updatePayment({ due_date: dueInput || "" })}
                className={buttonClass("secondary", "sm")}
              >
                Save
              </button>
            )}
          </div>
        </div>

        {partialOpen && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-white p-2.5">
            <label htmlFor={`${idp}-partial`} className="text-xs font-semibold text-ink-600">Amount paid:</label>
            <input
              id={`${idp}-partial`}
              inputMode="decimal"
              value={partialInput}
              onChange={(e) => setPartialInput(e.target.value)}
              placeholder="0.00"
              className="num h-8 w-32 rounded-md border border-line-strong px-2.5 text-right text-xs"
            />
            <button
              type="button"
              disabled={payBusy || !partialInput.trim()}
              onClick={() => void updatePayment({ amount_paid: partialInput.trim() })}
              className={buttonClass("primary", "sm")}
            >
              Save payment
            </button>
            <button type="button" onClick={() => setPartialOpen(false)} className={buttonClass("ghost", "sm")}>
              Cancel
            </button>
          </div>
        )}

        <div className="border-t border-line pt-3">
          {!inv.share_token ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-ink-500">Share a clean read-only link with your client (no login required).</p>
              <button type="button" disabled={shareBusy} onClick={() => void createShare()} className={buttonClass("secondary", "sm")}>
                <Icon name="external" size={14} /> {shareBusy ? "Creating…" : "Create share link"}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  readOnly
                  aria-label="Client share link"
                  value={shareUrl}
                  className="h-8 min-w-[180px] flex-1 rounded-md border border-line bg-white px-2.5 font-mono text-[11px] text-ink-700"
                />
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(shareUrl);
                    notify("Share link copied!", "success");
                  }}
                  className={buttonClass("secondary", "sm")}
                >
                  Copy
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Invoice ${inv.invoice_number ?? ""}: ${shareUrl}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass("secondary", "sm")}
                >
                  WhatsApp
                </a>
                <a
                  href={`mailto:?subject=${encodeURIComponent(`Invoice ${inv.invoice_number ?? ""}`)}&body=${encodeURIComponent(`Please view and download your invoice here:\n${shareUrl}`)}`}
                  className={buttonClass("secondary", "sm")}
                >
                  Email
                </a>
                <a href={shareUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("ghost", "sm")}>
                  Open
                </a>
                <button
                  type="button"
                  disabled={shareBusy}
                  onClick={() => void revokeShare()}
                  className={buttonClass("danger", "sm")}
                >
                  Revoke
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Audit trail */}
      <details className="group rounded-lg border border-line" open={inv.corrections.length > 0 && inv.corrections.length <= 5}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-ink-800">
          <span className="flex items-center gap-2">
            <Icon name="clock" size={16} className="text-ink-400" />
            Change history
            <span className="num rounded bg-ink-50 px-1.5 text-xs text-ink-500">{inv.corrections.length}</span>
          </span>
          <Icon name="chevronDown" size={16} className="text-ink-400 transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-line">
          {inv.corrections.length === 0 ? (
            <p className="px-4 py-3 text-sm text-ink-400">No one has changed this invoice. Every edit is recorded here with who made it and when.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {[...inv.corrections]
                .sort((a, b) => b.created_at.localeCompare(a.created_at))
                .map((c, idx) => (
                  <li key={idx} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                    <span className="w-28 shrink-0 font-semibold text-ink-800">{fieldLabel(c.field)}</span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <CorrectionValue field={c.field} value={c.old_value} />
                      <Icon name="arrowRight" size={13} className="text-ink-300" />
                      <CorrectionValue field={c.field} value={c.new_value} />
                    </span>
                    <span className="ml-auto text-xs text-ink-400">
                      {c.reviewer ? `${c.reviewer} · ` : ""}{formatDateTime(c.created_at)}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </div>
      </details>
    </div>
  );
}
