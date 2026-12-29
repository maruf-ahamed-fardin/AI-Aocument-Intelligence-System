"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { getDefaultCurrency, subscribeDefaultCurrency } from "@/lib/currencies";
import {
  api,
  errorMessage,
  type CreateInvoicePayload,
  type SavedCatalogItemOut,
  type SavedPartyOut,
  type SavedTemplateOut,
  type UploadResult,
} from "@/lib/api";
import { multiplyUnits, percentUnits, unitsToString } from "@/lib/decimal";
import {
  compileCustomHtml,
  createPresetDesign,
  exportDesignAsTemplateHtml,
  getPresetMeta,
  renderModularInvoiceHtml,
  type DesignConfig,
  type InvoiceRenderData,
} from "@/lib/invoiceTemplates";
import { cx, groupDigits } from "@/lib/format";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import {
  Alert,
  buttonClass,
  Card,
  ErrorBox,
  inputClass,
  labelClass,
  Segmented,
  selectClass,
  textareaClass,
} from "@/components/ui";
import { DesignStudioPanel } from "./DesignStudioPanel";
import { InvoicePreview } from "./InvoicePreview";

const DRAFT_DESIGN_KEY = "docdesk-active-invoice-design";

interface FormLine {
  key: number;
  description: string;
  quantity: string;
  unit_price: string;
}

const INITIAL_LINE: FormLine = { key: 1, description: "", quantity: "1", unit_price: "0.00" };

