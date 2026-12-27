/**
 * Modular 12-template Invoice Design Engine.
 * Pure TypeScript (zero React dependencies) using rock-solid HTML table layouts + inline CSS
 * so rendered output looks crisp in both browser iframes and backend PyMuPDF Story PDF generation.
 */

export type TemplateId =
  | "apple"
  | "stripe"
  | "notion"
  | "vercel"
  | "linear"
  | "github"
  | "shopify"
  | "mercury"
  | "figma"
  | "swiss"
  | "cyber"
  | "executive";

export type TemplateCategory = "minimal" | "tech" | "bold";
export type SectionType = "header" | "parties" | "items" | "totals" | "notes";
export type FontChoice = "sans" | "serif" | "mono";
export type DensityChoice = "compact" | "comfortable" | "spacious";
export type WatermarkStyle = "diagonal" | "stamp";

export interface SectionConfig {
  id: SectionType;
  style: TemplateId;
  visible: boolean;
}

export interface WatermarkConfig {
  enabled: boolean;
  text: string;
  opacity: number; // 0.04 to 0.25
  style: WatermarkStyle;
}

export interface DesignConfig {
  presetId: TemplateId;
  accentColor: string;
  fontFamily: FontChoice;
  density: DensityChoice;
  logoDataUrl: string | null;
  watermark: WatermarkConfig;
  sections: SectionConfig[];
}

export interface InvoiceLineRender {
  description: string;
  quantity: string;
  unit_price: string;
  amount: string;
}

export interface InvoiceRenderData {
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
  line_items: InvoiceLineRender[];
  subtotal: string;
  tax: string;
  total: string;
}

export interface InvoicePresetMeta {
  id: TemplateId;
  name: string;
  category: TemplateCategory;
  tagline: string;
  accent: string;
  font: FontChoice;
  headerBg: string;
  headerFg: string;
  pageBg: string;
  defaultWatermark: boolean;
  watermarkText?: string;
}

export const SECTION_LABELS: Record<SectionType, string> = {
  header: "Header & Meta",
  parties: "Parties (From / Bill To)",
  items: "Line Items Table",
  totals: "Totals Summary",
  notes: "Notes & Footer",
};

export const INVOICE_PRESETS: InvoicePresetMeta[] = [
  {
    id: "apple",
    name: "Apple Cupertino",
    category: "minimal",
    tagline: "Centered airy ultra-minimal",
    accent: "#1d1d1f",
    font: "sans",
    headerBg: "#ffffff",
    headerFg: "#1d1d1f",
    pageBg: "#ffffff",
    defaultWatermark: false,
  },
  {
    id: "stripe",
    name: "Stripe Minimal",
    category: "minimal",
    tagline: "Clean SaaS indigo bar",
    accent: "#4a38f5",
    font: "sans",
    headerBg: "#ffffff",
    headerFg: "#111827",
    pageBg: "#ffffff",
    defaultWatermark: false,
  },
  {
    id: "notion",
    name: "Notion Editorial",
    category: "minimal",
    tagline: "Warm paper serif layout",
    accent: "#37352f",
    font: "serif",
    headerBg: "#fbfaf7",
    headerFg: "#37352f",
    pageBg: "#fbfaf7",
    defaultWatermark: false,
  },
  {
    id: "vercel",
    name: "Vercel Stark",
    category: "minimal",
    tagline: "Pure black/white mono contrast",
    accent: "#000000",
    font: "mono",
    headerBg: "#ffffff",
    headerFg: "#000000",
    pageBg: "#ffffff",
    defaultWatermark: false,
  },
  {
    id: "linear",
    name: "Linear Obsidian",
    category: "tech",
    tagline: "Sleek dark hero banner",
    accent: "#5e6ad2",
    font: "sans",
    headerBg: "#111318",
    headerFg: "#ffffff",
    pageBg: "#ffffff",
    defaultWatermark: false,
  },
  {
    id: "github",
    name: "GitHub Technical",
    category: "tech",
    tagline: "Bordered README grid style",
    accent: "#0969da",
    font: "mono",
    headerBg: "#f6f8fa",
    headerFg: "#1f2328",
    pageBg: "#ffffff",
    defaultWatermark: false,
  },
  {
    id: "shopify",
    name: "Shopify Merchant",
    category: "tech",
    tagline: "Emerald commerce cards",
    accent: "#008060",
    font: "sans",
    headerBg: "#f1f8f5",
    headerFg: "#004c3f",
    pageBg: "#ffffff",
    defaultWatermark: false,
  },
  {
    id: "mercury",
    name: "Mercury FinTech",
    category: "tech",
    tagline: "Deep banking navy band",
    accent: "#0f2342",
    font: "sans",
    headerBg: "#0f2342",
    headerFg: "#ffffff",
    pageBg: "#ffffff",
    defaultWatermark: false,
  },
  {
    id: "figma",
    name: "Figma Studio",
    category: "bold",
    tagline: "Vibrant creative agency block",
    accent: "#7c3aed",
    font: "sans",
    headerBg: "#f5f3ff",
    headerFg: "#1e1b4b",
    pageBg: "#ffffff",
    defaultWatermark: false,
  },
  {
    id: "swiss",
    name: "Swiss Classic",
    category: "bold",
    tagline: "Heavy rules & signature line",
    accent: "#111111",
    font: "sans",
    headerBg: "#ffffff",
    headerFg: "#111111",
    pageBg: "#ffffff",
    defaultWatermark: false,
  },
  {
    id: "cyber",
    name: "Cyber Bold",
    category: "bold",
    tagline: "Bold dark + watermark ready",
    accent: "#6d28d9",
    font: "sans",
    headerBg: "#1e1b4b",
    headerFg: "#ffffff",
    pageBg: "#ffffff",
    defaultWatermark: true,
    watermarkText: "",
  },
  {
    id: "executive",
    name: "Executive Seal",
    category: "bold",
    tagline: "Charcoal & gold + watermark",
    accent: "#b45309",
    font: "serif",
    headerBg: "#1f2937",
    headerFg: "#ffffff",
    pageBg: "#fffdf9",
    defaultWatermark: true,
    watermarkText: "",
  },
];

