import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { absUnits, multiplyUnits, percentUnits, sumUnits, toUnits, TOLERANCE_UNITS, unitsToString } from "../src/lib/decimal.ts";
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
