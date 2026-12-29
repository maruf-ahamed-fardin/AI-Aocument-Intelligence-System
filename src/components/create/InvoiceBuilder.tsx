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
  const [myDesignOpen, setMyDesignOpen] = useState(false);
  const [quickSaveOpen, setQuickSaveOpen] = useState(false);
  const [quickSaveName, setQuickSaveName] = useState("");
  const [quickSaveDefault, setQuickSaveDefault] = useState(true);
  const [quickSaveBusy, setQuickSaveBusy] = useState(false);
  const myDesignRef = useRef<HTMLDivElement>(null);
  const [leftTab, setLeftTab] = useState<"studio" | "data">("data");
  const [mobileTab, setMobileTab] = useState<"design" | "data" | "preview">("data");
  const [showValidation, setShowValidation] = useState(false);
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

  // Close My Design dropdown on outside click or Escape.
  useEffect(() => {
    if (!myDesignOpen) return;
    function onDocClick(e: MouseEvent) {
      if (myDesignRef.current && !myDesignRef.current.contains(e.target as Node)) {
        setMyDesignOpen(false);
        setQuickSaveOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMyDesignOpen(false);
        setQuickSaveOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [myDesignOpen]);

  const activeSaved = savedTemplates.find((t) => t.id === activeSavedId) ?? null;

  function persistLocalBackup(items: SavedTemplateOut[]) {
    try {
      localStorage.setItem("docdesk-saved-invoice-designs", JSON.stringify(items));
    } catch {
      // ignore quota errors
    }
  }

  async function quickSaveCurrentDesign() {
    const name = quickSaveName.trim();
    if (!name) {
      notify("Enter a name for your design.", "error");
      return;
    }
    setQuickSaveBusy(true);
    try {
      const created = await api.saveTemplate({
        name,
        mode,
        design_config: design as unknown as Record<string, unknown>,
        custom_html: mode === "html" ? customHtml : customHtml || null,
        is_default: quickSaveDefault,
      });
      const base = quickSaveDefault ? savedTemplates.map((t) => ({ ...t, is_default: false })) : savedTemplates;
      const next = [created, ...base];
      setSavedTemplates(next);
      persistLocalBackup(next);
      setActiveSavedId(created.id);
      setQuickSaveName("");
      setQuickSaveOpen(false);
      notify(`Saved "${created.name}" to My Design.`, "success");
    } catch {
      const localItem: SavedTemplateOut = {
        id: `local-${Date.now()}`,
        name,
        mode,
        design_config: design as unknown as Record<string, unknown>,
        custom_html: mode === "html" ? customHtml : customHtml || null,
        is_default: quickSaveDefault,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const base = quickSaveDefault ? savedTemplates.map((t) => ({ ...t, is_default: false })) : savedTemplates;
      const next = [localItem, ...base];
      setSavedTemplates(next);
      persistLocalBackup(next);
      setActiveSavedId(localItem.id);
      setQuickSaveName("");
      setQuickSaveOpen(false);
      notify(`Saved "${name}" locally.`, "info");
    } finally {
      setQuickSaveBusy(false);
    }
  }

  async function quickSetDefaultDesign(id: string) {
    try {
      await api.updateSavedTemplate(id, { is_default: true });
      const next = savedTemplates.map((t) => ({ ...t, is_default: t.id === id }));
      setSavedTemplates(next);
      persistLocalBackup(next);
      notify("Default invoice design updated.", "success");
    } catch (e) {
      notify(errorMessage(e), "error");
    }
  }

  async function quickDeleteSavedDesign(id: string) {
    const target = savedTemplates.find((t) => t.id === id);
    try {
      if (!id.startsWith("local-")) await api.deleteSavedTemplate(id);
      const next = savedTemplates.filter((t) => t.id !== id);
      setSavedTemplates(next);
      persistLocalBackup(next);
      if (activeSavedId === id) setActiveSavedId(null);
      notify(`Deleted "${target?.name ?? "design"}".`, "info");
    } catch (e) {
      notify(errorMessage(e), "error");
    }
  }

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
    setShowValidation(false);
    setSavedDoc(null);
    notify("Sample invoice filled — ready to customize or export PDF!", "info");
  }

  function resetAll() {
    setForm(defaultState());
    setLines([{ key: nextKey(), description: "", quantity: "1", unit_price: "0.00" }]);
    setError(null);
    setShowValidation(false);
    setSavedDoc(null);
  }

  const validationIssues = useMemo(() => {
    const issues: { id: string; fieldId: string; shortLabel: string; message: string }[] = [];
    if (!form.invoice_number.trim()) {
      issues.push({ id: "num", fieldId: "cb-num", shortLabel: "Invoice #", message: "Enter an invoice number." });
    }
    if (!form.supplier_name.trim()) {
      issues.push({ id: "sup", fieldId: "cb-sup", shortLabel: "From (Supplier)", message: "Enter your company or supplier name." });
    }
    if (!form.customer_name.trim()) {
      issues.push({ id: "cust", fieldId: "cb-cust", shortLabel: "Bill to (Client)", message: "Enter the customer or client name." });
    }
    const validLines = lines.filter((l) => l.description.trim() !== "");
    if (validLines.length === 0) {
      issues.push({
        id: "items",
        fieldId: `li-d-${lines[0]?.key ?? 1}`,
        shortLabel: "1 Line Item",
        message: "Add at least one item description.",
      });
    } else {
      for (const l of validLines) {
        const q = Number(l.quantity);
        const p = Number(l.unit_price);
        if (!Number.isFinite(q) || q <= 0) {
          issues.push({
            id: `qty-${l.key}`,
            fieldId: `li-q-${l.key}`,
            shortLabel: "Item Qty",
            message: `Quantity must be greater than 0 for "${l.description}".`,
          });
        }
        if (!Number.isFinite(p) || p < 0) {
          issues.push({
            id: `price-${l.key}`,
            fieldId: `li-p-${l.key}`,
            shortLabel: "Unit Price",
            message: `Unit price must be 0 or higher for "${l.description}".`,
          });
        }
      }
    }
    const tax = Number(form.tax_rate || "0");
    if (!Number.isFinite(tax) || tax < 0 || tax > 100) {
      issues.push({ id: "tax", fieldId: "cb-tax", shortLabel: "Tax Rate", message: "Tax rate must be between 0 and 100%." });
    }
    return issues;
  }, [form.invoice_number, form.supplier_name, form.customer_name, form.tax_rate, lines]);

  const issueFor = (fieldId: string) => validationIssues.find((i) => i.fieldId === fieldId);

  function jumpToField(fieldId: string) {
    setLeftTab("data");
    setMobileTab("data");
    setTimeout(() => {
      const el = document.getElementById(fieldId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        (el as HTMLElement).focus();
      }
    }, 60);
  }

  function buildPayload(): CreateInvoicePayload | null {
    if (validationIssues.length > 0) {
      const first = validationIssues[0];
      setShowValidation(true);
      setError(first.message);
      notify(`Almost ready — ${first.message}`, "error");
      jumpToField(first.fieldId);
      return null;
    }
    const validLines = lines.filter((l) => l.description.trim() !== "");
    const tax = Number(form.tax_rate || "0");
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
  const isBlankForm =
    !form.supplier_name.trim() &&
    !form.customer_name.trim() &&
    lines.every((l) => !l.description.trim());
  const ready = validationIssues.length === 0;

  return (
    <div className="space-y-5">
      {/* Guided Stepper Toolbar (Desktop 2-step + Mobile 3-step) */}
      <div className="flex flex-col gap-2.5 xl:flex-row xl:items-stretch xl:justify-between xl:gap-3">
        {/* Mobile 3-Step Switcher */}
        <div role="tablist" aria-label="Invoice builder steps" className="grid w-full grid-cols-3 gap-1 rounded-lg border border-line bg-ink-50/80 p-1 xl:hidden">
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "data"}
            onClick={() => setMobileTab("data")}
            className={cx(
              "flex h-9 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-semibold transition-all",
              mobileTab === "data" ? "bg-white text-ink-900 shadow-sm ring-1 ring-ink-100" : "text-ink-500 hover:text-ink-900",
            )}
          >
            <span>1. Details</span>
            {ready ? (
              <span aria-hidden className="h-2 w-2 rounded-full bg-emerald-500" />
            ) : (
              <span className="num rounded bg-amber-100 px-1 py-px text-[10px] font-bold text-amber-800">
                {validationIssues.length}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "design"}
            onClick={() => setMobileTab("design")}
            className={cx(
              "flex h-9 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-semibold transition-all",
              mobileTab === "design" ? "bg-white text-ink-900 shadow-sm ring-1 ring-ink-100" : "text-ink-500 hover:text-ink-900",
            )}
          >
            2. Design
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "preview"}
            onClick={() => setMobileTab("preview")}
            className={cx(
              "flex h-9 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-semibold transition-all",
              mobileTab === "preview" ? "bg-white text-ink-900 shadow-sm ring-1 ring-ink-100" : "text-ink-500 hover:text-ink-900",
            )}
          >
            3. Preview
          </button>
        </div>

        {/* Desktop 2-Step Guided Stepper */}
        <div role="tablist" aria-label="Invoice builder steps" className="hidden flex-1 gap-2.5 xl:grid xl:grid-cols-2">
          <button
            type="button"
            role="tab"
            aria-selected={leftTab === "data"}
            onClick={() => setLeftTab("data")}
            className={cx(
              "flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-left transition-all",
              leftTab === "data"
                ? "border-ember-400 bg-white shadow-sm ring-2 ring-ember-500/15"
                : "border-line bg-white/70 hover:border-line-strong hover:bg-white",
            )}
          >
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-ink-900">1. Invoice Details</p>
              <p className="truncate text-xs text-ink-500">From, bill to &amp; line items</p>
            </div>
            {ready ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                <Icon name="check" size={12} /> Ready
              </span>
            ) : (
              <span className="num shrink-0 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                {validationIssues.length} required
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={leftTab === "studio"}
            onClick={() => setLeftTab("studio")}
            className={cx(
              "flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-left transition-all",
              leftTab === "studio"
                ? "border-ember-400 bg-white shadow-sm ring-2 ring-ember-500/15"
                : "border-line bg-white/70 hover:border-line-strong hover:bg-white",
            )}
          >
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-ink-900">2. Design &amp; AI</p>
              <p className="truncate text-xs text-ink-500">
                {activeSaved ? activeSaved.name : mode === "html" ? "Custom / AI HTML" : activePreset.name}
                {design.watermark.enabled ? " · Watermark" : ""}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-ember-50 px-2.5 py-0.5 text-[11px] font-semibold text-ember-700 ring-1 ring-inset ring-ember-200">
              Customize
            </span>
          </button>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center xl:shrink-0">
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
            <Card title="Design Studio">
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
                onViewPreview={() => setMobileTab("preview")}
              />
            </Card>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-white px-3.5 py-3 shadow-[var(--shadow-card)]">
              <button
                type="button"
                onClick={() => {
                  setMobileTab("data");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={buttonClass("secondary", "sm")}
              >
                <Icon name="arrowLeft" size={14} /> Edit Details
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileTab("preview");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={buttonClass("primary", "sm")}
              >
                View A4 Preview <Icon name="arrowRight" size={14} />
              </button>
            </div>
          </div>

          <div className={cx("hidden", leftTab === "studio" && "xl:block")}>
            <Card title="Design Studio">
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
            {isBlankForm && (
              <div className="flex flex-col gap-2.5 rounded-lg border border-ember-200 bg-ember-50/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs font-medium text-ink-700">
                  Want to test quickly? Fill realistic sample data in 1 click to preview templates &amp; PDF export.
                </p>
                <button type="button" onClick={fillSample} className={cx(buttonClass("primary", "sm"), "shrink-0")}>
                  <Icon name="pulse" size={14} /> Fill sample
                </button>
              </div>
            )}

            <Card title="Invoice details">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cb-num" className={labelClass}>
                    Invoice number <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="cb-num"
                    className={inputClass}
                    maxLength={128}
                    aria-invalid={showValidation && Boolean(issueFor("cb-num"))}
                    value={form.invoice_number}
                    onChange={(e) => setField("invoice_number", e.target.value)}
                    placeholder="INV-2026-001"
                  />
                  {showValidation && issueFor("cb-num") && (
                    <p className="mt-1 text-xs font-medium text-red-600">{issueFor("cb-num")!.message}</p>
                  )}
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
                    <label htmlFor="cb-sup" className={labelClass}>
                      From (Supplier name) <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="cb-sup"
                      className={inputClass}
                      maxLength={512}
                      aria-invalid={showValidation && Boolean(issueFor("cb-sup"))}
                      value={form.supplier_name}
                      onChange={(e) => setField("supplier_name", e.target.value)}
                      placeholder="Your company name"
                    />
                    {showValidation && issueFor("cb-sup") && (
                      <p className="mt-1 text-xs font-medium text-red-600">{issueFor("cb-sup")!.message}</p>
                    )}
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
                    <label htmlFor="cb-cust" className={labelClass}>
                      Bill to (Customer name) <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="cb-cust"
                      className={inputClass}
                      maxLength={512}
                      aria-invalid={showValidation && Boolean(issueFor("cb-cust"))}
                      value={form.customer_name}
                      onChange={(e) => setField("customer_name", e.target.value)}
                      placeholder="Client company name"
                    />
                    {showValidation && issueFor("cb-cust") && (
                      <p className="mt-1 text-xs font-medium text-red-600">{issueFor("cb-cust")!.message}</p>
                    )}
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
                <div className="flex w-full items-center gap-2 sm:w-auto">
                  <select
                    aria-label="Add item from catalog"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) addCatalogLine(e.target.value);
                    }}
                    className={cx(selectClass, "h-9 min-w-0 flex-1 text-xs sm:h-8 sm:w-44 sm:flex-none")}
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
                      className="grid grid-cols-2 gap-2.5 rounded-lg border border-line bg-paper/40 p-3 sm:grid-cols-[minmax(0,1fr)_72px_104px_88px_68px] sm:items-end sm:gap-2"
                    >
                      <div className="col-span-2 sm:col-span-1">
                        <label htmlFor={`li-d-${l.key}`} className={labelClass}>
                          Description {lines.length > 1 ? `#${idx + 1}` : ""}{idx === 0 && <span className="ml-0.5 text-red-500">*</span>}
                        </label>
                        <input
                          id={`li-d-${l.key}`}
                          className={cx(inputClass, "h-10 sm:h-9")}
                          maxLength={500}
                          aria-invalid={showValidation && Boolean(issueFor(`li-d-${l.key}`))}
                          value={l.description}
                          onChange={(e) => updateLine(l.key, "description", e.target.value)}
                          placeholder="Service or product"
                        />
                        {showValidation && issueFor(`li-d-${l.key}`) && (
                          <p className="mt-1 text-xs font-medium text-red-600">{issueFor(`li-d-${l.key}`)!.message}</p>
                        )}
                      </div>
                      <div>
                        <label htmlFor={`li-q-${l.key}`} className={labelClass}>Qty</label>
                        <input
                          id={`li-q-${l.key}`}
                          inputMode="decimal"
                          aria-invalid={showValidation && Boolean(issueFor(`li-q-${l.key}`))}
                          className={cx(inputClass, "num h-10 text-right sm:h-9")}
                          value={l.quantity}
                          onChange={(e) => updateLine(l.key, "quantity", e.target.value)}
                        />
                      </div>
                      <div>
                        <label htmlFor={`li-p-${l.key}`} className={labelClass}>Unit price</label>
                        <input
                          id={`li-p-${l.key}`}
                          inputMode="decimal"
                          aria-invalid={showValidation && Boolean(issueFor(`li-p-${l.key}`))}
                          className={cx(inputClass, "num h-10 text-right sm:h-9")}
                          value={l.unit_price}
                          onChange={(e) => updateLine(l.key, "unit_price", e.target.value)}
                        />
                      </div>
                      <div className="col-span-2 flex items-center justify-between border-t border-line/70 pt-2 sm:contents">
                        <div className="flex items-baseline gap-2 sm:block sm:text-right">
                          <span className="text-xs font-semibold text-ink-500 sm:mb-1.5 sm:block sm:text-ink-600">Amount</span>
                          <p className="num flex items-center text-sm font-semibold text-ink-900 sm:h-9 sm:justify-end">
                            {amt !== null ? groupDigits(unitsToString(amt)) : "0.00"}
                          </p>
                        </div>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => void saveLineToCatalog(l)}
                            title="Save item to catalog"
                            aria-label={`Save line ${idx + 1} to catalog`}
                            className="grid h-9 w-9 place-items-center rounded-lg text-ink-400 transition hover:bg-ember-50 hover:text-ember-600 sm:w-8"
                          >
                            <Icon name="bookmark" size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeLine(l.key)}
                            disabled={lines.length <= 1}
                            aria-label={`Remove line ${idx + 1}`}
                            className="grid h-9 w-9 place-items-center rounded-lg text-ink-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-30 sm:w-8"
                          >
                            <Icon name="trash" size={15} />
                          </button>
                        </div>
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
                    aria-invalid={showValidation && Boolean(issueFor("cb-tax"))}
                    className={cx(inputClass, "num h-9 text-right")}
                    value={form.tax_rate}
                    onChange={(e) => setField("tax_rate", e.target.value)}
                  />
                  {showValidation && issueFor("cb-tax") && (
                    <p className="mt-1 text-xs font-medium text-red-600">{issueFor("cb-tax")!.message}</p>
                  )}
                </div>
                <dl className="grid grid-cols-3 gap-2 rounded-lg bg-paper/70 p-3 text-sm sm:flex sm:flex-wrap sm:items-center sm:justify-end sm:gap-x-6 sm:gap-y-1 sm:bg-transparent sm:p-0">
                  <div className="min-w-0">
                    <dt className="text-[11px] text-ink-400 sm:text-xs">Subtotal</dt>
                    <dd className="num truncate text-[13px] font-medium text-ink-800 sm:text-sm">{effectiveCurrency} {groupDigits(totals.subtotal)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[11px] text-ink-400 sm:text-xs">Tax</dt>
                    <dd className="num truncate text-[13px] font-medium text-ink-800 sm:text-sm">{effectiveCurrency} {groupDigits(totals.tax)}</dd>
                  </div>
                  <div className="min-w-0 text-right sm:text-left">
                    <dt className="text-[11px] text-ink-400 sm:text-xs">Total</dt>
                    <dd className="num truncate font-display text-base font-bold text-ember-600 sm:text-lg">{effectiveCurrency} {groupDigits(totals.total)}</dd>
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

            {/* Step 1 -> Step 2 Navigation Strip */}
            <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-white px-4 py-3 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-ink-500">
                Next step: pick from 20 templates, add a watermark, or generate with AI.
              </p>
              <button
                type="button"
                onClick={() => {
                  setLeftTab("studio");
                  setMobileTab("design");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={cx(buttonClass("secondary", "sm"), "w-full shrink-0 sm:w-auto")}
              >
                Customize Design &amp; AI <Icon name="arrowRight" size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Live A4 Preview */}
        <div className={cx("xl:sticky xl:top-6", mobileTab !== "preview" && "hidden xl:block")}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="truncate font-semibold uppercase tracking-[0.12em] text-ink-400">
                Live A4 preview · {activeSaved ? activeSaved.name : mode === "html" ? "Custom HTML" : activePreset.name}
              </span>
              {design.watermark.enabled && (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                  WM: {design.watermark.text.trim() || form.supplier_name.trim() || "COMPANY"}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <div ref={myDesignRef} className="relative">
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={myDesignOpen}
                  onClick={() => {
                    setMyDesignOpen((v) => !v);
                    setQuickSaveOpen(false);
                  }}
                  className={cx(
                    "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition",
                    activeSaved || myDesignOpen
                      ? "border-ember-300 bg-ember-50 text-ember-800"
                      : "border-line-strong bg-white text-ink-700 hover:border-ink-300 hover:bg-ink-50",
                  )}
                >
                  <Icon name="bookmark" size={12} className={activeSaved || myDesignOpen ? "text-ember-600" : "text-ink-400"} />
                  <span>My Design</span>
                  {savedTemplates.length > 0 && (
                    <span className="num rounded bg-black/[0.06] px-1 text-[10px] font-bold">
                      {savedTemplates.length}
                    </span>
                  )}
                  <Icon name="chevronDown" size={12} className={cx("transition-transform", myDesignOpen && "rotate-180")} />
                </button>

                {myDesignOpen && (
                  <div
                    role="menu"
                    aria-label="My saved designs"
                    className="absolute right-0 top-[calc(100%+6px)] z-30 w-[min(288px,calc(100vw-2rem))] overflow-hidden rounded-lg border border-line-strong bg-white shadow-[var(--shadow-raised)]"
                  >
                    <div className="flex items-center justify-between border-b border-line bg-paper/60 px-3 py-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-ink-500">
                        My Saved Designs
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickSaveOpen((v) => !v);
                          if (!quickSaveName && activeSaved) setQuickSaveName(`${activeSaved.name} copy`);
                        }}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-ember-700 transition hover:bg-ember-50"
                      >
                        <Icon name="plus" size={11} /> Save current
                      </button>
                    </div>

                    {quickSaveOpen && (
                      <div className="space-y-2 border-b border-line bg-ember-50/40 p-2.5">
                        <input
                          autoFocus
                          type="text"
                          maxLength={64}
                          value={quickSaveName}
                          onChange={(e) => setQuickSaveName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void quickSaveCurrentDesign();
                            }
                          }}
                          placeholder="Design name (e.g. My Brand)"
                          className={cx(inputClass, "h-8 bg-white text-xs sm:h-8")}
                        />
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-ink-600">
                            <input
                              type="checkbox"
                              checked={quickSaveDefault}
                              onChange={(e) => setQuickSaveDefault(e.target.checked)}
                              className="h-3.5 w-3.5 rounded accent-ember-600"
                            />
                            Set as default
                          </label>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => setQuickSaveOpen(false)}
                              className={buttonClass("ghost", "sm")}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={quickSaveBusy}
                              onClick={() => void quickSaveCurrentDesign()}
                              className={buttonClass("primary", "sm")}
                            >
                              {quickSaveBusy ? "Saving…" : "Save"}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    <ul className="scrollbar-thin max-h-60 overflow-y-auto p-1">
                      {savedTemplates.length === 0 ? (
                        <li className="px-3 py-5 text-center text-xs text-ink-400">
                          <p>No saved designs yet.</p>
                          <button
                            type="button"
                            onClick={() => setQuickSaveOpen(true)}
                            className="mt-2 font-semibold text-ember-600 hover:underline"
                          >
                            + Save current design
                          </button>
                        </li>
                      ) : (
                        savedTemplates.map((tpl) => {
                          const isSelected = tpl.id === activeSavedId;
                          const cfg = tpl.design_config as Partial<DesignConfig>;
                          return (
                            <li
                              key={tpl.id}
                              className={cx(
                                "group flex items-center gap-1 rounded-md px-1 py-0.5 transition-colors",
                                isSelected ? "bg-ember-50" : "hover:bg-ink-50",
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  selectSavedTemplate(tpl);
                                  setMyDesignOpen(false);
                                }}
                                className="flex min-w-0 flex-1 items-center gap-2 px-1.5 py-1.5 text-left"
                              >
                                <span
                                  className="h-3 w-3 shrink-0 rounded-full border border-black/10"
                                  style={{ background: cfg.accentColor || "#4a38f5" }}
                                />
                                <span className="truncate text-xs font-semibold text-ink-900">{tpl.name}</span>
                                {tpl.is_default && (
                                  <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-px text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                                    Default
                                  </span>
                                )}
                                {isSelected && <Icon name="check" size={13} className="ml-auto shrink-0 text-ember-600" />}
                              </button>
                              {!tpl.is_default && !tpl.id.startsWith("local-") && (
                                <button
                                  type="button"
                                  onClick={() => void quickSetDefaultDesign(tpl.id)}
                                  title="Set as default"
                                  className="shrink-0 rounded px-1.5 py-1 text-[10px] font-semibold text-ink-400 transition hover:bg-white hover:text-ember-700"
                                >
                                  Set
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void quickDeleteSavedDesign(tpl.id)}
                                aria-label={`Delete ${tpl.name}`}
                                className="grid h-6 w-6 shrink-0 place-items-center rounded text-ink-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Icon name="trash" size={12} />
                              </button>
                            </li>
                          );
                        })
                      )}
                    </ul>

                    <div className="border-t border-line bg-paper/50 p-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setMyDesignOpen(false);
                          setLeftTab("studio");
                          setMobileTab("design");
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="flex w-full items-center justify-center gap-1 rounded-md py-1.5 text-[11.5px] font-semibold text-ink-600 transition hover:bg-white hover:text-ink-900"
                      >
                        Open Design Studio &amp; AI <Icon name="arrowRight" size={12} />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setLeftTab("data")}
                className={cx(
                  "hidden rounded-md px-2 py-1 text-[11px] font-semibold transition xl:inline-flex",
                  leftTab === "data" ? "bg-ink-900 text-white" : "text-ink-500 hover:bg-ink-100 hover:text-ink-900",
                )}
              >
                Edit details
              </button>
              <button
                type="button"
                onClick={() => setLeftTab("studio")}
                className={cx(
                  "hidden rounded-md px-2 py-1 text-[11px] font-semibold transition xl:inline-flex",
                  leftTab === "studio" ? "bg-ink-900 text-white" : "text-ink-500 hover:bg-ink-100 hover:text-ink-900",
                )}
              >
                Change design
              </button>
            </div>
          </div>
          <InvoicePreview html={compiledHtml} />
        </div>
      </div>

      {/* Readiness & Action Dock (clean normal flow on mobile so zero overlap; flush sticky on desktop) */}
      <div className="flex flex-col gap-2.5 rounded-lg border border-line-strong bg-white px-3.5 py-3 shadow-[var(--shadow-card)] lg:sticky lg:bottom-0 lg:z-20 lg:-mb-9 lg:flex-row lg:items-center lg:justify-between lg:gap-4 lg:rounded-b-none lg:border-b-0 lg:bg-white/95 lg:px-4 lg:py-3 lg:shadow-[0_-10px_28px_-12px_rgb(28_28_28/0.14)] lg:backdrop-blur-md">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs">
          {ready ? (
            <>
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
              <span className="font-semibold text-emerald-700">Ready</span>
              <span aria-hidden className="text-ink-300">·</span>
              <span className="truncate font-mono text-ink-600">{form.invoice_number}</span>
              <span aria-hidden className="text-ink-300">·</span>
              <span className="num font-display text-sm font-bold text-ink-900">
                {effectiveCurrency} {groupDigits(totals.total)}
              </span>
            </>
          ) : (
            <>
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
              <span className="font-semibold text-amber-800">Missing:</span>
              {validationIssues.slice(0, 4).map((issue) => (
                <button
                  key={issue.id}
                  type="button"
                  onClick={() => jumpToField(issue.fieldId)}
                  className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 ring-1 ring-inset ring-amber-200 transition hover:bg-amber-100"
                >
                  + {issue.shortLabel}
                </button>
              ))}
            </>
          )}
        </div>

        <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-2 sm:flex sm:flex-wrap sm:justify-end">
          <button type="button" onClick={() => printInvoiceHtml(compiledHtml)} className={cx(buttonClass("ghost"), "px-3 sm:px-4")}>
            <Icon name="printer" size={16} />
            <span className="max-sm:hidden">Print</span>
          </button>
          <button type="button" onClick={() => void handleDownload()} disabled={busy !== null} className={cx(buttonClass("secondary"), "px-3 sm:px-4")}>
            <Icon name="download" size={16} />
            <span className="sm:hidden">{busy === "download" ? "…" : "PDF"}</span>
            <span className="max-sm:hidden">{busy === "download" ? "Generating…" : "Download PDF"}</span>
          </button>
          <button type="button" onClick={() => void handleSave()} disabled={busy !== null} className={cx(buttonClass("accent"), "px-3 sm:px-4")}>
            <Icon name="filePlus" size={16} />
            <span className="sm:hidden">{busy === "save" ? "…" : "Save"}</span>
            <span className="max-sm:hidden">{busy === "save" ? "Saving…" : "Save Invoice"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