export const DEFAULT_SECTION_ORDER: SectionType[] = ["header", "parties", "items", "totals", "notes"];

export function getPresetMeta(id: TemplateId): InvoicePresetMeta {
  return INVOICE_PRESETS.find((p) => p.id === id) ?? INVOICE_PRESETS[1];
}

export function createPresetDesign(id: TemplateId, existingLogo: string | null = null): DesignConfig {
  const meta = getPresetMeta(id);
  return {
    presetId: meta.id,
    accentColor: meta.accent,
    fontFamily: meta.font,
    density: id === "apple" ? "spacious" : id === "github" || id === "swiss" ? "compact" : "comfortable",
    logoDataUrl: existingLogo,
    watermark: {
      enabled: meta.defaultWatermark,
      text: meta.watermarkText ?? "",
      opacity: 0.08,
      style: "diagonal",
    },
    sections: DEFAULT_SECTION_ORDER.map((sec) => ({ id: sec, style: meta.id, visible: true })),
  };
}

export const PLACEHOLDER_TAGS: { tag: string; label: string }[] = [
  { tag: "{{invoice_number}}", label: "Invoice #" },
  { tag: "{{invoice_date}}", label: "Issue date" },
  { tag: "{{due_date}}", label: "Due date" },
  { tag: "{{currency}}", label: "Currency" },
  { tag: "{{supplier_name}}", label: "Supplier" },
  { tag: "{{supplier_details}}", label: "Supplier details" },
  { tag: "{{customer_name}}", label: "Customer" },
  { tag: "{{customer_details}}", label: "Customer details" },
  { tag: "{{subtotal}}", label: "Subtotal" },
  { tag: "{{tax_rate}}", label: "Tax %" },
  { tag: "{{tax}}", label: "Tax amount" },
  { tag: "{{total}}", label: "Total" },
  { tag: "{{notes}}", label: "Notes" },
  { tag: "{{logo_img}}", label: "Logo <img>" },
  {
    tag: "{{#line_items}}<tr><td>{{description}}</td><td style=\"text-align:right\">{{quantity}}</td><td style=\"text-align:right\">{{unit_price}}</td><td style=\"text-align:right\">{{amount}}</td></tr>{{/line_items}}",
    label: "Line items loop",
  },
];

// ---------------------------------------------------------------- helpers

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeMultiline(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, "<br/>");
}

function fontStack(font: FontChoice): string {
  if (font === "serif") return "Georgia, 'Times New Roman', serif";
  if (font === "mono") return "'Courier New', Courier, ui-monospace, monospace";
  return "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
}

function densityPad(density: DensityChoice): { page: string; cell: string; sectionGap: string } {
  if (density === "compact") return { page: "18px 20px", cell: "6px 8px", sectionGap: "14px" };
  if (density === "spacious") return { page: "34px 36px", cell: "12px 12px", sectionGap: "28px" };
  return { page: "26px 28px", cell: "9px 10px", sectionGap: "22px" };
}

function safeLogoHtml(logoDataUrl: string | null, height = 34): string {
  if (!logoDataUrl || !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(logoDataUrl)) return "";
  return `<img src="${logoDataUrl}" alt="Logo" style="height:${height}px;width:auto;display:block;margin-bottom:8px;border-radius:4px;" />`;
}

