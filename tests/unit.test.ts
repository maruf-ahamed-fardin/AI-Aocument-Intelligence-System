import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { absUnits, multiplyUnits, percentUnits, sumUnits, toUnits, TOLERANCE_UNITS, unitsToString } from "../src/lib/decimal.ts";
import {
  compileCustomHtml,
  createPresetDesign,
  exportDesignAsTemplateHtml,
  INVOICE_PRESETS,
  renderModularInvoiceHtml,
  type InvoiceRenderData,
} from "../src/lib/invoiceTemplates.ts";
import { fieldLabel, formatBytes, groupDigits, pageRange, plural } from "../src/lib/format.ts";
import { checkFiles } from "../src/lib/upload.ts";

describe("decimal exact arithmetic", () => {
  it("scales strings to 4 decimal units without floating-point drift", () => {
    assert.equal(toUnits("0.1"), BigInt(1000));
    assert.equal(toUnits("0.2"), BigInt(2000));
    assert.equal(sumUnits(["0.1", "0.2"]), BigInt(3000));
    assert.equal(unitsToString(BigInt(3000)), "0.30");
    assert.equal(toUnits("-12.3456"), BigInt(-123456));
    assert.equal(absUnits(BigInt(-123456)), BigInt(123456));
    assert.equal(unitsToString(BigInt(-123456)), "-12.3456");
    assert.equal(toUnits("not-a-number"), null);
    assert.equal(sumUnits(["10.00", null]), null);
  });

  it("multiplies quantities and computes tax percentages accurately", () => {
    assert.equal(multiplyUnits("2", "1500.00"), BigInt(30000000));
    assert.equal(unitsToString(multiplyUnits("1.5", "400.00")!), "600.00");
    assert.equal(unitsToString(multiplyUnits("3", "10.10")!), "30.30");
    assert.equal(unitsToString(percentUnits(BigInt(500000), "7.5")), "3.75");
    assert.equal(unitsToString(percentUnits(BigInt(36000000), "10")), "360.00");
    assert.equal(TOLERANCE_UNITS, BigInt(200));
  });
});

describe("format helpers", () => {
  it("formats bytes, plurals, labels, digits, and page ranges", () => {
    assert.equal(formatBytes(512), "512 B");
    assert.equal(formatBytes(2048), "2.0 KB");
    assert.equal(formatBytes(2 * 1024 * 1024), "2.0 MB");
    assert.equal(plural(1, "invoice"), "1 invoice");
    assert.equal(plural(3, "invoice"), "3 invoices");
    assert.equal(fieldLabel("invoice_number"), "Invoice number");
    assert.equal(fieldLabel("custom_field"), "Custom field");
    assert.equal(groupDigits("1234567.89"), "1,234,567.89");
    assert.equal(groupDigits("-1000.5"), "-1,000.5");
    assert.equal(pageRange(1, 1, null), "Page 1");
    assert.equal(pageRange(2, 4, null), "Pages 2–4");
    assert.equal(pageRange(null, null, "Summary"), "Sheet “Summary”");
  });
});

describe("upload validation", () => {
  it("accepts valid files and rejects unsupported, empty, oversized, and excess files", () => {
    const valid = new File(["pdf-bytes"], "invoice.pdf", { type: "application/pdf" });
    const badExt = new File(["exe"], "malware.exe");
    const empty = new File([], "empty.pdf");
    const res = checkFiles([valid, badExt, empty]);
    assert.equal(res.accepted.length, 1);
    assert.equal(res.accepted[0].name, "invoice.pdf");
    assert.equal(res.rejected.length, 2);
    assert.equal(res.rejected[0].filename, "malware.exe");
    assert.equal(res.rejected[1].filename, "empty.pdf");

    const many = Array.from({ length: 52 }, (_, i) => new File(["x"], `inv-${i}.csv`));
    const limitRes = checkFiles(many);
    assert.equal(limitRes.accepted.length, 50);
    assert.equal(limitRes.rejected.length, 2);
  });
});

describe("invoice design templates", () => {
  const sampleData: InvoiceRenderData = {
    invoice_number: "INV-2026-777",
    invoice_date: "2026-12-27",
    due_date: "2027-01-10",
    currency: "USD",
    supplier_name: "Northstar Studio",
    supplier_details: "San Francisco, CA",
    customer_name: "Acme Corp",
    customer_details: "New York, NY",
    tax_rate: "10",
    notes: "Net 14 days",
    line_items: [
      { description: "Design System", quantity: "2", unit_price: "1,000.00", amount: "2,000.00" },
    ],
    subtotal: "2,000.00",
    tax: "200.00",
    total: "2,200.00",
  };

  it("renders all 20 curated distinct presets cleanly with invoice data", () => {
    assert.equal(INVOICE_PRESETS.length, 20);
    for (const preset of INVOICE_PRESETS) {
      const html = renderModularInvoiceHtml(sampleData, createPresetDesign(preset.id));
      assert.ok(html.includes("INV-2026-777"), `${preset.id} missing invoice number`);
      assert.ok(html.includes("Northstar Studio"), `${preset.id} missing supplier`);
      assert.ok(html.includes("2,200.00"), `${preset.id} missing total`);
    }
  });

  it("supports mixed section styles, drag reordering, and watermark toggle", () => {
    const design = createPresetDesign("stripe");
    design.sections = [
      { id: "notes", style: "swiss", visible: true },
      { id: "header", style: "linear", visible: true },
      { id: "items", style: "github", visible: true },
      { id: "totals", style: "shopify", visible: true },
      { id: "parties", style: "apple", visible: false },
    ];
    design.watermark = { enabled: true, text: "CONFIDENTIAL", opacity: 0.1, style: "diagonal" };
    const withWm = renderModularInvoiceHtml(sampleData, design);
    assert.ok(withWm.includes("wm-overlay"));
    assert.ok(withWm.includes("CONFIDENTIAL"));
    assert.ok(withWm.indexOf("Authorized Signature") < withWm.indexOf("INV-2026-777"));
    assert.ok(!withWm.includes("Prepared for"));

    design.watermark.enabled = false;
    const noWm = renderModularInvoiceHtml(sampleData, design);
    assert.ok(!noWm.includes("wm-overlay"));
  });

  it("exports template HTML, compiles custom placeholders, and escapes HTML injection", () => {
    for (const id of ["vercel", "sidebar", "bento", "receipt"] as const) {
      const tpl = exportDesignAsTemplateHtml(createPresetDesign(id));
      assert.ok(tpl.includes("{{invoice_number}}"), `${id} missing invoice_number token`);
      assert.ok(tpl.includes("{{#line_items}}"), `${id} missing line_items loop`);
      const xssData: InvoiceRenderData = { ...sampleData, supplier_name: "<script>alert(1)</script>" };
      const compiled = compileCustomHtml(tpl, xssData);
      assert.ok(!compiled.includes("<script>"));
      assert.ok(compiled.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
      assert.ok(compiled.includes("Design System"));
    }
  });
});