function isoToday(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function composePartyDetails(address: string, email: string, phone: string): string {
  return [address.trim(), email.trim(), phone.trim()].filter(Boolean).join("\n");
}

function splitPartyDetails(raw: string | null | undefined): { address: string; email: string; phone: string } {
  const lines = (raw ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  let email = "";
  let phone = "";
  const rest: string[] = [];
  for (const line of lines) {
    if (!email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(line)) {
      email = line;
    } else if (!phone && /^\+?[\d\s().\-]{7,}$/.test(line)) {
      phone = line;
    } else {
      rest.push(line);
    }
  }
  return { address: rest.join("\n"), email, phone };
}

function defaultState() {
  return {
    invoice_number: "INV-2026-001",
    invoice_date: isoToday(0),
    due_date: isoToday(14),
    currency: "",
    supplier_name: "",
    supplier_email: "",
    supplier_phone: "",
    supplier_details: "",
    customer_name: "",
    customer_email: "",
    customer_phone: "",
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
    supplier_email: "billing@northstarstudio.example",
    supplier_phone: "+1 (415) 555-0192",
    supplier_details: "100 Market St, Suite 400\nSan Francisco, CA 94105",
    customer_name: "Acme Robotics Inc.",
    customer_email: "ap@acmerobotics.example",
    customer_phone: "+1 (415) 555-0148",
    customer_details: "55 Howard St, Floor 3\nSan Francisco, CA 94105",
    tax_rate: "10",
    notes: "Bank transfer preferred (Net 14).\nReference the invoice number on payment.",
  };
}

function printInvoiceHtml(html: string) {
  const win = window.open("", "_blank", "width=900,height=1000");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 200);
}

export function InvoiceBuilder() {
  const { notify } = useToast();
  const defaultCurrency = useSyncExternalStore(
    subscribeDefaultCurrency,
    getDefaultCurrency,
    () => "BDT",
  );
  const lineSeqRef = useRef(1);
  const nextKey = () => {
    lineSeqRef.current += 1;
    return lineSeqRef.current;
  };
  const [form, setForm] = useState(defaultState);
  const [lines, setLines] = useState<FormLine[]>([INITIAL_LINE]);
  const [design, setDesign] = useState<DesignConfig>(() => createPresetDesign("stripe"));
  const [mode, setMode] = useState<"visual" | "html">("visual");
  const [customHtml, setCustomHtml] = useState<string>(() =>
    exportDesignAsTemplateHtml(createPresetDesign("stripe")),
  );
  const [savedTemplates, setSavedTemplates] = useState<SavedTemplateOut[]>([]);
  const [savedParties, setSavedParties] = useState<SavedPartyOut[]>([]);
  const [catalogItems, setCatalogItems] = useState<SavedCatalogItemOut[]>([]);
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [showCatalogManage, setShowCatalogManage] = useState(false);
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<"studio" | "data">("studio");
  const [mobileTab, setMobileTab] = useState<"design" | "data" | "preview">("design");
  const [busy, setBusy] = useState<"download" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedDoc, setSavedDoc] = useState<UploadResult | null>(null);

  // Load saved custom designs from backend (and apply the default design if one exists).
  useEffect(() => {
    let active = true;
    api
      .listSavedTemplates()
      .then((items) => {
        if (!active) return;
        setSavedTemplates(items);
        const def = items.find((t) => t.is_default);
        if (def) {
          const cfg = def.design_config as Partial<DesignConfig>;
          if (cfg && Array.isArray(cfg.sections)) {
            setDesign(cfg as DesignConfig);
          }
          if (def.custom_html) setCustomHtml(def.custom_html);
          setMode(def.mode === "html" ? "html" : "visual");
          setActiveSavedId(def.id);
        }
      })
      .catch(() => {
        // Fallback to localStorage backup when backend is unreachable
        try {
          const raw = localStorage.getItem("docdesk-saved-invoice-designs");
          if (raw && active) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) setSavedTemplates(parsed);
          }
        } catch {
          // ignore
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Load saved suppliers, clients, and catalog line items for 1-click autofill.
  useEffect(() => {
    let active = true;
    api.listParties().then((items) => { if (active) setSavedParties(items); }).catch(() => {});
    api.listCatalogItems().then((items) => { if (active) setCatalogItems(items); }).catch(() => {});
    return () => { active = false; };
  }, []);

  const suppliers = useMemo(() => savedParties.filter((p) => p.role === "supplier"), [savedParties]);
  const customers = useMemo(() => savedParties.filter((p) => p.role === "customer"), [savedParties]);

  const effectiveCurrency = form.currency || defaultCurrency;

  async function saveParty(role: "supplier" | "customer") {
    const name = role === "supplier" ? form.supplier_name.trim() : form.customer_name.trim();
    const details =
      role === "supplier"
        ? composePartyDetails(form.supplier_details, form.supplier_email, form.supplier_phone)
        : composePartyDetails(form.customer_details, form.customer_email, form.customer_phone);
    if (!name) {
      notify(`Enter a ${role === "supplier" ? "supplier" : "client"} name first.`, "error");
      return;
    }
    try {
      const saved = await api.createParty({
        role,
        name,
        details: details || null,
        default_currency: role === "supplier" ? effectiveCurrency : null,
      });
      setSavedParties((prev) => [...prev, saved].sort((a, b) => a.name.localeCompare(b.name)));
      if (role === "supplier") setSelectedSupplierId(saved.id);
      else setSelectedCustomerId(saved.id);
      notify(`Saved "${saved.name}" to directory.`, "success");
    } catch (e) {
      notify(errorMessage(e), "error");
    }
  }

  async function removeParty(id: string, role: "supplier" | "customer") {
    try {
      await api.deleteParty(id);
      setSavedParties((prev) => prev.filter((p) => p.id !== id));
      if (role === "supplier") setSelectedSupplierId("");
      else setSelectedCustomerId("");
      notify("Removed from directory.", "info");
    } catch (e) {
      notify(errorMessage(e), "error");
    }
  }

  function applyParty(id: string, role: "supplier" | "customer") {
    if (role === "supplier") setSelectedSupplierId(id);
    else setSelectedCustomerId(id);
    const p = savedParties.find((x) => x.id === id);
    if (!p) return;
    const split = splitPartyDetails(p.details);
    if (role === "supplier") {
      setForm((prev) => ({
        ...prev,
        supplier_name: p.name,
        supplier_email: split.email,
        supplier_phone: split.phone,
        supplier_details: split.address,
        currency: p.default_currency && p.default_currency.length === 3 ? p.default_currency.toUpperCase() : prev.currency,
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        customer_name: p.name,
        customer_email: split.email,
        customer_phone: split.phone,
        customer_details: split.address,
      }));
    }
    setSavedDoc(null);
  }

  function addCatalogLine(itemId: string) {
    const item = catalogItems.find((x) => x.id === itemId);
    if (!item) return;
    setLines((prev) => {
      const hasOnlyBlank = prev.length === 1 && !prev[0].description.trim() && Number(prev[0].unit_price) === 0;
      const nextLine: FormLine = {
        key: nextKey(),
        description: item.description,
        quantity: item.default_quantity,
        unit_price: item.unit_price,
      };
      return hasOnlyBlank ? [nextLine] : [...prev, nextLine];
    });
    setSavedDoc(null);
    notify(`Added "${item.description}" from catalog.`, "info");
  }

  async function saveLineToCatalog(line: FormLine) {
    const desc = line.description.trim();
    if (!desc) {
      notify("Enter a description before saving to catalog.", "error");
      return;
    }
    try {
      const saved = await api.createCatalogItem({
        description: desc,
        default_quantity: line.quantity.trim() || "1",
        unit_price: line.unit_price.trim() || "0.00",
        currency: effectiveCurrency,
      });
      setCatalogItems((prev) => [...prev, saved].sort((a, b) => a.description.localeCompare(b.description)));
      notify(`Saved "${saved.description}" to catalog.`, "success");
    } catch (e) {
      notify(errorMessage(e), "error");
    }
  }

  async function removeCatalogItem(id: string) {
    try {
      await api.deleteCatalogItem(id);
      setCatalogItems((prev) => prev.filter((x) => x.id !== id));
      notify("Removed from catalog.", "info");
    } catch (e) {
      notify(errorMessage(e), "error");
    }
  }

  // Auto-persist active working design draft locally so page reloads don't lose tweaks.
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_DESIGN_KEY, JSON.stringify({ design, mode, customHtml }));
    } catch {
      // ignore quota errors
    }
  }, [design, mode, customHtml]);

  function selectSavedTemplate(tpl: SavedTemplateOut) {
    const cfg = tpl.design_config as Partial<DesignConfig>;
    if (cfg && Array.isArray(cfg.sections)) {
      setDesign(cfg as DesignConfig);
    }
    if (tpl.custom_html) setCustomHtml(tpl.custom_html);
    setMode(tpl.mode === "html" ? "html" : "visual");
    setActiveSavedId(tpl.id);
    notify(`Loaded "${tpl.name}".`, "info");
  }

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

  const renderData: InvoiceRenderData = useMemo(
    () => ({
      invoice_number: form.invoice_number,
      invoice_date: form.invoice_date,
      due_date: form.due_date,
      currency: effectiveCurrency,
      supplier_name: form.supplier_name,
      supplier_details: composePartyDetails(form.supplier_details, form.supplier_email, form.supplier_phone),
      customer_name: form.customer_name,
      customer_details: composePartyDetails(form.customer_details, form.customer_email, form.customer_phone),
      tax_rate: form.tax_rate,
      notes: form.notes,
      line_items: lines.map((l) => {
        const amtUnits = multiplyUnits(l.quantity, l.unit_price);
        const unitUnits = multiplyUnits("1", l.unit_price);
        return {
          description: l.description,
          quantity: l.quantity,
          unit_price: unitUnits !== null ? groupDigits(unitsToString(unitUnits)) : "0.00",
          amount: amtUnits !== null ? groupDigits(unitsToString(amtUnits)) : "0.00",
        };
      }),
      subtotal: groupDigits(totals.subtotal),
      tax: groupDigits(totals.tax),
      total: groupDigits(totals.total),
    }),
    [form, effectiveCurrency, lines, totals],
  );

  const compiledHtml = useMemo(() => {
    if (mode === "html" && customHtml.trim()) {
      return compileCustomHtml(customHtml, renderData, design.watermark, design.logoDataUrl);
    }
    return renderModularInvoiceHtml(renderData, design);
  }, [mode, customHtml, renderData, design]);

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
      { key: nextKey(), description: "Product UI/UX Design Sprint", quantity: "2", unit_price: "1500.00" },
      { key: nextKey(), description: "Next.js Frontend Implementation", quantity: "1", unit_price: "2400.00" },
      { key: nextKey(), description: "QA & Deployment Setup", quantity: "3", unit_price: "250.00" },
    ]);
    setError(null);
    setSavedDoc(null);
    notify("Sample invoice filled — switch templates or download PDF!", "info");
  }

  function resetAll() {
    setForm(defaultState());
    setLines([{ key: nextKey(), description: "", quantity: "1", unit_price: "0.00" }]);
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
      currency: effectiveCurrency,
      supplier_name: form.supplier_name.trim(),
      supplier_details: composePartyDetails(form.supplier_details, form.supplier_email, form.supplier_phone) || null,
      customer_name: form.customer_name.trim(),
      customer_details: composePartyDetails(form.customer_details, form.customer_email, form.customer_phone) || null,
      tax_rate: String(tax),
      notes: form.notes.trim() || null,
      line_items: validLines.map((l) => ({
        description: l.description.trim(),
        quantity: l.quantity.trim(),
        unit_price: l.unit_price.trim(),
      })),
      rendered_html: compiledHtml,
      watermark_enabled: design.watermark.enabled,
      watermark_text: design.watermark.text.trim() || null,
      watermark_opacity: design.watermark.opacity,
      watermark_style: design.watermark.style,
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

  const activePreset = getPresetMeta(design.presetId);

  return (
    <div className="space-y-5">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="xl:hidden">
          <Segmented<"design" | "data" | "preview">
            label="Builder view"
            value={mobileTab}
            onChange={setMobileTab}
            options={[
              { id: "design", label: "Design" },
              { id: "data", label: "Data" },
              { id: "preview", label: "Preview" },
            ]}
          />
        </div>
        <div className="hidden xl:block">
          <Segmented<"studio" | "data">
            label="Left panel"
            value={leftTab}
            onChange={setLeftTab}
            options={[
              { id: "studio", label: "Design studio" },
              { id: "data", label: "Invoice data" },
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

      {error && <ErrorBox message={error} />}

      {savedDoc && savedDoc.document_id && (
        <Alert
          tone="success"
          title="Invoice saved to DocDesk"
          action={
            <Link href={`/documents/${savedDoc.document_id}`} className={buttonClass("primary", "sm")}>
              Open document <Icon name="arrowRight" size={14} />
            </Link>
          }
        >
          {savedDoc.filename} has been generated with your selected design and queued for extraction, search, and cross-verification.
        </Alert>
      )}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)]">
        {/* Left Column: Design Studio OR Invoice Data */}
        <div className="space-y-5">
          <div className={cx(mobileTab !== "design" && "hidden", "xl:hidden")}>
            <Card title="Design Studio" description={`Active: ${mode === "html" ? "Custom HTML" : activePreset.name}`}>
              <DesignStudioPanel
                design={design}
                onDesignChange={setDesign}
                mode={mode}
                onModeChange={setMode}
                customHtml={customHtml}
                onCustomHtmlChange={setCustomHtml}
                supplierName={form.supplier_name}
                savedTemplates={savedTemplates}
                onSavedTemplatesChange={setSavedTemplates}
                activeSavedId={activeSavedId}
                onSelectSaved={selectSavedTemplate}
                onActiveSavedIdChange={setActiveSavedId}
              />
            </Card>
          </div>

          <div className={cx("hidden", leftTab === "studio" && "xl:block")}>
            <Card
              title="Design Studio"
              description={`Active: ${mode === "html" ? "Custom HTML template" : activePreset.name}${design.watermark.enabled ? " · Watermark ON" : ""}`}
            >
              <DesignStudioPanel
                design={design}
                onDesignChange={setDesign}
                mode={mode}
                onModeChange={setMode}
                customHtml={customHtml}
                onCustomHtmlChange={setCustomHtml}
                supplierName={form.supplier_name}
                savedTemplates={savedTemplates}
                onSavedTemplatesChange={setSavedTemplates}
                activeSavedId={activeSavedId}
                onSelectSaved={selectSavedTemplate}
                onActiveSavedIdChange={setActiveSavedId}
              />
            </Card>
          </div>

          <div
            className={cx(
              "space-y-5",
              mobileTab !== "data" && "hidden",
              leftTab === "data" ? "xl:block" : "xl:hidden",
            )}
          >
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
                  <CurrencyPicker
                    id="cb-cur"
                    ariaLabel="Invoice currency"
                    value={effectiveCurrency}
                    onChange={(code) => setField("currency", code)}
                  />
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

            <Card title="Parties" description="Save recurring suppliers and clients for 1-click autofill.">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Load saved supplier"
                      value={selectedSupplierId}
                      onChange={(e) => applyParty(e.target.value, "supplier")}
                      className={cx(selectClass, "h-8 flex-1 text-xs")}
                    >
                      <option value="">Saved suppliers ({suppliers.length})…</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void saveParty("supplier")}
                      title="Save current supplier to directory"
                      className={cx(buttonClass("secondary", "sm"), "h-8 px-2 text-xs")}
                    >
                      + Save
                    </button>
                    {selectedSupplierId && (
                      <button
                        type="button"
                        onClick={() => void removeParty(selectedSupplierId, "supplier")}
                        aria-label="Delete selected supplier"
                        title="Delete saved supplier"
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    )}
                  </div>
                  <div>
                    <label htmlFor="cb-sup" className={labelClass}>From (Supplier name)</label>
                    <input
                      id="cb-sup"
                      className={inputClass}
                      maxLength={512}
                      value={form.supplier_name}
                      onChange={(e) => setField("supplier_name", e.target.value)}
                      placeholder="Your company name"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="cb-sup-email" className={labelClass}>Email (optional)</label>
                      <input
                        id="cb-sup-email"
                        type="email"
                        className={inputClass}
                        maxLength={256}
                        value={form.supplier_email}
                        onChange={(e) => setField("supplier_email", e.target.value)}
                        placeholder="billing@company.com"
                      />
                    </div>
                    <div>
                      <label htmlFor="cb-sup-phone" className={labelClass}>Phone (optional)</label>
                      <input
                        id="cb-sup-phone"
                        type="tel"
                        className={inputClass}
                        maxLength={64}
                        value={form.supplier_phone}
                        onChange={(e) => setField("supplier_phone", e.target.value)}
                        placeholder="+880 1XXX-XXXXXX"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="cb-sup-d" className={labelClass}>Address / details (optional)</label>
                    <textarea
                      id="cb-sup-d"
                      rows={3}
                      maxLength={500}
                      className={textareaClass}
                      value={form.supplier_details}
                      onChange={(e) => setField("supplier_details", e.target.value)}
                      placeholder={"Street address\nCity, ZIP / Country"}
                    />
                  </div>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Load saved client"
                      value={selectedCustomerId}
                      onChange={(e) => applyParty(e.target.value, "customer")}
                      className={cx(selectClass, "h-8 flex-1 text-xs")}
                    >
                      <option value="">Saved clients ({customers.length})…</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void saveParty("customer")}
                      title="Save current client to directory"
                      className={cx(buttonClass("secondary", "sm"), "h-8 px-2 text-xs")}
                    >
                      + Save
                    </button>
                    {selectedCustomerId && (
                      <button
                        type="button"
                        onClick={() => void removeParty(selectedCustomerId, "customer")}
                        aria-label="Delete selected client"
                        title="Delete saved client"
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    )}
                  </div>
                  <div>
                    <label htmlFor="cb-cust" className={labelClass}>Bill to (Customer name)</label>
                    <input
                      id="cb-cust"
                      className={inputClass}
                      maxLength={512}
                      value={form.customer_name}
                      onChange={(e) => setField("customer_name", e.target.value)}
                      placeholder="Client company name"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="cb-cust-email" className={labelClass}>Email (optional)</label>
                      <input
                        id="cb-cust-email"
                        type="email"
                        className={inputClass}
                        maxLength={256}
                        value={form.customer_email}
                        onChange={(e) => setField("customer_email", e.target.value)}
                        placeholder="ap@client.com"
                      />
                    </div>
                    <div>
                      <label htmlFor="cb-cust-phone" className={labelClass}>Phone (optional)</label>
                      <input
                        id="cb-cust-phone"
                        type="tel"
                        className={inputClass}
                        maxLength={64}
                        value={form.customer_phone}
                        onChange={(e) => setField("customer_phone", e.target.value)}
                        placeholder="+880 1XXX-XXXXXX"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="cb-cust-d" className={labelClass}>Address / details (optional)</label>
                    <textarea
                      id="cb-cust-d"
                      rows={3}
                      maxLength={500}
                      className={textareaClass}
                      value={form.customer_details}
                      onChange={(e) => setField("customer_details", e.target.value)}
                      placeholder={"Street address\nCity, ZIP / Country"}
                    />
                  </div>
                </div>
              </div>
            </Card>

            <Card
              title="Line items"
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Add item from catalog"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) addCatalogLine(e.target.value);
                    }}
                    className={cx(selectClass, "h-8 w-44 text-xs")}
                  >
                    <option value="">+ From catalog ({catalogItems.length})…</option>
                    {catalogItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.description} ({it.currency ?? effectiveCurrency} {it.unit_price})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className={buttonClass("secondary", "sm")}
                    onClick={() =>
                      setLines((prev) => [...prev, { key: nextKey(), description: "", quantity: "1", unit_price: "0.00" }])
                    }
                  >
                    <Icon name="plus" size={14} /> Add row
                  </button>
                </div>
              }
            >
              {catalogItems.length > 0 && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setShowCatalogManage((v) => !v)}
                    className="inline-flex items-center gap-1 font-medium text-ink-500 hover:text-ink-900"
                  >
                    <Icon name={showCatalogManage ? "chevronUp" : "chevronDown"} size={13} />
                    Manage saved catalog ({catalogItems.length})
                  </button>
                </div>
              )}
              {showCatalogManage && catalogItems.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-1.5 rounded-lg border border-line bg-paper/50 p-2.5">
                  {catalogItems.map((it) => (
                    <span key={it.id} className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-2 py-1 text-xs text-ink-700">
                      <span className="max-w-44 truncate">{it.description}</span>
                      <span className="num text-ink-400">{it.unit_price}</span>
                      <button
                        type="button"
                        onClick={() => void removeCatalogItem(it.id)}
                        aria-label={`Delete ${it.description}`}
                        className="text-ink-400 hover:text-red-600"
                      >
                        <Icon name="x" size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="space-y-3">
                {lines.map((l, idx) => {
                  const amt = multiplyUnits(l.quantity, l.unit_price);
                  return (
                    <div
                      key={l.key}
                      className="grid grid-cols-1 gap-2 rounded-lg border border-line bg-paper/40 p-3 sm:grid-cols-[minmax(0,1fr)_72px_104px_88px_68px] sm:items-end"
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
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => void saveLineToCatalog(l)}
                          title="Save item to catalog"
                          aria-label={`Save line ${idx + 1} to catalog`}
                          className="grid h-9 w-8 place-items-center rounded-lg text-ink-400 transition hover:bg-ember-50 hover:text-ember-600"
                        >
                          <Icon name="bookmark" size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeLine(l.key)}
                          disabled={lines.length <= 1}
                          aria-label={`Remove line ${idx + 1}`}
                          className="grid h-9 w-8 place-items-center rounded-lg text-ink-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      </div>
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
                    <dd className="num font-medium text-ink-800">{effectiveCurrency} {groupDigits(totals.subtotal)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-400">Tax</dt>
                    <dd className="num font-medium text-ink-800">{effectiveCurrency} {groupDigits(totals.tax)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-400">Total</dt>
                    <dd className="num font-display text-lg font-bold text-ember-600">{effectiveCurrency} {groupDigits(totals.total)}</dd>
                  </div>
                </dl>
              </div>
            </Card>

            <Card title="Notes & payment terms">
              <label htmlFor="cb-notes" className="sr-only">Notes</label>
              <textarea
                id="cb-notes"
                rows={4}
                maxLength={1000}
                className={textareaClass}
                value={form.notes}
                onChange={(e) => setField("notes", e.target.value)}
                placeholder="Bank details, payment terms, or thank-you message"
              />
            </Card>
          </div>

          {/* Sticky action bar docked flush to the bottom edge */}
          <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 rounded-t-lg rounded-b-none border border-b-0 border-line bg-white px-3.5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgb(28_28_28/0.16)]">
            <button type="button" onClick={() => printInvoiceHtml(compiledHtml)} className={buttonClass("ghost")}>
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

        {/* Right Column: Live A4 Preview */}
        <div className={cx("xl:sticky xl:top-6", mobileTab !== "preview" && "hidden xl:block")}>
          <div className="mb-2 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold uppercase tracking-[0.12em] text-ink-400">
              Live A4 preview · {mode === "html" ? "Custom HTML" : activePreset.name}
            </span>
            {design.watermark.enabled && (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                Watermark: {design.watermark.text.trim() || form.supplier_name.trim() || "COMPANY"}
              </span>
            )}
          </div>
          <InvoicePreview html={compiledHtml} />
        </div>
      </div>
    </div>
  );
}