function watermarkHtml(wm: WatermarkConfig, fallbackText: string): string {
  if (!wm.enabled) return "";
  const label = escapeHtml((wm.text.trim() || fallbackText.trim() || "COMPANY").toUpperCase());
  const opacity = Math.max(0.03, Math.min(0.28, Number(wm.opacity) || 0.08));
  if (wm.style === "stamp") {
    return `<!--WM_START--><div class="wm-overlay" style="position:fixed;top:44%;left:50%;transform:translate(-50%,-50%) rotate(-12deg);border:4px solid rgba(28,28,28,${opacity * 1.45});padding:10px 26px;font-size:28px;font-weight:800;letter-spacing:0.18em;color:rgba(28,28,28,${opacity * 1.45});text-transform:uppercase;pointer-events:none;z-index:0;white-space:nowrap;border-radius:6px;">${label}</div><!--WM_END-->`;
  }
  return `<!--WM_START--><div class="wm-overlay" style="position:fixed;top:50%;left:50%;transform:translate(-50%,-50%) rotate(-32deg);font-size:52px;font-weight:800;letter-spacing:0.14em;color:rgba(28,28,28,${opacity});text-transform:uppercase;pointer-events:none;z-index:0;white-space:nowrap;text-align:center;">${label}<div style="font-size:22px;margin-top:88px;opacity:0.65;">${label}</div><div style="font-size:22px;margin-top:-196px;opacity:0.65;">${label}</div></div><!--WM_END-->`;
}

interface Ctx {
  accent: string;
  cell: string;
  sectionGap: string;
  logo: string;
  d: InvoiceRenderData;
}

// ---------------------------------------------------------------- section renderers

