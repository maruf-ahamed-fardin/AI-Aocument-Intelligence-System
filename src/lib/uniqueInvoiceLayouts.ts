/**
 * 10 structurally unique full-page invoice layouts (Sidebar Split, Diagonal Ribbon, Perforated Stub,
 * Double Frame, Editorial Spread, Bento Grid, Left Spine Ledger, Organic Wave, Neo-Brutalist,
 * and Boutique Receipt). Pure HTML tables + inline CSS + safe inline SVG so they render identically
 * in browser iframes and backend PyMuPDF Story PDF generation.
 */
import type { DesignConfig, InvoiceRenderData, SectionType, TemplateId } from "./invoiceTemplates";

export type UniqueTemplateId =
  | "sidebar"
  | "ribbon"
  | "ticket"
  | "frame"
  | "magazine"
  | "bento"
  | "ledger"
  | "wave"
  | "brutalist"
  | "receipt";

export const UNIQUE_TEMPLATE_IDS = new Set<string>([
  "sidebar",
  "ribbon",
  "ticket",
  "frame",
  "magazine",
  "bento",
  "ledger",
  "wave",
  "brutalist",
  "receipt",
]);

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escMl(value: string): string {
  return esc(value).replace(/\r?\n/g, "<br/>");
}

function isVisible(design: DesignConfig, id: SectionType): boolean {
  const sec = design.sections.find((s) => s.id === id);
  return sec ? sec.visible : true;
}

function itemRows(
  data: InvoiceRenderData,
  opts: {
    cellPad: string;
    borderCss: string;
    altBg?: string;
    numbered?: boolean;
    accent?: string;
  },
): string {
  return data.line_items
    .map((li, idx) => {
      const bg = opts.altBg && idx % 2 === 1 ? `background:${opts.altBg};` : "";
      const numPrefix = opts.numbered
        ? `<span style="color:${opts.accent ?? "#666"};font-weight:700;margin-right:8px;">${String(idx + 1).padStart(2, "0")}</span>`
        : "";
      return `<tr style="${bg}">
        <td style="padding:${opts.cellPad};${opts.borderCss}color:#111827;text-align:left;">${numPrefix}${esc(li.description || "Line item")}</td>
        <td style="padding:${opts.cellPad};${opts.borderCss}color:#374151;text-align:right;width:58px;">${esc(li.quantity || "0")}</td>
        <td style="padding:${opts.cellPad};${opts.borderCss}color:#374151;text-align:right;width:90px;">${esc(li.unit_price || "0.00")}</td>
        <td style="padding:${opts.cellPad};${opts.borderCss}color:#111827;font-weight:700;text-align:right;width:94px;">${esc(li.amount || "0.00")}</td>
      </tr>`;
    })
    .join("");
}

function taxLabel(data: InvoiceRenderData): string {
  const n = Number(data.tax_rate || "0");
  return Number.isFinite(n) && n > 0 ? `Tax (${esc(data.tax_rate)}%)` : "Tax";
}

function fakeBarcodeHtml(color = "#111111"): string {
  const widths = [3, 1, 2, 1, 3, 2, 1, 2, 1, 3, 1, 2, 2, 1, 3, 1, 2, 1, 2, 3, 1, 2, 1, 3, 1, 2, 2, 1];
  const bars = widths
    .map(
      (w, i) =>
        `<td style="width:${w * 2}px;height:28px;background:${i % 2 === 0 ? color : "transparent"};padding:0;"></td>`,
    )
    .join("");
  return `<table cellpadding="0" cellspacing="0" align="center" style="border-collapse:collapse;margin:8px auto 4px;"><tr>${bars}</tr></table>`;
}

