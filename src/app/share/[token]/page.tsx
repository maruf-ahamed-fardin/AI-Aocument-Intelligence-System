"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, errorMessage, type PublicInvoiceOut } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { Icon, LogoMark } from "@/components/Icon";
import { Badge, buttonClass, ErrorBox, Loading, Money } from "@/components/ui";

export default function SharedInvoicePage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? "";
  const [inv, setInv] = useState<PublicInvoiceOut | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    let active = true;
    api
      .getSharedInvoice(token)
      .then((data) => {
        if (active) setInv(data);
      })
      .catch((e) => {
        if (active) setError(errorMessage(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Loading label="Loading shared invoice…" />
      </div>
    );
  }

  if (error || !inv) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <ErrorBox message={error || "This invoice link is invalid or has been revoked."} />
      </div>
    );
  }

  const isPaid = inv.payment_status === "paid";

  return (
    <div className="mx-auto max-w-3xl space-y-5 py-4 sm:py-8">
      {/* Top action strip */}
      <div className="print-hidden flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <LogoMark size={30} />
          <div>
            <p className="font-display text-sm font-bold text-ink-900">{inv.supplier_name || "DocDesk Invoice"}</p>
            <p className="text-xs text-ink-400">Read-only client invoice view</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => window.print()} className={buttonClass("secondary", "sm")}>
            <Icon name="printer" size={14} /> Print
          </button>
          <a
            href={api.sharedPdfUrl(token)}
            className={buttonClass("accent", "sm")}
            download={inv.filename}
          >
            <Icon name="download" size={14} />
            Download PDF{isPaid ? " (PAID)" : ""}
          </a>
        </div>
      </div>

      {/* Invoice sheet card */}
      <article className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-raised)]">
        <header className="flex flex-col gap-4 border-b border-line bg-paper/40 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-7">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-400">Invoice</p>
            <h1 className="font-display text-2xl font-bold text-ink-900">
              {inv.invoice_number || inv.filename}
            </h1>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge value={inv.payment_status} />
              {inv.paid_at && (
                <span className="text-xs text-ink-500">Settled {formatDate(inv.paid_at)}</span>
              )}
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:text-right">
            <div>
              <dt className="font-semibold uppercase tracking-wider text-ink-400">Issued</dt>
              <dd className="num mt-0.5 font-mono text-sm text-ink-800">{formatDate(inv.invoice_date)}</dd>
            </div>
            <div>
              <dt className="font-semibold uppercase tracking-wider text-ink-400">Due date</dt>
              <dd className="num mt-0.5 font-mono text-sm text-ink-800">{formatDate(inv.due_date)}</dd>
            </div>
          </dl>
        </header>

        {/* Parties */}
        <div className="grid grid-cols-1 gap-4 border-b border-line p-5 sm:grid-cols-2 sm:p-7">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">From</p>
            <p className="mt-1 text-sm font-semibold text-ink-900">{inv.supplier_name || "—"}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Bill to</p>
            <p className="mt-1 text-sm font-semibold text-ink-900">{inv.customer_name || "—"}</p>
          </div>
        </div>

        {/* Line items */}
        {inv.line_items.length > 0 && (
          <div className="border-b border-line">
            <ul className="divide-y divide-line md:hidden">
              {inv.line_items.map((li) => (
                <li key={li.position} className="space-y-1 px-5 py-3.5 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-medium text-ink-900">{li.description || "Item"}</span>
                    <Money amount={li.amount} currency={inv.currency} className="shrink-0 font-semibold text-ink-900" />
                  </div>
                  <p className="num text-xs text-ink-500">
                    Qty {li.quantity ?? "—"} × {li.unit_price ?? "—"}
                  </p>
                </li>
              ))}
            </ul>
            <table className="hidden w-full text-sm md:table">
              <thead className="bg-ink-50/50 text-left text-xs font-semibold uppercase tracking-wider text-ink-400">
                <tr className="border-b border-line">
                  <th scope="col" className="px-7 py-3 font-semibold">Description</th>
                  <th scope="col" className="px-3 py-3 text-right font-semibold">Qty</th>
                  <th scope="col" className="px-3 py-3 text-right font-semibold">Unit price</th>
                  <th scope="col" className="py-3 pl-3 pr-7 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {inv.line_items.map((li) => (
                  <tr key={li.position}>
                    <td className="px-7 py-3.5 text-ink-800">{li.description || "—"}</td>
                    <td className="num px-3 py-3.5 text-right text-ink-600">{li.quantity ?? "—"}</td>
                    <td className="num px-3 py-3.5 text-right text-ink-600">{li.unit_price ?? "—"}</td>
                    <td className="py-3.5 pl-3 pr-7 text-right">
                      <Money amount={li.amount} currency={inv.currency} className="font-semibold text-ink-900" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Totals */}
        <div className="flex justify-end p-5 sm:p-7">
          <dl className="w-full max-w-xs space-y-2 text-sm">
            <div className="flex items-center justify-between text-ink-600">
              <dt>Subtotal</dt>
              <dd><Money amount={inv.subtotal} currency={inv.currency} /></dd>
            </div>
            <div className="flex items-center justify-between text-ink-600">
              <dt>Tax</dt>
              <dd><Money amount={inv.tax} currency={inv.currency} /></dd>
            </div>
            <div className="flex items-center justify-between border-t border-line pt-2 font-display text-base font-bold text-ink-900">
              <dt>Total</dt>
              <dd><Money amount={inv.total} currency={inv.currency} /></dd>
            </div>
            <div className="flex items-center justify-between text-xs text-emerald-700">
              <dt>Paid</dt>
              <dd><Money amount={inv.amount_paid} currency={inv.currency} /></dd>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-ink-50 px-3 py-2 text-sm font-bold text-ink-900">
              <dt>Balance due</dt>
              <dd><Money amount={inv.balance_due} currency={inv.currency} /></dd>
            </div>
          </dl>
        </div>
      </article>
    </div>
  );
}