function renderHeader(style: TemplateId, c: Ctx): string {
  const { accent, sectionGap, logo, d } = c;
  const supName = escapeHtml(d.supplier_name || "Your Company");
  const supDetails = d.supplier_details ? escapeMultiline(d.supplier_details) : "";
  const num = escapeHtml(d.invoice_number || "—");
  const date = escapeHtml(d.invoice_date || "—");
  const due = d.due_date ? escapeHtml(d.due_date) : "";
  const cur = escapeHtml((d.currency || "USD").toUpperCase());

  if (style === "apple") {
    return `<div style="text-align:center;margin-bottom:${sectionGap};padding-bottom:18px;border-bottom:1px solid #d2d2d7;">
      ${logo ? `<div style="display:inline-block;">${logo}</div>` : ""}
      <div style="font-size:22px;font-weight:600;letter-spacing:-0.02em;color:#1d1d1f;">${supName}</div>
      ${supDetails ? `<div style="font-size:11px;color:#6e6e73;margin-top:4px;line-height:1.5;">${supDetails}</div>` : ""}
      <div style="margin-top:16px;font-size:11px;color:#6e6e73;letter-spacing:0.06em;text-transform:uppercase;">
        Invoice <strong style="color:${accent};">${num}</strong> &nbsp;·&nbsp; Issued ${date}${due ? ` &nbsp;·&nbsp; Due ${due}` : ""} &nbsp;·&nbsp; ${cur}
      </div>
    </div>`;
  }

  if (style === "linear" || style === "mercury" || style === "cyber" || style === "executive") {
    const bg =
      style === "mercury" ? "#0f2342" : style === "cyber" ? "#1e1b4b" : style === "executive" ? "#1f2937" : "#111318";
    const badgeBg = style === "executive" ? accent : style === "cyber" ? "#7c3aed" : accent;
    const title = style === "executive" ? "TAX INVOICE" : "INVOICE";
    return `<table width="100%" cellpadding="0" cellspacing="0" style="background:${bg};color:#ffffff;border-radius:6px;margin-bottom:${sectionGap};">
      <tr>
        <td style="padding:20px 22px;vertical-align:top;">
          ${logo}
          <div style="font-size:19px;font-weight:700;letter-spacing:-0.02em;color:#ffffff;">${supName}</div>
          ${supDetails ? `<div style="font-size:10.5px;color:#cbd5e1;margin-top:5px;line-height:1.5;">${supDetails}</div>` : ""}
        </td>
        <td style="padding:20px 22px;vertical-align:top;text-align:right;width:44%;">
          <span style="display:inline-block;background:${badgeBg};color:#ffffff;font-size:10px;font-weight:700;letter-spacing:0.14em;padding:4px 10px;border-radius:4px;">${title}</span>
          <div style="font-size:14px;font-weight:700;margin-top:10px;color:#ffffff;">${num}</div>
          <div style="font-size:10.5px;color:#cbd5e1;margin-top:3px;">Issued: ${date}${due ? `<br/>Due: ${due}` : ""}<br/>Currency: ${cur}</div>
        </td>
      </tr>
    </table>`;
  }

  if (style === "vercel") {
    return `<table width="100%" cellpadding="0" cellspacing="0" style="border-bottom:2px solid #000000;padding-bottom:14px;margin-bottom:${sectionGap};">
      <tr>
        <td style="vertical-align:top;">
          ${logo}
          <div style="font-size:18px;font-weight:700;color:#000000;">▲ ${supName}</div>
          ${supDetails ? `<div style="font-size:10px;color:#555555;margin-top:5px;line-height:1.5;">${supDetails}</div>` : ""}
        </td>
        <td style="vertical-align:top;text-align:right;font-size:10.5px;color:#000000;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.16em;">INVOICE</div>
          <div style="margin-top:6px;">NO: <strong>${num}</strong></div>
          <div>DATE: ${date}</div>
          ${due ? `<div>DUE: ${due}</div>` : ""}
          <div>CUR: ${cur}</div>
        </td>
      </tr>
    </table>`;
  }

  if (style === "notion") {
    return `<div style="background:#f4f2ec;border:1px solid #e6e3db;border-radius:6px;padding:18px 20px;margin-bottom:${sectionGap};">
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td style="vertical-align:top;">
            ${logo}
            <div style="font-size:21px;font-weight:700;color:#37352f;">${supName}</div>
            ${supDetails ? `<div style="font-size:10.5px;color:#6f6e69;margin-top:4px;line-height:1.5;">${supDetails}</div>` : ""}
          </td>
          <td style="vertical-align:top;text-align:right;">
            <div style="font-size:10.5px;font-weight:700;letter-spacing:0.12em;color:#787774;text-transform:uppercase;">Invoice Statement</div>
            <div style="font-size:16px;font-weight:700;color:#37352f;margin-top:4px;">${num}</div>
            <div style="font-size:10.5px;color:#6f6e69;margin-top:4px;">${date}${due ? ` → ${due}` : ""} · ${cur}</div>
          </td>
        </tr>
      </table>
    </div>`;
  }

  if (style === "github") {
    return `<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #d0d7de;border-radius:6px;background:#f6f8fa;margin-bottom:${sectionGap};">
      <tr>
        <td style="padding:14px 16px;vertical-align:top;">
          ${logo}
          <div style="font-size:16px;font-weight:700;color:#1f2328;">${supName}</div>
          ${supDetails ? `<div style="font-size:10px;color:#57606a;margin-top:4px;line-height:1.45;">${supDetails}</div>` : ""}
        </td>
        <td style="padding:14px 16px;vertical-align:top;text-align:right;border-left:1px solid #d0d7de;width:42%;font-size:10.5px;color:#1f2328;">
          <div style="font-weight:700;color:${accent};font-size:12px;">invoice / ${num}</div>
          <div style="margin-top:5px;color:#57606a;">issued: <strong style="color:#1f2328;">${date}</strong></div>
          ${due ? `<div style="color:#57606a;">due: <strong style="color:#1f2328;">${due}</strong></div>` : ""}
          <div style="color:#57606a;">currency: <strong style="color:#1f2328;">${cur}</strong></div>
        </td>
      </tr>
    </table>`;
  }

  if (style === "shopify") {
    return `<table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f8f5;border-top:4px solid ${accent};margin-bottom:${sectionGap};">
      <tr>
        <td style="padding:18px 20px;vertical-align:top;">
          ${logo}
          <div style="font-size:18px;font-weight:700;color:#004c3f;">${supName}</div>
          ${supDetails ? `<div style="font-size:10.5px;color:#2e5a50;margin-top:4px;line-height:1.45;">${supDetails}</div>` : ""}
        </td>
        <td style="padding:18px 20px;vertical-align:top;text-align:right;width:40%;">
          <div style="font-size:11px;font-weight:700;color:${accent};letter-spacing:0.12em;">ORDER INVOICE</div>
          <div style="font-size:16px;font-weight:700;color:#004c3f;margin-top:4px;">${num}</div>
          <div style="font-size:10.5px;color:#2e5a50;margin-top:4px;">Date: ${date}${due ? `<br/>Due: ${due}` : ""}<br/>${cur}</div>
        </td>
      </tr>
    </table>`;
  }

  if (style === "figma") {
    return `<table width="100%" cellpadding="0" cellspacing="0" style="border-left:6px solid ${accent};background:#f5f3ff;margin-bottom:${sectionGap};">
      <tr>
        <td style="padding:18px 20px;vertical-align:top;">
          ${logo}
          <div style="font-size:20px;font-weight:800;color:#1e1b4b;">${supName}</div>
          ${supDetails ? `<div style="font-size:10.5px;color:#4c1d95;margin-top:4px;line-height:1.5;">${supDetails}</div>` : ""}
        </td>
        <td style="padding:18px 20px;vertical-align:top;text-align:right;width:42%;">
          <span style="display:inline-block;background:${accent};color:#fff;font-size:10px;font-weight:700;padding:4px 10px;border-radius:99px;letter-spacing:0.1em;">INVOICE</span>
          <div style="font-size:15px;font-weight:700;color:#1e1b4b;margin-top:8px;">${num}</div>
          <div style="font-size:10.5px;color:#4c1d95;margin-top:3px;">${date}${due ? ` · Due ${due}` : ""}</div>
        </td>
      </tr>
    </table>`;
  }

  if (style === "swiss") {
    return `<div style="border-top:4px solid #111111;border-bottom:2px solid #111111;padding:14px 0;margin-bottom:${sectionGap};">
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td style="vertical-align:top;">
            ${logo}
            <div style="font-size:24px;font-weight:800;letter-spacing:-0.03em;color:#111111;text-transform:uppercase;">${supName}</div>
            ${supDetails ? `<div style="font-size:10px;color:#444444;margin-top:4px;line-height:1.45;">${supDetails}</div>` : ""}
          </td>
          <td style="vertical-align:top;text-align:right;width:38%;font-size:10.5px;color:#111111;">
            <div style="font-size:20px;font-weight:800;color:${accent};">INVOICE</div>
            <div style="margin-top:4px;"><strong>${num}</strong></div>
            <div>${date}${due ? ` / ${due}` : ""}</div>
            <div>${cur}</div>
          </td>
        </tr>
      </table>
    </div>`;
  }

  // Default: "stripe"
  return `<div style="border-top:4px solid ${accent};padding-top:16px;padding-bottom:16px;border-bottom:1px solid #e5e7eb;margin-bottom:${sectionGap};">
    <table width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td style="vertical-align:top;">
          ${logo}
          <div style="font-size:19px;font-weight:700;color:#111827;letter-spacing:-0.02em;">${supName}</div>
          ${supDetails ? `<div style="font-size:10.5px;color:#595959;margin-top:5px;line-height:1.5;">${supDetails}</div>` : ""}
        </td>
        <td style="vertical-align:top;text-align:right;width:44%;">
          <div style="font-size:20px;font-weight:800;color:${accent};letter-spacing:0.04em;">INVOICE</div>
          <table cellpadding="0" cellspacing="0" align="right" style="margin-top:6px;font-size:10.5px;">
            <tr><td style="color:#6b7280;padding:1px 10px 1px 0;text-align:right;">Invoice #</td><td style="font-weight:700;color:#111827;text-align:right;">${num}</td></tr>
            <tr><td style="color:#6b7280;padding:1px 10px 1px 0;text-align:right;">Issue date</td><td style="color:#111827;text-align:right;">${date}</td></tr>
            ${due ? `<tr><td style="color:#6b7280;padding:1px 10px 1px 0;text-align:right;">Due date</td><td style="color:#111827;text-align:right;">${due}</td></tr>` : ""}
            <tr><td style="color:#6b7280;padding:1px 10px 1px 0;text-align:right;">Currency</td><td style="font-weight:600;color:#111827;text-align:right;">${cur}</td></tr>
          </table>
        </td>
      </tr>
    </table>
  </div>`;
}