export function renderUniqueLayoutBody(
  id: TemplateId,
  data: InvoiceRenderData,
  design: DesignConfig,
  opts: { accent: string; logo: string; cellPad: string },
): string {
  const { accent, logo, cellPad } = opts;
  const supName = esc(data.supplier_name || "Your Company");
  const supDetails = data.supplier_details ? escMl(data.supplier_details) : "";
  const custName = esc(data.customer_name || "Client Name");
  const custDetails = data.customer_details ? escMl(data.customer_details) : "";
  const num = esc(data.invoice_number || "—");
  const date = esc(data.invoice_date || "—");
  const due = data.due_date ? esc(data.due_date) : "";
  const cur = esc((data.currency || "USD").toUpperCase());
  const notes = data.notes ? escMl(data.notes) : "";
  const showHeader = isVisible(design, "header");
  const showParties = isVisible(design, "parties");
  const showItems = isVisible(design, "items");
  const showTotals = isVisible(design, "totals");
  const showNotes = isVisible(design, "notes");
  const initials = (data.supplier_name || "CO")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

  // 1. SIDEBAR SPLIT — Full-height 32% dark sidebar + 68% clean right canvas
  if (id === "sidebar") {
    return `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;min-height:680px;">
      <tr>
        <td style="width:32%;background:${accent};color:#ffffff;padding:28px 20px;vertical-align:top;">
          ${logo}
          <div style="font-size:18px;font-weight:800;line-height:1.2;letter-spacing:-0.02em;color:#ffffff;">${supName}</div>
          ${supDetails ? `<div style="font-size:9.5px;color:rgba(255,255,255,0.78);margin-top:6px;line-height:1.5;">${supDetails}</div>` : ""}
          <div style="border-top:1px solid rgba(255,255,255,0.22);margin:20px 0;"></div>
          ${
            showHeader
              ? `<div style="font-size:8.5px;letter-spacing:0.16em;text-transform:uppercase;color:rgba(255,255,255,0.7);">Invoice No.</div>
                 <div style="font-size:13px;font-weight:700;margin:2px 0 12px;color:#ffffff;">${num}</div>
                 <div style="font-size:8.5px;letter-spacing:0.16em;text-transform:uppercase;color:rgba(255,255,255,0.7);">Issued</div>
                 <div style="font-size:11px;margin:2px 0 10px;color:#ffffff;">${date}</div>
                 ${due ? `<div style="font-size:8.5px;letter-spacing:0.16em;text-transform:uppercase;color:rgba(255,255,255,0.7);">Due Date</div><div style="font-size:11px;margin:2px 0 10px;color:#ffffff;">${due}</div>` : ""}`
              : ""
          }
          ${
            showParties
              ? `<div style="border-top:1px solid rgba(255,255,255,0.22);margin:16px 0;"></div>
                 <div style="font-size:8.5px;letter-spacing:0.16em;text-transform:uppercase;color:rgba(255,255,255,0.7);">Bill To</div>
                 <div style="font-size:12px;font-weight:700;margin-top:4px;color:#ffffff;">${custName}</div>
                 ${custDetails ? `<div style="font-size:9.5px;color:rgba(255,255,255,0.78);margin-top:3px;line-height:1.45;">${custDetails}</div>` : ""}`
              : ""
          }
          ${
            showTotals
              ? `<div style="margin-top:26px;background:rgba(0,0,0,0.22);border-radius:6px;padding:12px 14px;">
                   <div style="font-size:8.5px;letter-spacing:0.14em;text-transform:uppercase;color:rgba(255,255,255,0.75);">Total Due</div>
                   <div style="font-size:17px;font-weight:800;margin-top:4px;color:#ffffff;">${cur} ${esc(data.total)}</div>
                 </div>`
              : ""
          }
        </td>
        <td style="width:68%;padding:28px 26px;vertical-align:top;background:#ffffff;">
          <div style="font-size:26px;font-weight:800;letter-spacing:-0.03em;color:#111827;margin-bottom:4px;">INVOICE</div>
          <div style="font-size:10px;color:#6b7280;margin-bottom:22px;">Statement of services &amp; charges (${cur})</div>
          ${
            showItems
              ? `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:10.5px;margin-bottom:18px;">
                   <thead>
                     <tr style="border-bottom:2px solid #111827;color:#4b5563;">
                       <th style="padding:${cellPad};text-align:left;font-size:9px;letter-spacing:0.08em;text-transform:uppercase;">Description</th>
                       <th style="padding:${cellPad};text-align:right;font-size:9px;letter-spacing:0.08em;text-transform:uppercase;width:58px;">Qty</th>
                       <th style="padding:${cellPad};text-align:right;font-size:9px;letter-spacing:0.08em;text-transform:uppercase;width:90px;">Rate</th>
                       <th style="padding:${cellPad};text-align:right;font-size:9px;letter-spacing:0.08em;text-transform:uppercase;width:94px;">Amount</th>
                     </tr>
                   </thead>
                   <tbody>${itemRows(data, { cellPad, borderCss: "border-bottom:1px solid #e5e7eb;" })}</tbody>
                 </table>`
              : ""
          }
          ${
            showTotals
              ? `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:10.5px;margin-bottom:20px;">
                   <tr><td style="width:50%;"></td><td style="padding:4px 8px;color:#6b7280;">Subtotal</td><td style="padding:4px 8px;text-align:right;font-weight:600;color:#111827;">${cur} ${esc(data.subtotal)}</td></tr>
                   <tr><td></td><td style="padding:4px 8px;color:#6b7280;">${taxLabel(data)}</td><td style="padding:4px 8px;text-align:right;font-weight:600;color:#111827;">${cur} ${esc(data.tax)}</td></tr>
                   <tr><td></td><td style="padding:8px;border-top:2px solid ${accent};font-weight:800;color:#111827;">Total Due</td><td style="padding:8px;border-top:2px solid ${accent};text-align:right;font-weight:800;font-size:13px;color:${accent};">${cur} ${esc(data.total)}</td></tr>
                 </table>`
              : ""
          }
          ${
            showNotes && notes
              ? `<div style="margin-top:24px;border-left:3px solid ${accent};background:#f8fafc;padding:10px 14px;font-size:9.5px;color:#475569;line-height:1.5;">
                   <div style="font-size:8.5px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${accent};margin-bottom:2px;">Payment Notes</div>
                   ${notes}
                 </div>`
              : ""
          }
        </td>
      </tr>
    </table>`;
  }

  // 2. DIAGONAL RIBBON — Geometric angled header + 4-box KPI strip
  if (id === "ribbon") {
    return `<div style="position:relative;overflow:hidden;">
      ${
        showHeader
          ? `<div style="background:${accent};color:#ffffff;padding:24px 28px 34px;border-bottom:6px solid #111827;">
               <table width="100%" cellpadding="0" cellspacing="0">
                 <tr>
                   <td style="vertical-align:top;">
                     ${logo}
                     <div style="font-size:21px;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">${supName}</div>
                     ${supDetails ? `<div style="font-size:10px;color:rgba(255,255,255,0.85);margin-top:4px;line-height:1.45;">${supDetails}</div>` : ""}
                   </td>
                   <td style="vertical-align:top;text-align:right;">
                     <div style="display:inline-block;background:#111827;color:#ffffff;padding:6px 14px;font-size:11px;font-weight:800;letter-spacing:0.16em;">INVOICE</div>
                   </td>
                 </tr>
               </table>
             </div>
             <div style="padding:0 24px;margin-top:-18px;margin-bottom:20px;">
               <table width="100%" cellpadding="0" cellspacing="6" style="border-collapse:separate;">
                 <tr>
                   <td style="width:25%;background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;">
                     <div style="font-size:8.5px;text-transform:uppercase;letter-spacing:0.12em;color:#64748b;">Invoice #</div>
                     <div style="font-size:11.5px;font-weight:700;color:#0f172a;margin-top:2px;">${num}</div>
                   </td>
                   <td style="width:25%;background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;">
                     <div style="font-size:8.5px;text-transform:uppercase;letter-spacing:0.12em;color:#64748b;">Issued</div>
                     <div style="font-size:11.5px;font-weight:700;color:#0f172a;margin-top:2px;">${date}</div>
                   </td>
                   <td style="width:25%;background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;">
                     <div style="font-size:8.5px;text-transform:uppercase;letter-spacing:0.12em;color:#64748b;">Due Date</div>
                     <div style="font-size:11.5px;font-weight:700;color:#0f172a;margin-top:2px;">${due || date}</div>
                   </td>
                   <td style="width:25%;background:#111827;border-radius:6px;padding:10px 12px;">
                     <div style="font-size:8.5px;text-transform:uppercase;letter-spacing:0.12em;color:#94a3b8;">Amount Due</div>
                     <div style="font-size:12px;font-weight:800;color:#ffffff;margin-top:2px;">${cur} ${esc(data.total)}</div>
                   </td>
                 </tr>
               </table>
             </div>`
          : ""
      }
      <div style="padding:4px 28px 26px;">
        ${
          showParties
            ? `<div style="margin-bottom:18px;padding-bottom:12px;border-bottom:1px solid #e2e8f0;">
                 <div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;color:${accent};">Billed To</div>
                 <div style="font-size:13.5px;font-weight:700;color:#0f172a;margin-top:3px;">${custName}</div>
                 ${custDetails ? `<div style="font-size:10px;color:#475569;margin-top:2px;line-height:1.45;">${custDetails}</div>` : ""}
               </div>`
            : ""
        }
        ${
          showItems
            ? `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:10.5px;margin-bottom:18px;">
                 <thead>
                   <tr style="background:#f1f5f9;color:#334155;">
                     <th style="padding:${cellPad};text-align:left;font-size:9px;letter-spacing:0.08em;text-transform:uppercase;border-bottom:2px solid ${accent};">Description</th>
                     <th style="padding:${cellPad};text-align:right;font-size:9px;letter-spacing:0.08em;text-transform:uppercase;border-bottom:2px solid ${accent};width:58px;">Qty</th>
                     <th style="padding:${cellPad};text-align:right;font-size:9px;letter-spacing:0.08em;text-transform:uppercase;border-bottom:2px solid ${accent};width:90px;">Unit Price</th>
                     <th style="padding:${cellPad};text-align:right;font-size:9px;letter-spacing:0.08em;text-transform:uppercase;border-bottom:2px solid ${accent};width:94px;">Amount</th>
                   </tr>
                 </thead>
                 <tbody>${itemRows(data, { cellPad, borderCss: "border-bottom:1px solid #e2e8f0;", altBg: "#f8fafc" })}</tbody>
               </table>`
            : ""
        }
        ${
          showTotals
            ? `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:11px;margin-bottom:18px;">
                 <tr><td style="width:55%;"></td><td style="padding:5px 10px;color:#64748b;">Subtotal</td><td style="padding:5px 10px;text-align:right;color:#0f172a;">${cur} ${esc(data.subtotal)}</td></tr>
                 <tr><td></td><td style="padding:5px 10px;color:#64748b;">${taxLabel(data)}</td><td style="padding:5px 10px;text-align:right;color:#0f172a;">${cur} ${esc(data.tax)}</td></tr>
                 <tr><td></td><td style="padding:9px 12px;background:${accent};color:#ffffff;font-weight:800;">TOTAL</td><td style="padding:9px 12px;background:${accent};color:#ffffff;text-align:right;font-weight:800;">${cur} ${esc(data.total)}</td></tr>
               </table>`
            : ""
        }
        ${showNotes && notes ? `<div style="font-size:9.5px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:10px;line-height:1.5;">${notes}</div>` : ""}
      </div>
    </div>`;
  }

  // 3. PERFORATED TICKET STUB — Detachable voucher top + dashed cut line + barcode
  if (id === "ticket") {
    return `<div style="padding:20px 22px;">
      <div style="border:1.5px solid #cbd5e1;border-radius:10px;overflow:hidden;background:#ffffff;">
        ${
          showHeader
            ? `<table width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;padding:18px 22px;">
                 <tr>
                   <td style="vertical-align:top;padding:18px 22px;">
                     ${logo}
                     <div style="font-size:9px;font-weight:700;letter-spacing:0.16em;color:${accent};text-transform:uppercase;">Payment Voucher</div>
                     <div style="font-size:19px;font-weight:800;color:#0f172a;margin-top:3px;">${supName}</div>
                     <div style="font-size:10px;color:#64748b;margin-top:3px;">Invoice ${num} &nbsp;·&nbsp; ${date}${due ? ` &nbsp;·&nbsp; Due ${due}` : ""}</div>
                   </td>
                   <td style="vertical-align:middle;text-align:right;padding:18px 22px;width:36%;">
                     <div style="display:inline-block;background:${accent};color:#ffffff;border-radius:8px;padding:10px 16px;text-align:right;">
                       <div style="font-size:8.5px;letter-spacing:0.14em;text-transform:uppercase;opacity:0.85;">Amount Due</div>
                       <div style="font-size:18px;font-weight:800;margin-top:2px;">${cur} ${esc(data.total)}</div>
                     </div>
                   </td>
                 </tr>
               </table>`
            : ""
        }
        <div style="border-top:2px dashed #94a3b8;padding:4px 20px;background:#ffffff;text-align:center;font-size:8.5px;letter-spacing:0.18em;color:#94a3b8;text-transform:uppercase;">
          ✂ &nbsp; retain lower portion for your records &nbsp; ✂
        </div>
        <div style="padding:18px 22px 20px;">
          ${
            showParties
              ? `<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:16px;font-size:10px;">
                   <tr>
                     <td style="width:50%;vertical-align:top;padding-right:10px;">
                       <div style="font-size:8.5px;font-weight:700;letter-spacing:0.14em;color:#64748b;text-transform:uppercase;">From</div>
                       <div style="font-weight:700;color:#0f172a;margin-top:2px;">${supName}</div>
                       ${supDetails ? `<div style="color:#475569;margin-top:2px;line-height:1.4;">${supDetails}</div>` : ""}
                     </td>
                     <td style="width:50%;vertical-align:top;padding-left:10px;">
                       <div style="font-size:8.5px;font-weight:700;letter-spacing:0.14em;color:#64748b;text-transform:uppercase;">Bill To</div>
                       <div style="font-weight:700;color:#0f172a;margin-top:2px;">${custName}</div>
                       ${custDetails ? `<div style="color:#475569;margin-top:2px;line-height:1.4;">${custDetails}</div>` : ""}
                     </td>
                   </tr>
                 </table>`
              : ""
          }
          ${
            showItems
              ? `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:10.5px;margin-bottom:14px;">
                   <thead>
                     <tr style="border-top:1px solid #cbd5e1;border-bottom:1px solid #cbd5e1;color:#475569;">
                       <th style="padding:${cellPad};text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:0.08em;">Item</th>
                       <th style="padding:${cellPad};text-align:right;font-size:9px;text-transform:uppercase;width:58px;">Qty</th>
                       <th style="padding:${cellPad};text-align:right;font-size:9px;text-transform:uppercase;width:90px;">Rate</th>
                       <th style="padding:${cellPad};text-align:right;font-size:9px;text-transform:uppercase;width:94px;">Amount</th>
                     </tr>
                   </thead>
                   <tbody>${itemRows(data, { cellPad, borderCss: "border-bottom:1px dashed #e2e8f0;" })}</tbody>
                 </table>`
              : ""
          }
          ${
            showTotals
              ? `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:10.5px;margin-bottom:14px;">
                   <tr><td style="width:56%;"></td><td style="padding:3px 8px;color:#64748b;">Subtotal</td><td style="padding:3px 8px;text-align:right;">${cur} ${esc(data.subtotal)}</td></tr>
                   <tr><td></td><td style="padding:3px 8px;color:#64748b;">${taxLabel(data)}</td><td style="padding:3px 8px;text-align:right;">${cur} ${esc(data.tax)}</td></tr>
                   <tr><td></td><td style="padding:8px;border-top:1.5px solid #0f172a;font-weight:800;">Total</td><td style="padding:8px;border-top:1.5px solid #0f172a;text-align:right;font-weight:800;color:${accent};">${cur} ${esc(data.total)}</td></tr>
                 </table>`
              : ""
          }
          ${showNotes && notes ? `<div style="font-size:9.5px;color:#64748b;text-align:center;border-top:1px solid #e2e8f0;padding-top:10px;line-height:1.45;">${notes}</div>` : ""}
          <div style="margin-top:12px;text-align:center;">
            ${fakeBarcodeHtml("#334155")}
            <div style="font-size:8.5px;letter-spacing:0.22em;color:#64748b;font-family:monospace;">${num}</div>
          </div>
        </div>
      </div>
    </div>`;
  }

  // 4. DOUBLE FRAME — Architectural double-border prestige frame + monogram crest
  if (id === "frame") {
    return `<div style="padding:18px;">
      <div style="border:2px solid #1c1917;padding:5px;">
        <div style="border:1px solid ${accent};padding:26px 28px;background:#fffef9;">
          ${
            showHeader
              ? `<div style="text-align:center;margin-bottom:20px;">
                   ${
                     logo
                       ? `<div style="display:inline-block;">${logo}</div>`
                       : `<div style="display:inline-block;width:44px;height:44px;line-height:42px;border:2px solid ${accent};border-radius:99px;font-weight:800;font-size:15px;color:${accent};margin-bottom:8px;">${esc(initials)}</div>`
                   }
                   <div style="font-size:21px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#1c1917;">${supName}</div>
                   ${supDetails ? `<div style="font-size:9.5px;color:#57534e;margin-top:3px;line-height:1.5;">${supDetails}</div>` : ""}
                   <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;border-top:1px solid #d6d3d1;border-bottom:1px solid #d6d3d1;font-size:9.5px;text-transform:uppercase;letter-spacing:0.12em;">
                     <tr>
                       <td style="padding:7px 4px;text-align:left;color:#57534e;">No. <strong style="color:#1c1917;">${num}</strong></td>
                       <td style="padding:7px 4px;text-align:center;color:${accent};font-weight:700;">Official Invoice</td>
                       <td style="padding:7px 4px;text-align:right;color:#57534e;">${date}${due ? ` · Due ${due}` : ""}</td>
                     </tr>
                   </table>
                 </div>`
              : ""
          }
          ${
            showParties
              ? `<div style="text-align:center;margin-bottom:20px;">
                   <div style="font-size:9px;letter-spacing:0.16em;text-transform:uppercase;color:#78716c;">Addressed To</div>
                   <div style="font-size:14px;font-weight:700;color:#1c1917;margin-top:3px;">${custName}</div>
                   ${custDetails ? `<div style="font-size:9.5px;color:#57534e;margin-top:2px;line-height:1.45;">${custDetails}</div>` : ""}
                 </div>`
              : ""
          }
          ${
            showItems
              ? `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:10.5px;margin-bottom:18px;">
                   <thead>
                     <tr style="border-top:1.5px solid #1c1917;border-bottom:1.5px solid #1c1917;color:#1c1917;">
                       <th style="padding:${cellPad};text-align:left;font-size:9px;letter-spacing:0.12em;text-transform:uppercase;">Particulars</th>
                       <th style="padding:${cellPad};text-align:right;font-size:9px;letter-spacing:0.12em;text-transform:uppercase;width:58px;">Qty</th>
                       <th style="padding:${cellPad};text-align:right;font-size:9px;letter-spacing:0.12em;text-transform:uppercase;width:90px;">Rate</th>
                       <th style="padding:${cellPad};text-align:right;font-size:9px;letter-spacing:0.12em;text-transform:uppercase;width:94px;">Amount</th>
                     </tr>
                   </thead>
                   <tbody>${itemRows(data, { cellPad, borderCss: "border-bottom:1px solid #e7e5e4;" })}</tbody>
                 </table>`
              : ""
          }
          ${
            showTotals
              ? `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:10.5px;margin-bottom:18px;">
                   <tr><td style="width:52%;"></td><td style="padding:4px 8px;color:#57534e;">Subtotal</td><td style="padding:4px 8px;text-align:right;">${cur} ${esc(data.subtotal)}</td></tr>
                   <tr><td></td><td style="padding:4px 8px;color:#57534e;">${taxLabel(data)}</td><td style="padding:4px 8px;text-align:right;">${cur} ${esc(data.tax)}</td></tr>
                   <tr><td></td><td style="padding:9px 8px;border-top:1px solid #1c1917;border-bottom:3px double #1c1917;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">Balance Due</td><td style="padding:9px 8px;border-top:1px solid #1c1917;border-bottom:3px double #1c1917;text-align:right;font-weight:800;font-size:13px;color:${accent};">${cur} ${esc(data.total)}</td></tr>
                 </table>`
              : ""
          }
          ${
            showNotes
              ? `<table width="100%" cellpadding="0" cellspacing="0" style="margin-top:22px;font-size:9.5px;color:#57534e;">
                   <tr>
                     <td style="width:62%;vertical-align:bottom;line-height:1.5;">${notes || ""}</td>
                     <td style="width:38%;vertical-align:bottom;text-align:center;">
                       <div style="border-top:1px solid ${accent};padding-top:5px;font-size:8.5px;letter-spacing:0.14em;text-transform:uppercase;color:#1c1917;">Authorized Signature</div>
                     </td>
                   </tr>
                 </table>`
              : ""
          }
        </div>
      </div>
    </div>`;
  }

  // 5. EDITORIAL SPREAD — Giant headline + Hero Total top-right + asymmetric 34/66 split
  if (id === "magazine") {
    return `<div style="padding:26px 28px;background:#ffffff;">
      ${
        showHeader
          ? `<table width="100%" cellpadding="0" cellspacing="0" style="border-bottom:3px solid #111827;padding-bottom:16px;margin-bottom:22px;">
               <tr>
                 <td style="vertical-align:bottom;">
                   <div style="font-size:40px;font-weight:900;line-height:0.95;letter-spacing:-0.05em;color:#111827;">INVOICE</div>
                   <div style="font-size:11px;color:${accent};font-weight:700;letter-spacing:0.12em;text-transform:uppercase;margin-top:8px;">${supName} &nbsp;/&nbsp; ${num}</div>
                 </td>
                 <td style="vertical-align:bottom;text-align:right;width:40%;">
                   <div style="background:#f3f4f6;border-right:5px solid ${accent};padding:12px 16px;">
                     <div style="font-size:8.5px;letter-spacing:0.14em;text-transform:uppercase;color:#6b7280;">Total Payable</div>
                     <div style="font-size:21px;font-weight:900;color:#111827;margin-top:2px;">${cur} ${esc(data.total)}</div>
                     <div style="font-size:9.5px;color:#6b7280;margin-top:2px;">Due ${due || date}</div>
                   </div>
                 </td>
               </tr>
             </table>`
          : ""
      }
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        <tr>
          <td style="width:32%;padding-right:20px;vertical-align:top;border-right:1px solid #e5e7eb;">
            ${logo}
            ${
              showParties
                ? `<div style="margin-bottom:18px;">
                     <div style="font-size:8.5px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${accent};">From</div>
                     <div style="font-size:12px;font-weight:700;color:#111827;margin-top:3px;">${supName}</div>
                     ${supDetails ? `<div style="font-size:9.5px;color:#52525b;margin-top:2px;line-height:1.45;">${supDetails}</div>` : ""}
                   </div>
                   <div style="margin-bottom:18px;">
                     <div style="font-size:8.5px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${accent};">Prepared For</div>
                     <div style="font-size:12px;font-weight:700;color:#111827;margin-top:3px;">${custName}</div>
                     ${custDetails ? `<div style="font-size:9.5px;color:#52525b;margin-top:2px;line-height:1.45;">${custDetails}</div>` : ""}
                   </div>`
                : ""
            }
            <div style="font-size:9px;color:#6b7280;line-height:1.6;">
              <div><strong>Issued:</strong> ${date}</div>
              ${due ? `<div><strong>Due:</strong> ${due}</div>` : ""}
              <div><strong>Currency:</strong> ${cur}</div>
            </div>
          </td>
          <td style="width:68%;padding-left:20px;vertical-align:top;">
            ${
              showItems
                ? `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:10.5px;margin-bottom:16px;">
                     <thead>
                       <tr style="border-bottom:1.5px solid #111827;color:#111827;">
                         <th style="padding:${cellPad};text-align:left;font-size:8.5px;letter-spacing:0.1em;text-transform:uppercase;">Deliverable</th>
                         <th style="padding:${cellPad};text-align:right;font-size:8.5px;width:50px;">Qty</th>
                         <th style="padding:${cellPad};text-align:right;font-size:8.5px;width:82px;">Unit</th>
                         <th style="padding:${cellPad};text-align:right;font-size:8.5px;width:86px;">Total</th>
                       </tr>
                     </thead>
                     <tbody>${itemRows(data, { cellPad, borderCss: "border-bottom:1px solid #f1f5f9;" })}</tbody>
                   </table>`
                : ""
            }
            ${
              showTotals
                ? `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:10.5px;margin-bottom:18px;">
                     <tr><td style="width:45%;"></td><td style="padding:4px 6px;color:#6b7280;">Subtotal</td><td style="padding:4px 6px;text-align:right;">${cur} ${esc(data.subtotal)}</td></tr>
                     <tr><td></td><td style="padding:4px 6px;color:#6b7280;">${taxLabel(data)}</td><td style="padding:4px 6px;text-align:right;">${cur} ${esc(data.tax)}</td></tr>
                     <tr><td></td><td style="padding:8px 6px;border-top:2px solid #111827;font-weight:800;">Grand Total</td><td style="padding:8px 6px;border-top:2px solid #111827;text-align:right;font-weight:900;font-size:13px;color:${accent};">${cur} ${esc(data.total)}</td></tr>
                   </table>`
                : ""
            }
            ${showNotes && notes ? `<div style="font-size:9.5px;color:#52525b;border-top:1px solid #e5e7eb;padding-top:10px;line-height:1.5;">${notes}</div>` : ""}
          </td>
        </tr>
      </table>
    </div>`;
  }

  // 6. BENTO GRID — Modern rounded modular dashboard tiles
  if (id === "bento") {
    return `<div style="padding:18px;background:#f4f4f6;">
      ${
        showHeader
          ? `<table width="100%" cellpadding="0" cellspacing="8" style="border-collapse:separate;margin-bottom:2px;">
               <tr>
                 <td style="width:62%;background:#18181b;color:#ffffff;border-radius:12px;padding:18px 20px;vertical-align:top;">
                   ${logo}
                   <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;">${supName}</div>
                   ${supDetails ? `<div style="font-size:9.5px;color:#a1a1aa;margin-top:4px;line-height:1.45;">${supDetails}</div>` : ""}
                 </td>
                 <td style="width:38%;background:${accent};color:#ffffff;border-radius:12px;padding:18px 20px;vertical-align:middle;text-align:right;">
                   <div style="font-size:9px;letter-spacing:0.16em;text-transform:uppercase;opacity:0.85;">Total Due</div>
                   <div style="font-size:21px;font-weight:900;margin-top:4px;">${cur} ${esc(data.total)}</div>
                   <div style="font-size:9.5px;opacity:0.85;margin-top:4px;">${num}</div>
                 </td>
               </tr>
             </table>`
          : ""
      }
      ${
        showParties
          ? `<table width="100%" cellpadding="0" cellspacing="8" style="border-collapse:separate;margin-bottom:2px;">
               <tr>
                 <td style="width:38%;background:#ffffff;border:1px solid #e4e4e7;border-radius:10px;padding:12px 14px;vertical-align:top;">
                   <div style="font-size:8.5px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${accent};">Bill To</div>
                   <div style="font-size:12px;font-weight:700;color:#18181b;margin-top:3px;">${custName}</div>
                   ${custDetails ? `<div style="font-size:9.5px;color:#52525b;margin-top:2px;line-height:1.4;">${custDetails}</div>` : ""}
                 </td>
                 <td style="width:31%;background:#ffffff;border:1px solid #e4e4e7;border-radius:10px;padding:12px 14px;vertical-align:top;">
                   <div style="font-size:8.5px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#71717a;">Issue Date</div>
                   <div style="font-size:12.5px;font-weight:700;color:#18181b;margin-top:4px;">${date}</div>
                   <div style="font-size:9px;color:#71717a;margin-top:4px;">Currency: ${cur}</div>
                 </td>
                 <td style="width:31%;background:#ffffff;border:1px solid #e4e4e7;border-radius:10px;padding:12px 14px;vertical-align:top;">
                   <div style="font-size:8.5px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#71717a;">Due Date</div>
                   <div style="font-size:12.5px;font-weight:700;color:${accent};margin-top:4px;">${due || date}</div>
                   <div style="font-size:9px;color:#71717a;margin-top:4px;">Ref: ${num}</div>
                 </td>
               </tr>
             </table>`
          : ""
      }
      ${
        showItems
          ? `<div style="padding:0 8px;margin-bottom:8px;">
               <div style="background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;overflow:hidden;">
                 <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:10.5px;">
                   <thead>
                     <tr style="background:#fafafa;color:#52525b;">
                       <th style="padding:${cellPad};text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:0.08em;border-bottom:1px solid #e4e4e7;">Description</th>
                       <th style="padding:${cellPad};text-align:right;font-size:9px;border-bottom:1px solid #e4e4e7;width:58px;">Qty</th>
                       <th style="padding:${cellPad};text-align:right;font-size:9px;border-bottom:1px solid #e4e4e7;width:90px;">Rate</th>
                       <th style="padding:${cellPad};text-align:right;font-size:9px;border-bottom:1px solid #e4e4e7;width:94px;">Amount</th>
                     </tr>
                   </thead>
                   <tbody>${itemRows(data, { cellPad, borderCss: "border-bottom:1px solid #f4f4f5;" })}</tbody>
                 </table>
               </div>
             </div>`
          : ""
      }
      <table width="100%" cellpadding="0" cellspacing="8" style="border-collapse:separate;">
        <tr>
          <td style="width:54%;background:#ffffff;border:1px solid #e4e4e7;border-radius:10px;padding:12px 14px;vertical-align:top;">
            ${showNotes ? `<div style="font-size:8.5px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#71717a;margin-bottom:4px;">Notes &amp; Terms</div><div style="font-size:9.5px;color:#52525b;line-height:1.45;">${notes || "Thank you for your business."}</div>` : ""}
          </td>
          <td style="width:46%;background:#ffffff;border:1px solid #e4e4e7;border-radius:10px;padding:12px 14px;vertical-align:top;">
            ${
              showTotals
                ? `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:10.5px;">
                     <tr><td style="padding:3px 0;color:#71717a;">Subtotal</td><td style="padding:3px 0;text-align:right;font-weight:600;">${cur} ${esc(data.subtotal)}</td></tr>
                     <tr><td style="padding:3px 0;color:#71717a;">${taxLabel(data)}</td><td style="padding:3px 0;text-align:right;font-weight:600;">${cur} ${esc(data.tax)}</td></tr>
                     <tr><td style="padding:7px 0 0;border-top:1.5px solid #18181b;font-weight:800;">Total</td><td style="padding:7px 0 0;border-top:1.5px solid #18181b;text-align:right;font-weight:900;color:${accent};font-size:13px;">${cur} ${esc(data.total)}</td></tr>
                   </table>`
                : ""
            }
          </td>
        </tr>
      </table>
    </div>`;
  }

  // 7. LEFT SPINE LEDGER — Bold vertical stripe down left edge + numbered 01/02/03 rows
  if (id === "ledger") {
    return `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
      <tr>
        <td style="width:14px;background:${accent};"></td>
        <td style="padding:26px 28px;vertical-align:top;background:#ffffff;">
          ${
            showHeader
              ? `<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;border-bottom:1px solid #e5e7eb;padding-bottom:14px;">
                   <tr>
                     <td style="vertical-align:top;">
                       ${logo}
                       <div style="font-size:21px;font-weight:800;color:#111827;">${supName}</div>
                       ${supDetails ? `<div style="font-size:10px;color:#6b7280;margin-top:4px;line-height:1.45;">${supDetails}</div>` : ""}
                     </td>
                     <td style="vertical-align:top;text-align:right;">
                       <div style="font-size:9px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:${accent};">Ledger Statement</div>
                       <div style="font-size:18px;font-weight:800;color:#111827;margin-top:2px;">${num}</div>
                       <div style="font-size:10px;color:#6b7280;margin-top:3px;">${date}${due ? ` → ${due}` : ""} · ${cur}</div>
                     </td>
                   </tr>
                 </table>`
              : ""
          }
          ${
            showParties
              ? `<div style="margin-bottom:18px;">
                   <span style="display:inline-block;background:${accent};color:#ffffff;font-size:8.5px;font-weight:700;padding:2px 8px;border-radius:3px;letter-spacing:0.12em;text-transform:uppercase;">Bill To</span>
                   <div style="font-size:13.5px;font-weight:700;color:#111827;margin-top:6px;">${custName}</div>
                   ${custDetails ? `<div style="font-size:10px;color:#595959;margin-top:2px;line-height:1.45;">${custDetails}</div>` : ""}
                 </div>`
              : ""
          }
          ${
            showItems
              ? `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:10.5px;margin-bottom:18px;">
                   <thead>
                     <tr style="border-bottom:2px solid #111827;color:#374151;">
                       <th style="padding:${cellPad};text-align:left;font-size:9px;letter-spacing:0.1em;text-transform:uppercase;">No. / Description</th>
                       <th style="padding:${cellPad};text-align:right;font-size:9px;width:58px;">Qty</th>
                       <th style="padding:${cellPad};text-align:right;font-size:9px;width:90px;">Rate</th>
                       <th style="padding:${cellPad};text-align:right;font-size:9px;width:94px;">Amount</th>
                     </tr>
                   </thead>
                   <tbody>${itemRows(data, { cellPad, borderCss: "border-bottom:1px solid #e5e7eb;", numbered: true, accent })}</tbody>
                 </table>`
              : ""
          }
          ${
            showTotals
              ? `<div style="background:#f8fafc;border-top:2px solid ${accent};padding:14px 16px;margin-bottom:18px;">
                   <table width="100%" cellpadding="0" cellspacing="0" style="font-size:11px;">
                     <tr>
                       <td style="color:#64748b;width:33%;">Subtotal<br/><strong style="color:#0f172a;font-size:12.5px;">${cur} ${esc(data.subtotal)}</strong></td>
                       <td style="color:#64748b;width:33%;">${taxLabel(data)}<br/><strong style="color:#0f172a;font-size:12.5px;">${cur} ${esc(data.tax)}</strong></td>
                       <td style="color:${accent};width:34%;text-align:right;font-weight:700;">AMOUNT DUE<br/><strong style="font-size:17px;">${cur} ${esc(data.total)}</strong></td>
                     </tr>
                   </table>
                 </div>`
              : ""
          }
          ${showNotes && notes ? `<div style="font-size:9.5px;color:#6b7280;line-height:1.5;">${notes}</div>` : ""}
        </td>
      </tr>
    </table>`;
  }

  // 8. ORGANIC WAVE — Curved inline-SVG wave header & matching footer wave
  if (id === "wave") {
    const waveTopSvg = `<svg viewBox="0 0 600 42" width="100%" height="36" preserveAspectRatio="none" style="display:block;margin-top:-1px;"><path d="M0,0 L600,0 L600,14 C460,46 180,-8 0,32 Z" fill="${accent}"/></svg>`;
    const waveBotSvg = `<svg viewBox="0 0 600 32" width="100%" height="26" preserveAspectRatio="none" style="display:block;"><path d="M0,18 C180,0 400,38 600,10 L600,32 L0,32 Z" fill="${accent}" fill-opacity="0.16"/></svg>`;
    return `<div style="background:#ffffff;">
      ${
        showHeader
          ? `<div style="background:${accent};color:#ffffff;padding:24px 28px 10px;">
               <table width="100%" cellpadding="0" cellspacing="0">
                 <tr>
                   <td style="vertical-align:top;">
                     ${logo}
                     <div style="font-size:21px;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">${supName}</div>
                     ${supDetails ? `<div style="font-size:10px;color:rgba(255,255,255,0.86);margin-top:4px;line-height:1.45;">${supDetails}</div>` : ""}
                   </td>
                   <td style="vertical-align:top;text-align:right;width:40%;">
                     <span style="display:inline-block;background:rgba(255,255,255,0.2);color:#ffffff;padding:4px 12px;border-radius:99px;font-size:10px;font-weight:700;letter-spacing:0.12em;">INVOICE</span>
                     <div style="font-size:15px;font-weight:700;margin-top:8px;">${num}</div>
                     <div style="font-size:10px;opacity:0.88;">${date}${due ? ` · Due ${due}` : ""}</div>
                   </td>
                 </tr>
               </table>
             </div>
             ${waveTopSvg}`
          : ""
      }
      <div style="padding:18px 28px 20px;">
        ${
          showParties
            ? `<div style="margin-bottom:18px;">
                 <div style="font-size:9px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${accent};">Prepared For</div>
                 <div style="font-size:14px;font-weight:700;color:#111827;margin-top:3px;">${custName}</div>
                 ${custDetails ? `<div style="font-size:10px;color:#52525b;margin-top:2px;line-height:1.45;">${custDetails}</div>` : ""}
               </div>`
            : ""
        }
        ${
          showItems
            ? `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:10.5px;margin-bottom:18px;">
                 <thead>
                   <tr style="border-bottom:2px solid ${accent};color:${accent};">
                     <th style="padding:${cellPad};text-align:left;font-size:9px;letter-spacing:0.08em;text-transform:uppercase;">Description</th>
                     <th style="padding:${cellPad};text-align:right;font-size:9px;width:58px;">Qty</th>
                     <th style="padding:${cellPad};text-align:right;font-size:9px;width:90px;">Rate</th>
                     <th style="padding:${cellPad};text-align:right;font-size:9px;width:94px;">Amount</th>
                   </tr>
                 </thead>
                 <tbody>${itemRows(data, { cellPad, borderCss: "border-bottom:1px solid #e5e7eb;" })}</tbody>
               </table>`
            : ""
        }
        ${
          showTotals
            ? `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:10.5px;margin-bottom:16px;">
                 <tr><td style="width:54%;"></td><td style="padding:4px 10px;color:#64748b;">Subtotal</td><td style="padding:4px 10px;text-align:right;">${cur} ${esc(data.subtotal)}</td></tr>
                 <tr><td></td><td style="padding:4px 10px;color:#64748b;">${taxLabel(data)}</td><td style="padding:4px 10px;text-align:right;">${cur} ${esc(data.tax)}</td></tr>
                 <tr><td></td><td style="padding:10px 14px;background:${accent};color:#ffffff;border-radius:8px 0 0 8px;font-weight:700;">Total Due</td><td style="padding:10px 14px;background:${accent};color:#ffffff;border-radius:0 8px 8px 0;text-align:right;font-weight:800;font-size:13.5px;">${cur} ${esc(data.total)}</td></tr>
               </table>`
            : ""
        }
        ${showNotes && notes ? `<div style="font-size:9.5px;color:#64748b;line-height:1.5;border-top:1px solid #f1f5f9;padding-top:10px;">${notes}</div>` : ""}
      </div>
      ${waveBotSvg}
    </div>`;
  }

  // 9. NEO-BRUTALIST — Thick 2.5px black borders + punchy electric yellow blocks
  if (id === "brutalist") {
    return `<div style="padding:20px;background:#ffffff;">
      <div style="border:2.5px solid #111111;">
        ${
          showHeader
            ? `<table width="100%" cellpadding="0" cellspacing="0" style="border-bottom:2.5px solid #111111;background:#facc15;">
                 <tr>
                   <td style="padding:16px 18px;vertical-align:top;border-right:2.5px solid #111111;width:62%;">
                     ${logo}
                     <div style="font-size:22px;font-weight:900;text-transform:uppercase;color:#111111;letter-spacing:-0.02em;">${supName}</div>
                     ${supDetails ? `<div style="font-size:9.5px;color:#111111;margin-top:4px;line-height:1.4;">${supDetails}</div>` : ""}
                   </td>
                   <td style="padding:16px 18px;vertical-align:top;background:#ffffff;text-align:right;">
                     <div style="display:inline-block;background:#111111;color:#facc15;padding:3px 10px;font-size:11px;font-weight:900;letter-spacing:0.12em;">INVOICE</div>
                     <div style="font-size:14px;font-weight:900;color:#111111;margin-top:8px;">${num}</div>
                     <div style="font-size:9.5px;font-weight:700;color:#333333;margin-top:2px;">${date}${due ? ` / ${due}` : ""}</div>
                   </td>
                 </tr>
               </table>`
            : ""
        }
        ${
          showParties
            ? `<table width="100%" cellpadding="0" cellspacing="0" style="border-bottom:2.5px solid #111111;">
                 <tr>
                   <td style="padding:12px 18px;vertical-align:top;">
                     <div style="font-size:9px;font-weight:900;text-transform:uppercase;letter-spacing:0.14em;color:#111111;">BILL TO →</div>
                     <div style="font-size:14px;font-weight:900;color:#111111;margin-top:2px;">${custName}</div>
                     ${custDetails ? `<div style="font-size:9.5px;color:#333333;margin-top:2px;line-height:1.4;">${custDetails}</div>` : ""}
                   </td>
                 </tr>
               </table>`
            : ""
        }
        ${
          showItems
            ? `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:10.5px;border-bottom:2.5px solid #111111;">
                 <thead>
                   <tr style="background:#111111;color:#ffffff;">
                     <th style="padding:${cellPad};text-align:left;font-size:9px;letter-spacing:0.1em;text-transform:uppercase;">ITEM</th>
                     <th style="padding:${cellPad};text-align:right;font-size:9px;width:58px;">QTY</th>
                     <th style="padding:${cellPad};text-align:right;font-size:9px;width:90px;">PRICE</th>
                     <th style="padding:${cellPad};text-align:right;font-size:9px;width:94px;">TOTAL</th>
                   </tr>
                 </thead>
                 <tbody>${itemRows(data, { cellPad, borderCss: "border-bottom:1.5px solid #111111;border-right:1px solid #d4d4d8;" })}</tbody>
               </table>`
            : ""
        }
        <table width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td style="width:52%;padding:14px 18px;vertical-align:top;border-right:2.5px solid #111111;">
              ${showNotes ? `<div style="font-size:8.5px;font-weight:900;text-transform:uppercase;letter-spacing:0.12em;">NOTES</div><div style="font-size:9.5px;color:#222222;margin-top:3px;line-height:1.45;">${notes || "Pay on receipt."}</div>` : ""}
            </td>
            <td style="width:48%;padding:0;vertical-align:top;">
              ${
                showTotals
                  ? `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:10.5px;">
                       <tr><td style="padding:7px 14px;border-bottom:1.5px solid #111111;font-weight:700;">Subtotal</td><td style="padding:7px 14px;border-bottom:1.5px solid #111111;text-align:right;font-weight:700;">${cur} ${esc(data.subtotal)}</td></tr>
                       <tr><td style="padding:7px 14px;border-bottom:2px solid #111111;font-weight:700;">${taxLabel(data)}</td><td style="padding:7px 14px;border-bottom:2px solid #111111;text-align:right;font-weight:700;">${cur} ${esc(data.tax)}</td></tr>
                       <tr style="background:${accent};color:#ffffff;"><td style="padding:11px 14px;font-weight:900;font-size:12px;">TOTAL</td><td style="padding:11px 14px;text-align:right;font-weight:900;font-size:14px;">${cur} ${esc(data.total)}</td></tr>
                     </table>`
                  : ""
              }
            </td>
          </tr>
        </table>
      </div>
    </div>`;
  }

  // 10. BOUTIQUE RECEIPT — Centered narrow paper slip with monospace dotted dividers + barcode
  return `<div style="padding:26px 20px;background:#f3f4f6;">
    <div style="max-width:390px;margin:0 auto;background:#ffffff;border:1px solid #d1d5db;padding:24px 22px;font-family:'Courier New',Courier,monospace;color:#111111;">
      ${
        showHeader
          ? `<div style="text-align:center;margin-bottom:12px;">
               ${logo ? `<div style="display:inline-block;">${logo}</div>` : ""}
               <div style="font-size:16px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">${supName}</div>
               ${supDetails ? `<div style="font-size:9.5px;color:#4b5563;margin-top:3px;line-height:1.4;">${supDetails}</div>` : ""}
               <div style="margin:10px 0;border-top:1px dashed #6b7280;"></div>
               <div style="font-size:10px;letter-spacing:0.1em;">INVOICE: <strong>${num}</strong></div>
               <div style="font-size:9.5px;color:#4b5563;">${date}${due ? ` | DUE: ${due}` : ""}</div>
             </div>`
          : ""
      }
      ${
        showParties
          ? `<div style="border-top:1px dashed #6b7280;border-bottom:1px dashed #6b7280;padding:8px 0;margin-bottom:12px;font-size:9.5px;">
               <div><strong>CUSTOMER:</strong> ${custName}</div>
               ${custDetails ? `<div style="color:#4b5563;margin-top:2px;">${custDetails}</div>` : ""}
             </div>`
          : ""
      }
      ${
        showItems
          ? `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:10px;margin-bottom:12px;">
               <thead>
                 <tr style="border-bottom:1px dashed #6b7280;">
                   <th style="padding:4px 0;text-align:left;">ITEM</th>
                   <th style="padding:4px 4px;text-align:right;width:40px;">QTY</th>
                   <th style="padding:4px 4px;text-align:right;width:62px;">RATE</th>
                   <th style="padding:4px 0;text-align:right;width:68px;">AMT</th>
                 </tr>
               </thead>
               <tbody>${itemRows(data, { cellPad: "5px 2px", borderCss: "border-bottom:1px dotted #d1d5db;" })}</tbody>
             </table>`
          : ""
      }
      ${
        showTotals
          ? `<div style="border-top:1px dashed #6b7280;padding-top:8px;margin-bottom:12px;font-size:10.5px;">
               <table width="100%" cellpadding="0" cellspacing="0">
                 <tr><td style="padding:2px 0;">SUBTOTAL</td><td style="padding:2px 0;text-align:right;">${cur} ${esc(data.subtotal)}</td></tr>
                 <tr><td style="padding:2px 0;">${taxLabel(data).toUpperCase()}</td><td style="padding:2px 0;text-align:right;">${cur} ${esc(data.tax)}</td></tr>
                 <tr><td colspan="2" style="padding:6px 0;border-top:1px double #111111;border-bottom:1px double #111111;font-weight:700;font-size:12.5px;text-align:center;">*** TOTAL ${cur} ${esc(data.total)} ***</td></tr>
               </table>
             </div>`
          : ""
      }
      ${showNotes && notes ? `<div style="font-size:9px;color:#4b5563;text-align:center;line-height:1.45;margin-bottom:10px;">${notes}</div>` : ""}
      <div style="text-align:center;">
        ${fakeBarcodeHtml("#111111")}
        <div style="font-size:9px;letter-spacing:0.2em;margin-top:2px;">THANK YOU</div>
      </div>
    </div>
  </div>`;
}
