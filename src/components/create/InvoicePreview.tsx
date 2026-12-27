"use client";

import { formatDate, groupDigits } from "@/lib/format";
import { multiplyUnits, unitsToString } from "@/lib/decimal";

export interface PreviewLine {
  description: string;
  quantity: string;
  unit_price: string;
}

export interface InvoicePreviewData {
  invoice_number: string;
  invoice_date: string;
  due_date: string;
  currency: string;
  supplier_name: string;
  supplier_details: string;
  customer_name: string;
  customer_details: string;
  tax_rate: string;
  notes: string;
  line_items: PreviewLine[];
  subtotal: string;
  tax: string;
  total: string;
}

export function InvoicePreview({ data }: { data: InvoicePreviewData }) {
  const cur = (data.currency || "USD").toUpperCase();
  const taxRateNum = Number(data.tax_rate || "0");
  const showTaxRate = Number.isFinite(taxRateNum) && taxRateNum > 0;

  return (
    <div
      className="invoice-sheet print-only-sheet overflow-hidden rounded-lg border border-[#e5e5e5] bg-[#ffffff] text-[#1c1c1c] shadow-[var(--shadow-raised)]"
      style={{ colorScheme: "light" }}
    >
      {/* Top brand bar */}
      <div className="h-1.5 w-full bg-[#4a38f5]" />

      <div className="space-y-7 p-6 sm:p-8">
        {/* Header */}
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-xl font-bold tracking-tight text-[#1c1c1c]">
              {data.supplier_name.trim() || "Your Company Name"}
            </h2>
            {data.supplier_details.trim() ? (
              <p className="whitespace-pre-line text-xs leading-relaxed text-[#595959]">
                {data.supplier_details}
              </p>
            ) : (
              <p className="text-xs italic text-[#959595]">Address, email or tax ID</p>
            )}
          </div>

          <div className="shrink-0 sm:text-right">
            <p className="font-display text-2xl font-bold tracking-tight text-[#4a38f5]">INVOICE</p>
            <dl className="mt-2 space-y-1 text-xs">
              <div className="flex justify-between gap-4 sm:justify-end">
                <dt className="text-[#595959]">Invoice #</dt>
                <dd className="num font-semibold text-[#1c1c1c]">{data.invoice_number.trim() || "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 sm:justify-end">
                <dt className="text-[#595959]">Issue date</dt>
                <dd className="num font-medium text-[#1c1c1c]">{formatDate(data.invoice_date)}</dd>
              </div>
              {data.due_date && (
                <div className="flex justify-between gap-4 sm:justify-end">
                  <dt className="text-[#595959]">Due date</dt>
                  <dd className="num font-medium text-[#1c1c1c]">{formatDate(data.due_date)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4 sm:justify-end">
                <dt className="text-[#595959]">Currency</dt>
                <dd className="font-semibold text-[#1c1c1c]">{cur}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Divider */}
        <hr className="border-[#e5e5e5]" />

        {/* Bill to */}
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#595959]">Bill to</p>
          <p className="font-display text-sm font-bold text-[#1c1c1c]">
            {data.customer_name.trim() || "Client Name"}
          </p>
          {data.customer_details.trim() ? (
            <p className="whitespace-pre-line text-xs leading-relaxed text-[#595959]">
              {data.customer_details}
            </p>
          ) : (
            <p className="text-xs italic text-[#959595]">Client address or email</p>
          )}
        </div>

        {/* Line items table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[360px] text-xs">
            <thead>
              <tr className="border-b border-[#dbdbdb] bg-[#f5f5f7] text-left text-[11px] font-bold uppercase tracking-wider text-[#595959]">
                <th scope="col" className="px-3 py-2">Description</th>
                <th scope="col" className="w-16 px-2 py-2 text-right">Qty</th>
                <th scope="col" className="w-24 px-2 py-2 text-right">Unit price</th>
                <th scope="col" className="w-24 px-3 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ebebeb]">
              {data.line_items.map((item, idx) => {
                const amtUnits = multiplyUnits(item.quantity, item.unit_price);
                const amt = amtUnits !== null ? groupDigits(unitsToString(amtUnits)) : "0.00";
                const priceUnits = multiplyUnits("1", item.unit_price);
                const unitPriceFmt = priceUnits !== null ? groupDigits(unitsToString(priceUnits)) : "0.00";
                return (
                  <tr key={idx} className={idx % 2 === 1 ? "bg-[#fafafa]" : ""}>
                    <td className="px-3 py-2.5 text-[#1c1c1c]">
                      {item.description.trim() || <span className="italic text-[#959595]">Line item</span>}
                    </td>
                    <td className="num px-2 py-2.5 text-right text-[#424242]">{item.quantity || "0"}</td>
                    <td className="num px-2 py-2.5 text-right text-[#424242]">{unitPriceFmt}</td>
                    <td className="num px-3 py-2.5 text-right font-semibold text-[#1c1c1c]">{amt}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="flex justify-end">
          <dl className="w-full max-w-[260px] space-y-2 text-xs">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#595959]">Subtotal</dt>
              <dd className="num font-medium text-[#1c1c1c]">{cur} {groupDigits(data.subtotal)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#595959]">Tax{showTaxRate ? ` (${data.tax_rate}%)` : ""}</dt>
              <dd className="num font-medium text-[#1c1c1c]">{cur} {groupDigits(data.tax)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 rounded-md border-t border-[#1c1c1c] bg-[#f5f5f7] px-3 py-2.5 text-sm font-bold">
              <dt className="text-[#1c1c1c]">Total</dt>
              <dd className="num text-[#4a38f5]">{cur} {groupDigits(data.total)}</dd>
            </div>
          </dl>
        </div>

        {/* Notes */}
        {data.notes.trim() && (
          <div className="border-t border-[#ebebeb] pt-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#595959]">Notes & payment terms</p>
            <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#595959]">{data.notes}</p>
          </div>
        )}
      </div>
    </div>
  );
}