function renderParties(style: TemplateId, c: Ctx): string {
  const { accent, sectionGap, d } = c;
  const supName = escapeHtml(d.supplier_name || "Your Company");
  const supDetails = d.supplier_details ? escapeMultiline(d.supplier_details) : "";
  const custName = escapeHtml(d.customer_name || "Client Name");
  const custDetails = d.customer_details ? escapeMultiline(d.customer_details) : "";

  if (style === "shopify" || style === "github" || style === "mercury" || style === "figma") {
    const border = style === "github" ? "#d0d7de" : style === "figma" ? "#ddd6fe" : "#e2e8f0";
    const bg = style === "shopify" ? "#f8faf9" : style === "figma" ? "#faf5ff" : "#f8fafc";
    return `<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:${sectionGap};">
      <tr>
        <td style="width:48%;background:${bg};border:1px solid ${border};border-radius:6px;padding:12px 14px;vertical-align:top;">
          <div style="font-size:9.5px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${accent};">From</div>
          <div style="font-size:12.5px;font-weight:700;color:#111827;margin-top:4px;">${supName}</div>
          ${supDetails ? `<div style="font-size:10.5px;color:#555555;margin-top:3px;line-height:1.45;">${supDetails}</div>` : ""}
        </td>
        <td style="width:4%;"></td>
        <td style="width:48%;background:${bg};border:1px solid ${border};border-radius:6px;padding:12px 14px;vertical-align:top;">
          <div style="font-size:9.5px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${accent};">Bill To</div>
          <div style="font-size:12.5px;font-weight:700;color:#111827;margin-top:4px;">${custName}</div>
          ${custDetails ? `<div style="font-size:10.5px;color:#555555;margin-top:3px;line-height:1.45;">${custDetails}</div>` : ""}
        </td>
      </tr>
    </table>`;
  }

  if (style === "apple") {
    return `<div style="margin-bottom:${sectionGap};text-align:center;">
      <div style="font-size:10px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#86868b;">Prepared for</div>
      <div style="font-size:15px;font-weight:600;color:#1d1d1f;margin-top:4px;">${custName}</div>
      ${custDetails ? `<div style="font-size:10.5px;color:#6e6e73;margin-top:3px;line-height:1.45;">${custDetails}</div>` : ""}
    </div>`;
  }

  if (style === "swiss" || style === "vercel") {
    return `<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:${sectionGap};border-bottom:1px solid #111111;padding-bottom:12px;">
      <tr>
        <td style="width:50%;vertical-align:top;padding-right:12px;">
          <div style="font-size:9px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#555555;">Billed By</div>
          <div style="font-size:12px;font-weight:700;color:#000000;margin-top:4px;">${supName}</div>
          ${supDetails ? `<div style="font-size:10px;color:#444444;margin-top:2px;line-height:1.4;">${supDetails}</div>` : ""}
        </td>
        <td style="width:50%;vertical-align:top;padding-left:12px;border-left:1px solid #cccccc;">
          <div style="font-size:9px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#555555;">Billed To</div>
          <div style="font-size:12px;font-weight:700;color:#000000;margin-top:4px;">${custName}</div>
          ${custDetails ? `<div style="font-size:10px;color:#444444;margin-top:2px;line-height:1.4;">${custDetails}</div>` : ""}
        </td>
      </tr>
    </table>`;
  }

  // stripe, linear, notion, cyber, executive
  const labelColor = style === "executive" ? accent : "#6b7280";
  return `<div style="margin-bottom:${sectionGap};">
    <div style="font-size:9.5px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${labelColor};">Bill To</div>
    <div style="font-size:14px;font-weight:700;color:#111827;margin-top:4px;">${custName}</div>
    ${custDetails ? `<div style="font-size:10.5px;color:#595959;margin-top:3px;line-height:1.5;">${custDetails}</div>` : ""}
  </div>`;
}

