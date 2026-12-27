"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { api, errorMessage, type CreateInvoicePayload, type UploadResult } from "@/lib/api";
import { multiplyUnits, percentUnits, unitsToString } from "@/lib/decimal";
import { cx, groupDigits } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { Alert, buttonClass, Card, ErrorBox, inputClass, labelClass, Segmented, selectClass } from "@/components/ui";
import { InvoicePreview } from "./InvoicePreview";

const CURRENCIES = ["USD", "EUR", "GBP", "BDT", "CAD", "AUD"];

interface FormLine {
  key: number;
  description: string;
  quantity: string;
  unit_price: string;
}

let lineSeq = 0;
const nextLineKey = () => ++lineSeq;

function isoToday(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function emptyLine(): FormLine {
  return { key: nextLineKey(), description: "", quantity: "1", unit_price: "0.00" };
}

function defaultState() {
  return {
    invoice_number: "INV-2026-001",
    invoice_date: isoToday(0),
    due_date: isoToday(14),
    currency: "USD",
    supplier_name: "",
    supplier_details: "",
    customer_name: "",
    customer_details: "",
    tax_rate: "0",
    notes: "Payment due within 14 days. Thank you for your business.",
  };
}

function sampleState() {
  return {
    invoice_number: `INV-2026-${String(Math.floor(100 + Math.random() * 900))}`,
    invoice_date: isoToday(0),
    due_date: isoToday(14),
    currency: "USD",
    supplier_name: "Northstar Digital Studio",
    supplier_details: "100 Market St, Suite 400\nSan Francisco, CA 94105\nbilling@northstarstudio.example",
    customer_name: "Acme Robotics Inc.",
    customer_details: "55 Howard St, Floor 3\nSan Francisco, CA 94105\nap@acmerobotics.example",
    tax_rate: "10",
    notes: "Bank transfer preferred (Net 14).\nReference the invoice number on payment.",
  };
}

export function InvoiceBuilder() {
  const { notify } = useToast();
  const [form, setForm] = useState(defaultState);
  const [lines, setLines] = useState<FormLine[]>(() => [emptyLine()]);
  const [mobileTab, setMobileTab] = useState<"edit" | "preview">("edit");
  const [busy, setBusy] = useState<"download" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedDoc, setSavedDoc] = useState<UploadResult | null>(null);

  const totals = useMemo(() => {
    let subtotalUnits = BigInt(0);
    for (const l of lines) {
      const amt = multiplyUnits(l.quantity, l.unit_price);
      if (amt !== null && amt > BigInt(0)) subtotalUnits += amt;
    }
    const taxUnits = percentUnits(subtotalUnits, form.tax_rate);
    const totalUnits = subtotalUnits + taxUnits;
    return {
      subtotal: unitsToString(subtotalUnits),
      tax: unitsToString(taxUnits),
      total: unitsToString(totalUnits),
    };
  }, [lines, form.tax_rate]);

  function setField<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSavedDoc(null);
  }

  function updateLine(key: number, field: keyof Omit<FormLine, "key">, value: string) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, [field]: value } : l)));
    setSavedDoc(null);
  }

  function removeLine(key: number) {
    setLines((prev) => (prev.length <= 1 ? prev : prev.filter((l) => l.key !== key)));
    setSavedDoc(null);
  }

  function fillSample() {
    setForm(sampleState());
    setLines([
      { key: nextLineKey(), description: "Product UI/UX Design Sprint", quantity: "2", unit_price: "1500.00" },
      { key: nextLineKey(), description: "Next.js Frontend Implementation", quantity: "1", unit_price: "2400.00" },
      { key: nextLineKey(), description: "QA & Deployment Setup", quantity: "3", unit_price: "250.00" },
    ]);
    setError(null);
    setSavedDoc(null);
    notify("Sample invoice filled — ready to download or save.", "info");
  }

  function resetAll() {
    setForm(defaultState());
    setLines([emptyLine()]);
    setError(null);
    setSavedDoc(null);
  }

  function buildPayload(): CreateInvoicePayload | null {
    if (!form.invoice_number.trim()) {
      setError("Please enter an invoice number.");
      return null;
    }
    if (!form.supplier_name.trim()) {
      setError("Please enter the supplier (From) name.");
      return null;
    }
    if (!form.customer_name.trim()) {
      setError("Please enter the customer (Bill to) name.");
      return null;
    }
    const validLines = lines.filter((l) => l.description.trim() !== "");
    if (validLines.length === 0) {
      setError("Add at least one line item with a description.");
      return null;
    }
    for (const l of validLines) {
      const q = Number(l.quantity);
      const p = Number(l.unit_price);
      if (!Number.isFinite(q) || q <= 0) {
        setError(`Quantity must be greater than 0 for "${l.description}".`);
        return null;
      }
      if (!Number.isFinite(p) || p < 0) {
        setError(`Unit price must be 0 or higher for "${l.description}".`);
        return null;
      }
    }
    const tax = Number(form.tax_rate || "0");
    if (!Number.isFinite(tax) || tax < 0 || tax > 100) {
      setError("Tax rate must be between 0 and 100%.");
      return null;
    }
    return {
      invoice_number: form.invoice_number.trim(),
      invoice_date: form.invoice_date,
      due_date: form.due_date || null,
      currency: form.currency,
      supplier_name: form.supplier_name.trim(),
      supplier_details: form.supplier_details.trim() || null,
      customer_name: form.customer_name.trim(),
      customer_details: form.customer_details.trim() || null,
      tax_rate: String(tax),
      notes: form.notes.trim() || null,
      line_items: validLines.map((l) => ({
        description: l.description.trim(),
        quantity: l.quantity.trim(),
        unit_price: l.unit_price.trim(),
      })),
    };
  }

  async function handleDownload() {
    setError(null);
    const payload = buildPayload();
    if (!payload) return;
    setBusy("download");
    try {
      const blob = await api.generateInvoicePdf(payload);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${payload.invoice_number.replace(/[^\w.\-]/g, "_")}.pdf`;
      a.rel = "noopener";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("PDF invoice downloaded.", "success");
    } catch (e) {
      const msg = errorMessage(e);
      setError(msg);
      notify(msg, "error");
    } finally {
      setBusy(null);
    }
  }

  async function handleSave() {
    setError(null);
    setSavedDoc(null);
    const payload = buildPayload();
    if (!payload) return;
    setBusy("save");
    try {
      const res = await api.createAndSaveInvoice(payload);
      setSavedDoc(res);
      notify(`${res.filename} saved to DocDesk and queued for indexing.`, "success");
    } catch (e) {
      const msg = errorMessage(e);
      setError(msg);
      notify(msg, "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Top quick actions */}
      <div className="print-hidden flex flex-wrap items-center justify-between gap-3">
        <div className="xl:hidden">
          <Segmented<"edit" | "preview">
            label="Builder view"
            value={mobileTab}
            onChange={setMobileTab}
            options={[
              { id: "edit", label: "Edit form" },
              { id: "preview", label: "Live preview" },
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 xl:ml-auto">
          <button type="button" onClick={fillSample} className={buttonClass("secondary", "sm")}>
            <Icon name="pulse" size={14} />
            Fill sample
          </button>
          <button type="button" onClick={resetAll} className={buttonClass("ghost", "sm")}>
            <Icon name="refresh" size={14} />
            Reset
          </button>
        </div>
      </div>

      {error && <div className="print-hidden"><ErrorBox message={error} /></div>}

      {savedDoc && savedDoc.document_id && (
        <div className="print-hidden">
          <Alert
            tone="success"
            title="Invoice saved to DocDesk"
            action={
              <Link href={`/documents/${savedDoc.document_id}`} className={buttonClass("primary", "sm")}>
                Open document <Icon name="arrowRight" size={14} />
              </Link>
            }
          >
            {savedDoc.filename} has been generated and sent to your Documents pipeline for extraction, search, and cross-verification.
          </Alert>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Form column */}
        <div className={cx("print-hidden space-y-5", mobileTab === "preview" && "hidden xl:block")}>
          <Card title="Invoice details">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cb-num" className={labelClass}>Invoice number</label>
                <input
                  id="cb-num"
                  className={inputClass}
                  maxLength={128}
                  value={form.invoice_number}
                  onChange={(e) => setField("invoice_number", e.target.value)}
                  placeholder="INV-2026-001"
                />
              </div>
              <div>
                <label htmlFor="cb-cur" className={labelClass}>Currency</label>
                <select
                  id="cb-cur"
                  className={selectClass}
                  value={form.currency}
                  onChange={(e) => setField("currency", e.target.value)}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cb-date" className={labelClass}>Issue date</label>
                <input
                  id="cb-date"
                  type="date"
                  className={inputClass}
                  value={form.invoice_date}
                  onChange={(e) => setField("invoice_date", e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="cb-due" className={labelClass}>Due date</label>
                <input
                  id="cb-due"
                  type="date"
                  className={inputClass}
                  value={form.due_date}
                  onChange={(e) => setField("due_date", e.target.value)}
                />
              </div>
            </div>
          </Card>

          <Card title="Parties">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="space-y-3">
                <div>
                  <label htmlFor="cb-sup" className={labelClass}>From (Supplier)</label>
                  <input
                    id="cb-sup"
                    className={inputClass}
                    maxLength={512}
                    value={form.supplier_name}
                    onChange={(e) => setField("supplier_name", e.target.value)}
                    placeholder="Your company name"
                  />
                </div>
                <div>
                  <label htmlFor="cb-sup-d" className={labelClass}>Supplier details (optional)</label>
                  <textarea
                    id="cb-sup-d"
                    rows={3}
                    maxLength={500}
                    className={cx(inputClass, "h-auto py-2 leading-relaxed")}
                    value={form.supplier_details}
                    onChange={(e) => setField("supplier_details", e.target.value)}
                    placeholder={"Address\nEmail or phone"}
                  />
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <label htmlFor="cb-cust" className={labelClass}>Bill to (Customer)</label>
                  <input
                    id="cb-cust"
                    className={inputClass}
                    maxLength={512}
                    value={form.customer_name}
                    onChange={(e) => setField("customer_name", e.target.value)}
                    placeholder="Client company name"
                  />
                </div>
                <div>
                  <label htmlFor="cb-cust-d" className={labelClass}>Customer details (optional)</label>
                  <textarea
                    id="cb-cust-d"
                    rows={3}
                    maxLength={500}
                    className={cx(inputClass, "h-auto py-2 leading-relaxed")}
                    value={form.customer_details}
                    onChange={(e) => setField("customer_details", e.target.value)}
                    placeholder={"Address\nBilling email"}
                  />
                </div>
              </div>
            </div>
          </Card>

          <Card
            title="Line items"
            actions={
              <button
                type="button"
                className={buttonClass("secondary", "sm")}
                onClick={() => setLines((prev) => [...prev, emptyLine()])}
              >
                <Icon name="plus" size={14} /> Add row
              </button>
            }
          >
            <div className="space-y-3">
              {lines.map((l, idx) => {
                const amt = multiplyUnits(l.quantity, l.unit_price);
                return (
                  <div
                    key={l.key}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-line bg-paper/40 p-3 sm:grid-cols-[minmax(0,1fr)_76px_112px_92px_34px] sm:items-end"
                  >
                    <div>
                      <label htmlFor={`li-d-${l.key}`} className={labelClass}>
                        Description {lines.length > 1 ? `#${idx + 1}` : ""}
                      </label>
                      <input
                        id={`li-d-${l.key}`}
                        className={cx(inputClass, "h-9")}
                        maxLength={500}
                        value={l.description}
                        onChange={(e) => updateLine(l.key, "description", e.target.value)}
                        placeholder="Service or product"
                      />
                    </div>
                    <div>
                      <label htmlFor={`li-q-${l.key}`} className={labelClass}>Qty</label>
                      <input
                        id={`li-q-${l.key}`}
                        inputMode="decimal"
                        className={cx(inputClass, "num h-9 text-right")}
                        value={l.quantity}
                        onChange={(e) => updateLine(l.key, "quantity", e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor={`li-p-${l.key}`} className={labelClass}>Unit price</label>
                      <input
                        id={`li-p-${l.key}`}
                        inputMode="decimal"
                        className={cx(inputClass, "num h-9 text-right")}
                        value={l.unit_price}
                        onChange={(e) => updateLine(l.key, "unit_price", e.target.value)}
                      />
                    </div>
                    <div className="sm:text-right">
                      <span className={labelClass}>Amount</span>
                      <p className="num flex h-9 items-center text-sm font-semibold text-ink-900 sm:justify-end">
                        {amt !== null ? groupDigits(unitsToString(amt)) : "0.00"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLine(l.key)}
                      disabled={lines.length <= 1}
                      aria-label={`Remove line ${idx + 1}`}
                      className="grid h-9 w-9 place-items-center rounded-lg text-ink-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-[160px_minmax(0,1fr)] sm:items-end">
              <div>
                <label htmlFor="cb-tax" className={labelClass}>Tax rate (%)</label>
                <input
                  id="cb-tax"
                  inputMode="decimal"
                  className={cx(inputClass, "num h-9 text-right")}
                  value={form.tax_rate}
                  onChange={(e) => setField("tax_rate", e.target.value)}
                />
              </div>
              <dl className="flex flex-wrap items-center justify-end gap-x-6 gap-y-1 text-sm">
                <div>
                  <dt className="text-xs text-ink-400">Subtotal</dt>
                  <dd className="num font-medium text-ink-800">{form.currency} {groupDigits(totals.subtotal)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-400">Tax</dt>
                  <dd className="num font-medium text-ink-800">{form.currency} {groupDigits(totals.tax)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-400">Total</dt>
                  <dd className="num font-display text-lg font-bold text-ember-600">{form.currency} {groupDigits(totals.total)}</dd>
                </div>
              </dl>
            </div>
          </Card>

          <Card title="Notes & payment terms">
            <label htmlFor="cb-notes" className="sr-only">Notes</label>
            <textarea
              id="cb-notes"
              rows={3}
              maxLength={1000}
              className={cx(inputClass, "h-auto py-2 leading-relaxed")}
              value={form.notes}
              onChange={(e) => setField("notes", e.target.value)}
              placeholder="Bank details, payment terms, or thank-you message"
            />
          </Card>

          {/* Sticky action bar */}
          <div className="sticky bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center justify-end gap-2 rounded-lg border border-line bg-white/95 p-3 shadow-[var(--shadow-raised)] backdrop-blur lg:bottom-4">
            <button type="button" onClick={() => window.print()} className={buttonClass("ghost")}>
              <Icon name="printer" size={16} />
              Print
            </button>
            <button type="button" onClick={() => void handleDownload()} disabled={busy !== null} className={buttonClass("secondary")}>
              <Icon name="download" size={16} />
              {busy === "download" ? "Generating…" : "Download PDF"}
            </button>
            <button type="button" onClick={() => void handleSave()} disabled={busy !== null} className={buttonClass("accent")}>
              <Icon name="filePlus" size={16} />
              {busy === "save" ? "Saving…" : "Save to DocDesk"}
            </button>
          </div>
        </div>

        {/* Live A4 preview column */}
        <div className={cx("xl:sticky xl:top-6", mobileTab === "edit" && "hidden xl:block")}>
          <p className="print-hidden mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-400">
            Live A4 preview
          </p>
          <InvoicePreview
            data={{
              ...form,
              line_items: lines,
              subtotal: totals.subtotal,
              tax: totals.tax,
              total: totals.total,
            }}
          />
        </div>
      </div>
    </div>
  );
}