function renderItems(style: TemplateId, c: Ctx): string {
  const { accent, cell, sectionGap, d } = c;
  const isBordered = style === "github" || style === "swiss";
  const isDarkHead = style === "linear" || style === "mercury" || style === "cyber" || style === "executive";
  const headBg = isDarkHead
    ? style === "mercury"
      ? "#0f2342"
      : style === "cyber"
        ? "#1e1b4b"
        : style === "executive"
          ? "#1f2937"
          : "#111318"
    : style === "shopify"
      ? "#e3f1eb"
      : style === "figma"
        ? "#ede9fe"
        : style === "notion"
          ? "#f4f2ec"
          : style === "github"
            ? "#f6f8fa"
            : style === "apple"
              ? "#ffffff"
              : "#f4f4f6";
  const headColor = isDarkHead ? "#ffffff" : style === "shopify" ? "#004c3f" : "#4b5563";
  const borderColor = isBordered ? "#d0d7de" : style === "vercel" ? "#000000" : "#e5e7eb";
  const tableBorder = isBordered ? `border:1px solid ${borderColor};border-collapse:collapse;` : "border-collapse:collapse;";

  const rows = d.line_items
    .map((item, idx) => {
      const altBg =
        !isBordered && style !== "apple" && style !== "vercel" && idx % 2 === 1
          ? style === "notion"
            ? "#f7f5ef"
            : "#fafafa"
          : "#ffffff";
      const cellBorder = isBordered
        ? `border:1px solid ${borderColor};`
        : `border-bottom:1px solid ${borderColor};`;
      return `<tr style="background:${altBg};">
        <td style="padding:${cell};${cellBorder}color:#111827;text-align:left;">${escapeHtml(item.description || "Line item")}</td>
        <td style="padding:${cell};${cellBorder}color:#374151;text-align:right;width:64px;">${escapeHtml(item.quantity || "0")}</td>
        <td style="padding:${cell};${cellBorder}color:#374151;text-align:right;width:96px;">${escapeHtml(item.unit_price || "0.00")}</td>
        <td style="padding:${cell};${cellBorder}color:#111827;font-weight:700;text-align:right;width:96px;">${escapeHtml(item.amount || "0.00")}</td>
      </tr>`;
    })
    .join("");

  const headBorder = isBordered
    ? `border:1px solid ${borderColor};`
    : style === "vercel"
      ? "border-top:2px solid #000000;border-bottom:2px solid #000000;"
      : `border-bottom:1px solid ${style === "apple" ? "#d2d2d7" : accent};`;

  return `<table width="100%" cellpadding="0" cellspacing="0" style="${tableBorder}font-size:11px;margin-bottom:${sectionGap};">
    <thead>
      <tr style="background:${headBg};color:${headColor};">
        <th style="padding:${cell};${headBorder}text-align:left;font-size:9.5px;letter-spacing:0.08em;text-transform:uppercase;">Description</th>
        <th style="padding:${cell};${headBorder}text-align:right;font-size:9.5px;letter-spacing:0.08em;text-transform:uppercase;width:64px;">Qty</th>
        <th style="padding:${cell};${headBorder}text-align:right;font-size:9.5px;letter-spacing:0.08em;text-transform:uppercase;width:96px;">Unit Price</th>
        <th style="padding:${cell};${headBorder}text-align:right;font-size:9.5px;letter-spacing:0.08em;text-transform:uppercase;width:96px;">Amount</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function renderTotals(style: TemplateId, c: Ctx): string {
  const { accent, sectionGap, d } = c;
  const cur = escapeHtml((d.currency || "USD").toUpperCase());
  const taxNum = Number(d.tax_rate || "0");
  const taxLabel = Number.isFinite(taxNum) && taxNum > 0 ? `Tax (${escapeHtml(d.tax_rate)}%)` : "Tax";

  const isSolidTotal =
    style === "linear" ||
    style === "mercury" ||
    style === "shopify" ||
    style === "cyber" ||
    style === "executive" ||
    style === "figma";
  const totalBg = isSolidTotal
    ? style === "mercury"
      ? "#0f2342"
      : style === "cyber"
        ? "#1e1b4b"
        : style === "executive"
          ? "#1f2937"
          : accent
    : style === "vercel" || style === "swiss"
      ? "#f4f4f5"
      : "#f5f5f7";
  const totalFg = isSolidTotal ? "#ffffff" : style === "stripe" ? accent : "#111827";
  const totalLabelFg = isSolidTotal ? "#e2e8f0" : "#111827";

  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:${sectionGap};">
    <tr>
      <td style="width:52%;"></td>
      <td style="width:48%;">
        <table width="100%" cellpadding="0" cellspacing="0" style="font-size:11px;">
          <tr>
            <td style="padding:5px 10px;color:#595959;text-align:left;">Subtotal</td>
            <td style="padding:5px 10px;color:#111827;text-align:right;font-weight:500;">${cur} ${escapeHtml(d.subtotal)}</td>
          </tr>
          <tr>
            <td style="padding:5px 10px;color:#595959;text-align:left;">${taxLabel}</td>
            <td style="padding:5px 10px;color:#111827;text-align:right;font-weight:500;">${cur} ${escapeHtml(d.tax)}</td>
          </tr>
          <tr>
            <td style="padding:10px 12px;background:${totalBg};color:${totalLabelFg};font-weight:700;font-size:12.5px;border-top:${isSolidTotal ? "none" : "2px solid #111111"};">TOTAL DUE</td>
            <td style="padding:10px 12px;background:${totalBg};color:${totalFg};font-weight:800;font-size:13.5px;text-align:right;border-top:${isSolidTotal ? "none" : "2px solid #111111"};">${cur} ${escapeHtml(d.total)}</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>`;
}

function renderNotes(style: TemplateId, c: Ctx): string {
  const { accent, d } = c;
  const notes = d.notes ? escapeMultiline(d.notes) : "";
  if (!notes && style !== "swiss" && style !== "executive") return "";

  const signature =
    style === "swiss" || style === "executive"
      ? `<table width="100%" cellpadding="0" cellspacing="0" style="margin-top:26px;">
          <tr>
            <td style="width:58%;"></td>
            <td style="width:42%;text-align:center;border-top:1px solid ${style === "executive" ? accent : "#111111"};padding-top:6px;font-size:9.5px;color:#595959;text-transform:uppercase;letter-spacing:0.1em;">Authorized Signature</td>
          </tr>
        </table>`
      : "";

  const notesBlock = notes
    ? style === "mercury" || style === "shopify"
      ? `<div style="border-left:3px solid ${accent};background:#f8fafc;padding:10px 14px;font-size:10px;color:#475569;line-height:1.5;">
          <div style="font-size:9px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${accent};margin-bottom:3px;">Notes &amp; Payment Terms</div>
          ${notes}
        </div>`
      : `<div style="border-top:1px solid #e5e7eb;padding-top:12px;font-size:10px;color:#595959;line-height:1.5;">
          <div style="font-size:9px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#6b7280;margin-bottom:3px;">Notes &amp; Payment Terms</div>
          ${notes}
        </div>`
    : "";

  return `<div>${notesBlock}${signature}</div>`;
}

function renderSection(sec: SectionConfig, c: Ctx): string {
  if (!sec.visible) return "";
  switch (sec.id) {
    case "header":
      return renderHeader(sec.style, c);
    case "parties":
      return renderParties(sec.style, c);
    case "items":
      return renderItems(sec.style, c);
    case "totals":
      return renderTotals(sec.style, c);
    case "notes":
      return renderNotes(sec.style, c);
  }
}

export function renderModularInvoiceHtml(data: InvoiceRenderData, design: DesignConfig): string {
  const meta = getPresetMeta(design.presetId);
  const pad = densityPad(design.density);
  const ctx: Ctx = {
    accent: design.accentColor || meta.accent,
    cell: pad.cell,
    sectionGap: pad.sectionGap,
    logo: safeLogoHtml(design.logoDataUrl),
    d: data,
  };
  const bodySections = design.sections.map((s) => renderSection(s, ctx)).join("\n");
  const wm = watermarkHtml(design.watermark, data.supplier_name);
  const font = fontStack(design.fontFamily);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: ${meta.pageBg}; color: #1c1c1c; font-family: ${font}; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
</head>
<body>
${wm}
<div style="position:relative;z-index:1;padding:${pad.page};">
${bodySections}
</div>
</body>
</html>`;
}

// ---------------------------------------------------------------- custom HTML export & compile

export function exportDesignAsTemplateHtml(design: DesignConfig): string {
  const tokenData: InvoiceRenderData = {
    invoice_number: "__TOK_INV_NUM__",
    invoice_date: "__TOK_INV_DATE__",
    due_date: "__TOK_DUE_DATE__",
    currency: "__TOK_CURRENCY__",
    supplier_name: "__TOK_SUP_NAME__",
    supplier_details: "__TOK_SUP_DET__",
    customer_name: "__TOK_CUST_NAME__",
    customer_details: "__TOK_CUST_DET__",
    tax_rate: "__TOK_TAX_RATE__",
    notes: "__TOK_NOTES__",
    line_items: [
      {
        description: "__TOK_LI_DESC__",
        quantity: "__TOK_LI_QTY__",
        unit_price: "__TOK_LI_PRICE__",
        amount: "__TOK_LI_AMT__",
      },
    ],
    subtotal: "__TOK_SUBTOTAL__",
    tax: "__TOK_TAX__",
    total: "__TOK_TOTAL__",
  };
  let html = renderModularInvoiceHtml(tokenData, {
    ...design,
    logoDataUrl: null,
    watermark: { ...design.watermark, enabled: false },
  });
  // Wrap the single generated line item row inside {{#line_items}}...{{/line_items}}
  html = html.replace(/<tr[^>]*>[\s\S]*?__TOK_LI_DESC__[\s\S]*?<\/tr>/, (row) => {
    return `{{#line_items}}${row
      .replace(/__TOK_LI_DESC__/g, "{{description}}")
      .replace(/__TOK_LI_QTY__/g, "{{quantity}}")
      .replace(/__TOK_LI_PRICE__/g, "{{unit_price}}")
      .replace(/__TOK_LI_AMT__/g, "{{amount}}")}{{/line_items}}`;
  });
  return html
    .replace(/__TOK_INV_NUM__/g, "{{invoice_number}}")
    .replace(/__TOK_INV_DATE__/g, "{{invoice_date}}")
    .replace(/__TOK_DUE_DATE__/g, "{{due_date}}")
    .replace(/__TOK_CURRENCY__/g, "{{currency}}")
    .replace(/__TOK_SUP_NAME__/g, "{{supplier_name}}")
    .replace(/__TOK_SUP_DET__/g, "{{supplier_details}}")
    .replace(/__TOK_CUST_NAME__/g, "{{customer_name}}")
    .replace(/__TOK_CUST_DET__/g, "{{customer_details}}")
    .replace(/__TOK_TAX_RATE__/g, "{{tax_rate}}")
    .replace(/__TOK_NOTES__/g, "{{notes}}")
    .replace(/__TOK_SUBTOTAL__/g, "{{subtotal}}")
    .replace(/__TOK_TAX__/g, "{{tax}}")
    .replace(/__TOK_TOTAL__/g, "{{total}}");
}

export function compileCustomHtml(
  templateHtml: string,
  data: InvoiceRenderData,
  watermark?: WatermarkConfig,
  logoDataUrl: string | null = null,
): string {
  const expanded = templateHtml.replace(
    /\{\{#line_items\}\}([\s\S]*?)\{\{\/line_items\}\}/g,
    (_, rowTpl: string) =>
      data.line_items
        .map((li) =>
          rowTpl
            .replace(/\{\{description\}\}/g, escapeHtml(li.description || "Line item"))
            .replace(/\{\{quantity\}\}/g, escapeHtml(li.quantity || "0"))
            .replace(/\{\{unit_price\}\}/g, escapeHtml(li.unit_price || "0.00"))
            .replace(/\{\{amount\}\}/g, escapeHtml(li.amount || "0.00")),
        )
        .join("\n"),
  );

  let out = expanded
    .replace(/\{\{logo_img\}\}/g, safeLogoHtml(logoDataUrl))
    .replace(/\{\{invoice_number\}\}/g, escapeHtml(data.invoice_number || "—"))
    .replace(/\{\{invoice_date\}\}/g, escapeHtml(data.invoice_date || "—"))
    .replace(/\{\{due_date\}\}/g, escapeHtml(data.due_date || ""))
    .replace(/\{\{currency\}\}/g, escapeHtml((data.currency || "USD").toUpperCase()))
    .replace(/\{\{supplier_name\}\}/g, escapeHtml(data.supplier_name || "Your Company"))
    .replace(/\{\{supplier_details\}\}/g, escapeMultiline(data.supplier_details || ""))
    .replace(/\{\{customer_name\}\}/g, escapeHtml(data.customer_name || "Client Name"))
    .replace(/\{\{customer_details\}\}/g, escapeMultiline(data.customer_details || ""))
    .replace(/\{\{subtotal\}\}/g, escapeHtml(data.subtotal || "0.00"))
    .replace(/\{\{tax_rate\}\}/g, escapeHtml(data.tax_rate || "0"))
    .replace(/\{\{tax\}\}/g, escapeHtml(data.tax || "0.00"))
    .replace(/\{\{total\}\}/g, escapeHtml(data.total || "0.00"))
    .replace(/\{\{notes\}\}/g, escapeMultiline(data.notes || ""));

  if (watermark?.enabled) {
    const wm = watermarkHtml(watermark, data.supplier_name);
    if (/<body[^>]*>/i.test(out)) {
      out = out.replace(/<body[^>]*>/i, (m) => `${m}\n${wm}`);
    } else {
      out = `${wm}\n${out}`;
    }
  }
  return out;
}
