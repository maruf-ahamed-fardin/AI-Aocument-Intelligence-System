"use client";

import { useRef, useState } from "react";
import { api, errorMessage, type AIDesignResponse, type SavedTemplateOut } from "@/lib/api";
import {
  createPresetDesign,
  exportDesignAsTemplateHtml,
  INVOICE_PRESETS,
  PLACEHOLDER_TAGS,
  SECTION_LABELS,
  type DensityChoice,
  type DesignConfig,
  type FontChoice,
  type InvoicePresetMeta,
  type SectionType,
  type TemplateCategory,
  type TemplateId,
  type WatermarkStyle,
} from "@/lib/invoiceTemplates";
import { cx } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { buttonClass, Chip, ErrorBox, inputClass, labelClass, selectClass, Spinner, textareaClass } from "@/components/ui";

const ACCENT_SWATCHES = [
  "#1d1d1f",
  "#4a38f5",
  "#5e6ad2",
  "#0969da",
  "#008060",
  "#0f2342",
  "#7c3aed",
  "#db2777",
  "#dc2626",
  "#b45309",
  "#f97316",
  "#7f1d1d",
];

const WATERMARK_CHIPS = ["", "PAID", "DRAFT", "CONFIDENTIAL", "ORIGINAL", "COPY"];
const FALLBACK_KEY = "docdesk-saved-invoice-designs";

const AI_STYLE_OPTIONS = [
  { id: "auto", label: "Auto (Best match)" },
  { id: "corporate", label: "Corporate & Formal" },
  { id: "modern", label: "Modern SaaS" },
  { id: "editorial", label: "Editorial & Serif" },
  { id: "minimal", label: "Ultra Minimal" },
  { id: "bold", label: "Bold & Creative" },
] as const;

const AI_PROMPT_CHIPS = [
  {
    label: "Luxury Gold & Navy",
    prompt: "Luxury executive invoice with deep navy header, warm gold accent borders, clean serif headings, and generous whitespace.",
  },
  {
    label: "BD Corporate VAT",
    prompt: "Professional Bangladeshi corporate VAT invoice with crisp indigo header bar, tax summary highlight box, and formal signature footer.",
  },
  {
    label: "SaaS Dark Header",
    prompt: "Modern SaaS invoice with dark charcoal top banner, crisp white body, rounded summary badge, and right-aligned tabular totals.",
  },
  {
    label: "Swiss Minimal",
    prompt: "Ultra-minimal Swiss grid invoice in black and white with bold typography rules, sharp hairlines, and zero clutter.",
  },
  {
    label: "Creative Agency",
    prompt: "Stylish creative studio invoice with asymmetric top color band, vibrant purple accent, bold invoice number, and modern table spacing.",
  },
  {
    label: "Medical Clinic",
    prompt: "Clean trustworthy medical clinic billing statement with calming teal header accent, clear patient/client details, and itemized fee table.",
  },
];

function MiniThumbnail({ preset }: { preset: InvoicePresetMeta }) {
  if (preset.id === "sidebar") {
    return (
      <div className="flex h-20 w-full overflow-hidden rounded border border-line bg-white">
        <div className="w-[34%] space-y-1.5 p-1.5" style={{ background: preset.accent }}>
          <div className="h-1.5 w-6 rounded bg-white/90" />
          <div className="h-1 w-4 rounded bg-white/50" />
          <div className="mt-4 h-3 rounded bg-black/25" />
        </div>
        <div className="flex-1 space-y-1.5 p-2">
          <div className="h-2 w-10 rounded bg-black/80" />
          <div className="h-1 w-full rounded bg-black/10" />
          <div className="h-1 w-full rounded bg-black/10" />
          <div className="ml-auto h-1.5 w-8 rounded" style={{ background: preset.accent }} />
        </div>
      </div>
    );
  }
  if (preset.id === "bento") {
    return (
      <div className="h-20 w-full space-y-1 rounded border border-line bg-[#f4f4f6] p-1.5">
        <div className="flex h-6 gap-1">
          <div className="flex-1 rounded bg-[#18181b]" />
          <div className="w-8 rounded" style={{ background: preset.accent }} />
        </div>
        <div className="flex h-4 gap-1">
          <div className="flex-1 rounded bg-white" />
          <div className="flex-1 rounded bg-white" />
          <div className="flex-1 rounded bg-white" />
        </div>
        <div className="h-6 rounded bg-white" />
      </div>
    );
  }
  if (preset.id === "receipt") {
    return (
      <div className="grid h-20 w-full place-items-center rounded border border-line bg-[#f3f4f6] p-1.5">
        <div className="flex h-full w-12 flex-col items-center justify-between border border-dashed border-black/30 bg-white px-1 py-1.5">
          <div className="h-1.5 w-6 rounded bg-black/70" />
          <div className="w-full border-t border-dotted border-black/30" />
          <div className="h-1 w-full rounded bg-black/15" />
          <div className="h-1 w-full rounded bg-black/15" />
          <div className="h-2 w-8 bg-[repeating-linear-gradient(90deg,#111_0_1px,transparent_1px_2px)]" />
        </div>
      </div>
    );
  }
  if (preset.id === "frame") {
    return (
      <div className="relative h-20 w-full rounded border-2 border-[#1c1917] bg-[#fffef9] p-1">
        <div className="flex h-full flex-col items-center justify-between border p-1.5" style={{ borderColor: preset.accent }}>
          <div className="h-3 w-3 rounded-full border" style={{ borderColor: preset.accent }} />
          <div className="h-1 w-10 rounded bg-black/20" />
          <div className="h-1.5 w-12 rounded" style={{ background: preset.accent, opacity: 0.7 }} />
        </div>
        <span className="pointer-events-none absolute inset-0 grid -rotate-12 place-items-center text-[8px] font-black tracking-[0.16em] text-black/15">WM</span>
      </div>
    );
  }
  if (preset.id === "brutalist") {
    return (
      <div className="flex h-20 w-full flex-col overflow-hidden rounded border-2 border-[#111] bg-white">
        <div className="flex h-6 border-b-2 border-[#111]">
          <div className="w-3/5 border-r-2 border-[#111] bg-[#facc15]" />
          <div className="flex-1 bg-white" />
        </div>
        <div className="flex-1 bg-white p-1.5">
          <div className="h-1.5 w-full bg-[#111]" />
          <div className="mt-1 h-1 w-3/4 bg-black/20" />
        </div>
        <div className="flex h-4 border-t-2 border-[#111]">
          <div className="w-1/2 border-r-2 border-[#111]" />
          <div className="flex-1" style={{ background: preset.accent }} />
        </div>
      </div>
    );
  }
  if (preset.id === "ledger") {
    return (
      <div className="flex h-20 w-full overflow-hidden rounded border border-line bg-white">
        <div className="w-2 shrink-0" style={{ background: preset.accent }} />
        <div className="flex-1 space-y-1.5 p-2">
          <div className="h-2 w-10 rounded bg-black/80" />
          <div className="flex items-center gap-1"><span className="h-1.5 w-2 rounded" style={{ background: preset.accent }} /><span className="h-1 flex-1 rounded bg-black/15" /></div>
          <div className="flex items-center gap-1"><span className="h-1.5 w-2 rounded" style={{ background: preset.accent }} /><span className="h-1 flex-1 rounded bg-black/15" /></div>
          <div className="h-3 rounded bg-slate-100" />
        </div>
      </div>
    );
  }
  if (preset.id === "ticket") {
    return (
      <div className="flex h-20 w-full flex-col overflow-hidden rounded border border-slate-300 bg-white">
        <div className="flex h-7 items-center justify-between bg-slate-50 px-2">
          <div className="h-1.5 w-8 rounded bg-black/60" />
          <div className="h-3 w-7 rounded" style={{ background: preset.accent }} />
        </div>
        <div className="border-t-2 border-dashed border-slate-300" />
        <div className="flex flex-1 flex-col justify-between p-2">
          <div className="h-1 w-full rounded bg-black/15" />
          <div className="mx-auto h-2 w-10 bg-[repeating-linear-gradient(90deg,#334155_0_1px,transparent_1px_2px)]" />
        </div>
      </div>
    );
  }
  if (preset.id === "wave" || preset.id === "ribbon") {
    return (
      <div className="relative flex h-20 w-full flex-col justify-between overflow-hidden rounded border border-line bg-white">
        <div>
          <div className="h-6 w-full" style={{ background: preset.accent }} />
          {preset.id === "ribbon" ? (
            <div className="mx-1.5 -mt-2 flex gap-1">
              <span className="h-3 flex-1 rounded-sm border border-slate-200 bg-white" />
              <span className="h-3 flex-1 rounded-sm border border-slate-200 bg-white" />
              <span className="h-3 flex-1 rounded-sm bg-[#111827]" />
            </div>
          ) : (
            <div className="-mt-2 h-3 w-full rounded-b-[50%]" style={{ background: preset.accent }} />
          )}
        </div>
        <div className="space-y-1 px-2 pb-2">
          <div className="h-1 w-full rounded bg-black/15" />
          <div className="ml-auto h-2 w-8 rounded-sm" style={{ background: preset.accent }} />
        </div>
      </div>
    );
  }
  if (preset.id === "magazine") {
    return (
      <div className="relative flex h-20 w-full flex-col overflow-hidden rounded border border-line bg-white p-1.5">
        <div className="flex items-end justify-between border-b-2 border-[#111] pb-1">
          <div className="h-3 w-12 rounded-sm bg-[#111]" />
          <div className="h-4 w-7 rounded-sm border-r-2 bg-slate-100" style={{ borderColor: preset.accent }} />
        </div>
        <div className="flex flex-1 gap-1.5 pt-1.5">
          <div className="w-1/3 border-r border-slate-200 pr-1"><div className="h-1 w-full rounded bg-black/20" /></div>
          <div className="flex-1 space-y-1"><div className="h-1 w-full rounded bg-black/15" /><div className="h-1 w-3/4 rounded bg-black/15" /></div>
        </div>
        <span className="pointer-events-none absolute inset-0 grid -rotate-12 place-items-center text-[8px] font-black tracking-[0.16em] text-black/15">WM</span>
      </div>
    );
  }

  const lightHeaders = new Set([
    "#ffffff",
    "#fbfaf7",
    "#f6f8fa",
    "#f1f8f5",
    "#f5f3ff",
    "#fff1f2",
    "#fcfbf7",
  ]);
  const isDark = !lightHeaders.has(preset.headerBg.toLowerCase());
  return (
    <div
      className="relative h-20 w-full overflow-hidden rounded border border-line"
      style={{ background: preset.pageBg }}
    >
      <div
        className="flex h-7 items-center justify-between px-2"
        style={{
          background: preset.headerBg,
          borderTop: !isDark ? `3px solid ${preset.accent}` : undefined,
          borderBottom: preset.id === "swiss" ? "2px solid #111" : "1px solid #e5e7eb",
        }}
      >
        <span
          className="h-1.5 w-10 rounded-full"
          style={{ background: isDark ? "#ffffff" : preset.headerFg, opacity: isDark ? 0.9 : 0.75 }}
        />
        <span className="h-2 w-6 rounded-sm" style={{ background: preset.accent }} />
      </div>
      <div className="space-y-1.5 px-2 pt-2">
        <div className="flex gap-1.5">
          <span className="h-1 w-8 rounded bg-black/15" />
          <span className="ml-auto h-1 w-6 rounded bg-black/10" />
        </div>
        <div className="h-3.5 rounded-sm bg-black/[0.04] px-1 pt-1">
          <div className="h-1 w-full rounded bg-black/15" />
        </div>
        <div className="flex justify-end">
          <span className="h-2 w-10 rounded-sm" style={{ background: preset.accent, opacity: 0.85 }} />
        </div>
      </div>
      {preset.defaultWatermark && (
        <span className="pointer-events-none absolute inset-0 grid -rotate-12 place-items-center text-[9px] font-black tracking-[0.18em] text-black/15">
          WATERMARK
        </span>
      )}
    </div>
  );
}

function writeLocalBackup(items: SavedTemplateOut[]) {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function DesignStudioPanel({
  design,
  onDesignChange,
  mode,
  onModeChange,
  customHtml,
  onCustomHtmlChange,
  supplierName,
  savedTemplates,
  onSavedTemplatesChange,
  activeSavedId,
  onSelectSaved,
  onActiveSavedIdChange,
  onViewPreview,
}: {
  design: DesignConfig;
  onDesignChange: (next: DesignConfig) => void;
  mode: "visual" | "html";
  onModeChange: (next: "visual" | "html") => void;
  customHtml: string;
  onCustomHtmlChange: (html: string) => void;
  supplierName: string;
  savedTemplates: SavedTemplateOut[];
  onSavedTemplatesChange: (next: SavedTemplateOut[]) => void;
  activeSavedId: string | null;
  onSelectSaved: (tpl: SavedTemplateOut) => void;
  onActiveSavedIdChange: (id: string | null) => void;
  onViewPreview?: () => void;
}) {
  const { notify } = useToast();
  const [studioTab, setStudioTab] = useState<"templates" | "customize" | "ai" | "html">("templates");
  const [category, setCategory] = useState<"all" | "saved" | TemplateCategory>("all");
  const [showSaveBar, setShowSaveBar] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [saveName, setSaveName] = useState("");
  const [savingBusy, setSavingBusy] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiStyle, setAiStyle] = useState<string>("auto");
  const [aiAccent, setAiAccent] = useState<string>("");
  const [aiRefine, setAiRefine] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AIDesignResponse | null>(null);
  const htmlRef = useRef<HTMLTextAreaElement>(null);

  async function handleGenerateAI() {
    const trimmed = aiPrompt.trim();
    if (trimmed.length < 3) {
      setAiError("Describe your invoice design first (at least a few words).");
      return;
    }
    setAiBusy(true);
    setAiError(null);
    try {
      const res = await api.generateAIDesign({
        prompt: trimmed,
        style: aiStyle,
        accent_color: aiAccent || null,
        company_name: supplierName.trim() || null,
        current_html: aiRefine && mode === "html" && customHtml.trim() ? customHtml : null,
      });
      onCustomHtmlChange(res.html);
      onModeChange("html");
      onActiveSavedIdChange(null);
      setSaveName(res.name);
      setAiResult(res);
      setAiRefine(true);
      notify(`AI generated "${res.name}" — preview updated!`, "success");
    } catch (e) {
      const msg = errorMessage(e);
      setAiError(msg);
      notify(msg, "error");
    } finally {
      setAiBusy(false);
    }
  }

  const filteredPresets =
    category === "all" || category === "saved"
      ? INVOICE_PRESETS
      : INVOICE_PRESETS.filter((p) => p.category === category);

  const activeSaved = savedTemplates.find((s) => s.id === activeSavedId) ?? null;
  const activePresetMeta = INVOICE_PRESETS.find((p) => p.id === design.presetId);
  const activeLabel = activeSaved
    ? activeSaved.name
    : mode === "html"
      ? "Custom HTML"
      : activePresetMeta?.name ?? "Stripe Minimal";

  function applyPreset(id: TemplateId) {
    onDesignChange(createPresetDesign(id, design.logoDataUrl));
    onModeChange("visual");
    onActiveSavedIdChange(null);
    const meta = INVOICE_PRESETS.find((p) => p.id === id);
    if (meta) notify(`Applied "${meta.name}" template.`, "info");
  }

  function moveSection(from: number, to: number) {
    if (from === to || to < 0 || to >= design.sections.length) return;
    const next = [...design.sections];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onDesignChange({ ...design, sections: next });
  }

  function updateSection(id: SectionType, patch: Partial<{ style: TemplateId; visible: boolean }>) {
    onDesignChange({
      ...design,
      sections: design.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  }

  function handleLogoUpload(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notify("Please select a PNG, JPG, or WebP image.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 220;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        onDesignChange({ ...design, logoDataUrl: canvas.toDataURL("image/png") });
        notify("Company logo added to invoice.", "success");
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function loadCurrentIntoHtml() {
    onCustomHtmlChange(exportDesignAsTemplateHtml(design));
    onModeChange("html");
    notify("Current design exported to editable HTML.", "info");
  }

  function insertPlaceholder(tag: string) {
    const el = htmlRef.current;
    if (!el) {
      onCustomHtmlChange(customHtml + tag);
      return;
    }
    const start = el.selectionStart ?? customHtml.length;
    const end = el.selectionEnd ?? start;
    const next = customHtml.slice(0, start) + tag + customHtml.slice(end);
    onCustomHtmlChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + tag.length, start + tag.length);
    });
  }

  async function handleSaveNew(setDefault = false) {
    const name = saveName.trim();
    if (!name) {
      notify("Enter a name for your custom design.", "error");
      return;
    }
    setSavingBusy(true);
    try {
      const created = await api.saveTemplate({
        name,
        mode,
        design_config: design as unknown as Record<string, unknown>,
        custom_html: mode === "html" ? customHtml : customHtml || null,
        is_default: setDefault,
      });
      const base = setDefault ? savedTemplates.map((t) => ({ ...t, is_default: false })) : savedTemplates;
      const next = [created, ...base];
      onSavedTemplatesChange(next);
      writeLocalBackup(next);
      onActiveSavedIdChange(created.id);
      setSaveName("");
      setShowSaveBar(false);
      notify(`Saved "${created.name}" to Saved templates.`, "success");
      setStudioTab("templates");
      setCategory("saved");
    } catch {
      const localItem: SavedTemplateOut = {
        id: `local-${Date.now()}`,
        name,
        mode,
        design_config: design as unknown as Record<string, unknown>,
        custom_html: mode === "html" ? customHtml : customHtml || null,
        is_default: setDefault,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const base = setDefault ? savedTemplates.map((t) => ({ ...t, is_default: false })) : savedTemplates;
      const next = [localItem, ...base];
      onSavedTemplatesChange(next);
      writeLocalBackup(next);
      onActiveSavedIdChange(localItem.id);
      setSaveName("");
      setShowSaveBar(false);
      notify(`Saved "${name}" locally (backend unavailable).`, "info");
      setStudioTab("templates");
      setCategory("saved");
    } finally {
      setSavingBusy(false);
    }
  }

  async function handleOverwrite(targetId: string) {
    const existing = savedTemplates.find((s) => s.id === targetId);
    if (!existing) return;
    setSavingBusy(true);
    try {
      const updated = await api.updateSavedTemplate(targetId, {
        mode,
        design_config: design as unknown as Record<string, unknown>,
        custom_html: mode === "html" ? customHtml : customHtml || null,
      });
      const next = savedTemplates.map((s) => (s.id === targetId ? updated : s));
      onSavedTemplatesChange(next);
      writeLocalBackup(next);
      notify(`Updated "${existing.name}".`, "success");
    } catch {
      const next = savedTemplates.map((s) =>
        s.id === targetId
          ? {
              ...s,
              mode,
              design_config: design as unknown as Record<string, unknown>,
              custom_html: customHtml,
              updated_at: new Date().toISOString(),
            }
          : s,
      );
      onSavedTemplatesChange(next);
      writeLocalBackup(next);
      notify(`Updated "${existing.name}" locally.`, "info");
    } finally {
      setSavingBusy(false);
    }
  }

  async function handleSetDefault(targetId: string) {
    try {
      await api.updateSavedTemplate(targetId, { is_default: true });
      const next = savedTemplates.map((s) => ({ ...s, is_default: s.id === targetId }));
      onSavedTemplatesChange(next);
      writeLocalBackup(next);
      notify("Default invoice design updated.", "success");
    } catch (e) {
      notify(errorMessage(e), "error");
    }
  }

  async function handleDelete(targetId: string) {
    const target = savedTemplates.find((s) => s.id === targetId);
    try {
      if (!targetId.startsWith("local-")) await api.deleteSavedTemplate(targetId);
      const next = savedTemplates.filter((s) => s.id !== targetId);
      onSavedTemplatesChange(next);
      writeLocalBackup(next);
      if (activeSavedId === targetId) onActiveSavedIdChange(null);
      notify(`Deleted "${target?.name ?? "design"}".`, "info");
    } catch (e) {
      notify(errorMessage(e), "error");
    }
  }

  function exportJson() {
    const payload = JSON.stringify(
      {
        version: 1,
        name: activeSaved?.name || "Custom Design",
        mode,
        design,
        customHtml,
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(activeSaved?.name || "invoice-design").replace(/[^\w.\-]/g, "_")}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify("Design exported as JSON backup.", "success");
  }

  function importJson(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed.design && Array.isArray(parsed.design.sections)) {
          onDesignChange(parsed.design as DesignConfig);
        }
        if (typeof parsed.customHtml === "string") onCustomHtmlChange(parsed.customHtml);
        if (parsed.mode === "html" || parsed.mode === "visual") onModeChange(parsed.mode);
        if (typeof parsed.name === "string") setSaveName(parsed.name);
        notify("Design imported! Click Save to keep it permanently.", "success");
      } catch {
        notify("Invalid JSON design file.", "error");
      }
    };
    reader.readAsText(file);
  }

  return (
    <div className="space-y-4">
      {/* Calm Top Active Row + On-Demand Save Template */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <span
              aria-hidden
              className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/10"
              style={{ background: design.accentColor }}
            />
            <span className="truncate font-semibold text-ink-900">{activeLabel}</span>
            {design.watermark.enabled && (
              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
                Watermark
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {activeSaved && !showSaveBar && (
              <button
                type="button"
                disabled={savingBusy}
                onClick={() => void handleOverwrite(activeSaved.id)}
                className={buttonClass("ghost", "sm")}
                title={`Overwrite "${activeSaved.name}" with current changes`}
              >
                Update
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSaveBar((v) => !v)}
              className={buttonClass(showSaveBar ? "primary" : "secondary", "sm")}
            >
              <Icon name="bookmark" size={13} />
              Save template
            </button>
          </div>
        </div>

        {showSaveBar && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-paper/70 p-2">
            <input
              autoFocus
              className={cx(inputClass, "h-8 min-w-[140px] flex-1 bg-white text-xs sm:h-8")}
              placeholder={activeSaved ? `Save copy of "${activeSaved.name}"…` : "Template name (e.g. Client Invoice)"}
              value={saveName}
              maxLength={64}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleSaveNew(savedTemplates.length === 0);
                } else if (e.key === "Escape") {
                  setShowSaveBar(false);
                }
              }}
              onChange={(e) => setSaveName(e.target.value)}
            />
            <button
              type="button"
              disabled={savingBusy}
              onClick={() => void handleSaveNew(savedTemplates.length === 0)}
              className={buttonClass("primary", "sm")}
            >
              {savingBusy ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              onClick={() => setShowSaveBar(false)}
              className={buttonClass("ghost", "sm")}
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Borderless Hairline Underlined Studio Tabs (4 clean tabs) */}
      <div
        role="tablist"
        aria-label="Design studio mode"
        className="scrollbar-none flex gap-5 overflow-x-auto overflow-y-hidden border-b border-line"
      >
        {(
          [
            { id: "templates", label: "Templates", icon: "layout" },
            { id: "customize", label: "Customize", icon: "sliders" },
            { id: "ai", label: "AI Design", icon: "penTool" },
            { id: "html", label: "HTML", icon: "code" },
          ] as const
        ).map((t) => {
          const active = studioTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStudioTab(t.id)}
              className={cx(
                "flex shrink-0 items-center gap-1.5 rounded-t-md border-b-2 pb-2.5 pt-1 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ember-500/40",
                active
                  ? "border-ember-500 text-ink-900"
                  : "border-transparent text-ink-400 hover:text-ink-700",
              )}
            >
              <Icon name={t.icon} size={14} className={active ? "text-ember-600" : ""} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ---------------- TAB 2: AI INVOICE DESIGNER ---------------- */}
      {studioTab === "ai" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-paper/50 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink-800">
              <Icon name="penTool" size={14} className="text-ember-600" />
              Describe your dream invoice
            </div>
            <Chip>Powered by your Gemini API</Chip>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ai-design-prompt" className={labelClass}>
              Design prompt (English or Banglish)
            </label>
            <textarea
              id="ai-design-prompt"
              rows={4}
              maxLength={2000}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  void handleGenerateAI();
                }
              }}
              placeholder="Example: Minimal corporate invoice with navy top bar, clean itemized table, and bold indigo total box..."
              className={cx(textareaClass, "min-h-[104px] text-sm")}
            />
            <p className="flex items-center justify-between gap-2 text-[11px] text-ink-400">
              <span>API key runs safely on your backend server — never exposed to browsers.</span>
              <span className="num shrink-0">{aiPrompt.length}/2000</span>
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">Quick ideas</p>
            <div className="flex flex-wrap gap-1.5">
              {AI_PROMPT_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => setAiPrompt(chip.prompt)}
                  className="rounded-full border border-line bg-white px-2.5 py-1 text-[11.5px] font-medium text-ink-700 transition hover:border-ember-300 hover:bg-ember-50 hover:text-ember-800"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ai-design-style" className={labelClass}>Style direction</label>
              <select
                id="ai-design-style"
                value={aiStyle}
                onChange={(e) => setAiStyle(e.target.value)}
                className={cx(selectClass, "h-9 text-xs")}
              >
                {AI_STYLE_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <span className={labelClass}>Accent color</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAiAccent("")}
                  className={cx(
                    "h-7 rounded-md border px-2 text-[11px] font-semibold transition",
                    aiAccent === ""
                      ? "border-ink-900 bg-ink-900 text-white"
                      : "border-line bg-white text-ink-600 hover:border-ink-300",
                  )}
                >
                  Auto
                </button>
                {ACCENT_SWATCHES.slice(0, 8).map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Accent ${hex}`}
                    onClick={() => setAiAccent(hex)}
                    className={cx(
                      "h-6 w-6 rounded-full border transition-transform hover:scale-110",
                      aiAccent === hex ? "border-ink-900 ring-2 ring-ember-400" : "border-black/15",
                    )}
                    style={{ background: hex }}
                  />
                ))}
              </div>
            </div>
          </div>

          {mode === "html" && customHtml.trim() && (
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-xs font-medium text-ink-700">
              <input
                type="checkbox"
                checked={aiRefine}
                onChange={(e) => setAiRefine(e.target.checked)}
                className="h-4 w-4 rounded accent-ember-600"
              />
              Refine current HTML design (keep existing layout &amp; tweak what I asked)
            </label>
          )}

          <button
            type="button"
            disabled={aiBusy || aiPrompt.trim().length < 3}
            onClick={() => void handleGenerateAI()}
            className={cx(buttonClass("accent", "lg"), "w-full")}
          >
            {aiBusy ? (
              <>
                <Spinner /> Generating design with Gemini…
              </>
            ) : (
              <>
                <Icon name="penTool" size={17} />
                {aiRefine && mode === "html" && customHtml.trim() ? "Refine Design with AI" : "Generate Design with AI"}
              </>
            )}
          </button>

          {aiError && <ErrorBox message={aiError} />}

          {aiResult && (
            <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                    style={{ background: aiResult.accent_color }}
                  />
                  <p className="truncate text-sm font-bold text-ink-900">{aiResult.name}</p>
                </div>
                <Chip>{aiResult.model}</Chip>
              </div>
              <p className="text-xs leading-relaxed text-ink-600">{aiResult.summary}</p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingBusy}
                  onClick={() => {
                    if (saveName.trim()) {
                      void handleSaveNew(savedTemplates.length === 0);
                    } else {
                      setSaveName(aiResult.name);
                      setShowSaveBar(true);
                    }
                  }}
                  className={buttonClass("primary", "sm")}
                >
                  <Icon name="bookmark" size={13} /> Save template
                </button>
                <button
                  type="button"
                  onClick={() => setStudioTab("html")}
                  className={buttonClass("secondary", "sm")}
                >
                  <Icon name="code" size={13} /> Edit HTML
                </button>
                {onViewPreview && (
                  <button
                    type="button"
                    onClick={onViewPreview}
                    className={cx(buttonClass("secondary", "sm"), "xl:hidden")}
                  >
                    View Preview <Icon name="arrowRight" size={13} />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ---------------- TAB 1: CLEAN UNIFIED TEMPLATES & SAVED GALLERY ---------------- */}
      {studioTab === "templates" && (
        <div className="space-y-4">
          <div className="scrollbar-none flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                { id: "all", label: "All" },
                { id: "saved", label: `Saved (${savedTemplates.length})` },
                { id: "minimal", label: "Minimal" },
                { id: "unique", label: "Unique" },
                { id: "tech", label: "Tech" },
                { id: "bold", label: "Bold" },
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={cx(
                  "shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                  category === c.id
                    ? "bg-ink-900 text-white"
                    : "border border-line bg-white text-ink-600 hover:border-ink-300",
                )}
              >
                {c.label}
              </button>
            ))}
          </div>

          {category === "saved" ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
                <span>Saved designs stay in your database. Set one as Default to auto-load.</span>
                <div className="flex gap-1.5">
                  <button type="button" onClick={exportJson} className={buttonClass("secondary", "sm")}>
                    Export
                  </button>
                  <label className={cx(buttonClass("secondary", "sm"), "cursor-pointer")}>
                    Import
                    <input
                      type="file"
                      accept="application/json"
                      className="sr-only"
                      onChange={(e) => importJson(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>

              {savedTemplates.length === 0 ? (
                <div className="rounded-lg border border-dashed border-line-strong bg-paper/40 px-4 py-10 text-center">
                  <Icon name="bookmark" size={22} className="mx-auto text-ink-300" />
                  <p className="mt-2 text-sm font-semibold text-ink-800">No saved templates yet</p>
                  <p className="mt-1 text-xs text-ink-500">
                    Customize a look, watermark, or AI design and save it here for reuse.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowSaveBar(true)}
                    className={cx(buttonClass("secondary", "sm"), "mt-3")}
                  >
                    Save current as template
                  </button>
                </div>
              ) : (
                <ul className="space-y-2">
                  {savedTemplates.map((tpl) => {
                    const isSelected = tpl.id === activeSavedId;
                    const cfg = tpl.design_config as Partial<DesignConfig>;
                    return (
                      <li
                        key={tpl.id}
                        className={cx(
                          "rounded-lg border bg-white p-3 transition-all",
                          isSelected ? "border-ember-500 ring-2 ring-ember-500/15" : "border-line",
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/10"
                              style={{ background: cfg.accentColor || "#4a38f5" }}
                            />
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                              <p className="truncate text-sm font-semibold text-ink-900">{tpl.name}</p>
                              {tpl.is_default && (
                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700 ring-1 ring-inset ring-emerald-200">
                                  Default
                                </span>
                              )}
                              <span className="rounded bg-ink-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-ink-500">
                                {tpl.mode === "html" ? "HTML" : "Visual"}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onSelectSaved(tpl)}
                              className={buttonClass(isSelected ? "primary" : "secondary", "sm")}
                            >
                              {isSelected ? "Active" : "Load"}
                            </button>
                            {!tpl.is_default && !tpl.id.startsWith("local-") && (
                              <button
                                type="button"
                                onClick={() => void handleSetDefault(tpl.id)}
                                className={buttonClass("ghost", "sm")}
                              >
                                Default
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDelete(tpl.id)}
                              aria-label={`Delete ${tpl.name}`}
                              className="grid h-8 w-8 place-items-center rounded-md text-ink-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Icon name="trash" size={14} />
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : (
            <div className="scrollbar-thin grid max-h-[520px] grid-cols-2 gap-3 overflow-y-auto pr-1.5 sm:grid-cols-3">
              {filteredPresets.map((preset) => {
                const active = mode === "visual" && !activeSavedId && design.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.tagline}
                    onClick={() => applyPreset(preset.id)}
                    className={cx(
                      "group relative flex flex-col gap-2 rounded-lg border p-2 text-left transition-all",
                      active
                        ? "border-ember-500 bg-ember-50/35 ring-2 ring-ember-500/20"
                        : "border-line bg-white hover:border-ink-300",
                    )}
                  >
                    {active && (
                      <span className="absolute right-3 top-3 z-10 grid h-4 w-4 place-items-center rounded-full bg-ember-500 text-white shadow-sm">
                        <Icon name="check" size={10} />
                      </span>
                    )}
                    <MiniThumbnail preset={preset} />
                    <p className="truncate px-0.5 text-xs font-semibold text-ink-900">{preset.name}</p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ---------------- TAB 2: CUSTOMIZE (STYLE, WATERMARK & ADVANCED MIX) ---------------- */}
      {studioTab === "customize" && (
        <div className="space-y-5">
          {/* Section 1: Brand & Style */}
          <div className="space-y-3.5">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-500">Brand &amp; Style</p>
            <div>
              <span className={labelClass}>Accent color</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {ACCENT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Set accent ${hex}`}
                    onClick={() => onDesignChange({ ...design, accentColor: hex })}
                    className={cx(
                      "h-6 w-6 rounded-full border transition-transform hover:scale-110",
                      design.accentColor.toLowerCase() === hex
                        ? "ring-2 ring-ember-500 ring-offset-2"
                        : "border-black/10",
                    )}
                    style={{ background: hex }}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom accent color"
                  value={design.accentColor}
                  onChange={(e) => onDesignChange({ ...design, accentColor: e.target.value })}
                  className="ml-1 h-7 w-9 cursor-pointer rounded border border-line bg-white p-0.5"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ds-font" className={labelClass}>Font</label>
                <select
                  id="ds-font"
                  className={cx(selectClass, "h-9 text-xs")}
                  value={design.fontFamily}
                  onChange={(e) => onDesignChange({ ...design, fontFamily: e.target.value as FontChoice })}
                >
                  <option value="sans">Modern Sans</option>
                  <option value="serif">Editorial Serif</option>
                  <option value="mono">Technical Mono</option>
                </select>
              </div>
              <div>
                <label htmlFor="ds-density" className={labelClass}>Spacing</label>
                <select
                  id="ds-density"
                  className={cx(selectClass, "h-9 text-xs")}
                  value={design.density}
                  onChange={(e) => onDesignChange({ ...design, density: e.target.value as DensityChoice })}
                >
                  <option value="compact">Compact</option>
                  <option value="comfortable">Comfortable</option>
                  <option value="spacious">Spacious</option>
                </select>
              </div>
            </div>

            <div>
              <span className={labelClass}>Company logo (optional)</span>
              <div className="flex flex-wrap items-center gap-2">
                <label className={cx(buttonClass("secondary", "sm"), "cursor-pointer")}>
                  <Icon name="upload" size={14} />
                  {design.logoDataUrl ? "Replace logo" : "Upload logo"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => handleLogoUpload(e.target.files?.[0])}
                  />
                </label>
                {design.logoDataUrl && (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={design.logoDataUrl}
                      alt="Uploaded logo"
                      className="h-7 w-auto rounded border border-line bg-white p-0.5"
                    />
                    <button
                      type="button"
                      className={buttonClass("ghost", "sm")}
                      onClick={() => onDesignChange({ ...design, logoDataUrl: null })}
                    >
                      Remove
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Section 2: Company Watermark */}
          <div className="space-y-3 border-t border-line pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-500">
                <Icon name="stamp" size={14} className="text-ink-400" />
                Company Watermark
              </p>
              <button
                type="button"
                role="switch"
                aria-checked={design.watermark.enabled}
                onClick={() =>
                  onDesignChange({
                    ...design,
                    watermark: { ...design.watermark, enabled: !design.watermark.enabled },
                  })
                }
                className={cx(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                  design.watermark.enabled
                    ? "bg-emerald-600 text-white"
                    : "border border-line-strong bg-white text-ink-600",
                )}
              >
                <Icon name={design.watermark.enabled ? "eye" : "eyeOff"} size={13} />
                {design.watermark.enabled ? "Shown" : "Hidden"}
              </button>
            </div>

            {design.watermark.enabled && (
              <div className="space-y-3 pt-1">
                <div>
                  <label htmlFor="wm-text" className={labelClass}>
                    Watermark text (blank = Supplier name)
                  </label>
                  <input
                    id="wm-text"
                    className={cx(inputClass, "h-9 text-xs")}
                    maxLength={80}
                    value={design.watermark.text}
                    placeholder={supplierName || "COMPANY NAME"}
                    onChange={(e) =>
                      onDesignChange({
                        ...design,
                        watermark: { ...design.watermark, text: e.target.value },
                      })
                    }
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {WATERMARK_CHIPS.map((chip) => {
                      const label = chip || "Company name";
                      const active = design.watermark.text === chip;
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() =>
                            onDesignChange({
                              ...design,
                              watermark: { ...design.watermark, text: chip },
                            })
                          }
                          className={cx(
                            "rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors",
                            active
                              ? "border-ember-500 bg-ember-50 text-ember-700"
                              : "border-line bg-white text-ink-600 hover:border-ink-300",
                          )}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="wm-style" className={labelClass}>Style</label>
                    <select
                      id="wm-style"
                      className={cx(selectClass, "h-9 text-xs")}
                      value={design.watermark.style}
                      onChange={(e) =>
                        onDesignChange({
                          ...design,
                          watermark: { ...design.watermark, style: e.target.value as WatermarkStyle },
                        })
                      }
                    >
                      <option value="diagonal">Diagonal repeat</option>
                      <option value="stamp">Framed stamp</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="wm-op" className={labelClass}>
                      Opacity ({Math.round(design.watermark.opacity * 100)}%)
                    </label>
                    <input
                      id="wm-op"
                      type="range"
                      min={0.04}
                      max={0.22}
                      step={0.01}
                      value={design.watermark.opacity}
                      onChange={(e) =>
                        onDesignChange({
                          ...design,
                          watermark: { ...design.watermark, opacity: Number(e.target.value) },
                        })
                      }
                      className="mt-2 w-full accent-ember-600"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Collapsible Advanced Section Mixer */}
          <details className="group border-t border-line pt-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-ink-500 hover:text-ink-900">
              <span>Mix &amp; reorder sections (advanced)</span>
              <Icon name="chevronDown" size={16} className="text-ink-400 transition-transform group-open:rotate-180" />
            </summary>
            <ul className="mt-3 space-y-2">
              {design.sections.map((sec, idx) => (
                <li
                  key={sec.id}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (overIdx !== idx) setOverIdx(idx);
                  }}
                  onDragLeave={() => setOverIdx(null)}
                  onDrop={() => {
                    if (dragIdx !== null) moveSection(dragIdx, idx);
                    setDragIdx(null);
                    setOverIdx(null);
                  }}
                  onDragEnd={() => {
                    setDragIdx(null);
                    setOverIdx(null);
                  }}
                  className={cx(
                    "flex flex-wrap items-center gap-2 rounded-lg border bg-white px-2.5 py-2 transition-all",
                    overIdx === idx && dragIdx !== idx
                      ? "border-ember-500 bg-ember-50/40"
                      : "border-line",
                    !sec.visible && "opacity-55",
                  )}
                >
                  <span className="cursor-grab text-ink-400 active:cursor-grabbing" title="Drag to reorder">
                    <Icon name="grip" size={16} />
                  </span>
                  <span className="min-w-[110px] flex-1 text-xs font-semibold text-ink-900">
                    {SECTION_LABELS[sec.id]}
                  </span>
                  <select
                    aria-label={`${SECTION_LABELS[sec.id]} design style`}
                    className={cx(selectClass, "h-8 w-40 py-0 text-xs")}
                    value={sec.style}
                    onChange={(e) => {
                      updateSection(sec.id, { style: e.target.value as TemplateId });
                      onModeChange("visual");
                    }}
                  >
                    {INVOICE_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSection(idx, idx - 1)}
                      aria-label={`Move ${SECTION_LABELS[sec.id]} up`}
                      className="grid h-7 w-7 place-items-center rounded text-ink-500 hover:bg-ink-50 disabled:opacity-30"
                    >
                      <Icon name="chevronUp" size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === design.sections.length - 1}
                      onClick={() => moveSection(idx, idx + 1)}
                      aria-label={`Move ${SECTION_LABELS[sec.id]} down`}
                      className="grid h-7 w-7 place-items-center rounded text-ink-500 hover:bg-ink-50 disabled:opacity-30"
                    >
                      <Icon name="chevronDown" size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSection(sec.id, { visible: !sec.visible })}
                      aria-label={sec.visible ? `Hide ${SECTION_LABELS[sec.id]}` : `Show ${SECTION_LABELS[sec.id]}`}
                      className="grid h-7 w-7 place-items-center rounded text-ink-500 hover:bg-ink-50 hover:text-ink-900"
                    >
                      <Icon name={sec.visible ? "eye" : "eyeOff"} size={14} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}

      {/* ---------------- TAB 3: CUSTOM HTML EDITOR ---------------- */}
      {studioTab === "html" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-line bg-ink-50/70 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => onModeChange("visual")}
                className={cx(
                  "rounded-md px-2.5 py-1 font-semibold",
                  mode === "visual" ? "bg-white text-ink-900 shadow-sm" : "text-ink-500",
                )}
              >
                Visual builder
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!customHtml.trim()) onCustomHtmlChange(exportDesignAsTemplateHtml(design));
                  onModeChange("html");
                }}
                className={cx(
                  "rounded-md px-2.5 py-1 font-semibold",
                  mode === "html" ? "bg-white text-ink-900 shadow-sm" : "text-ink-500",
                )}
              >
                Custom HTML
              </button>
            </div>
            <button type="button" onClick={loadCurrentIntoHtml} className={buttonClass("secondary", "sm")}>
              Load current design as HTML
            </button>
          </div>

          <p className="text-xs leading-relaxed text-ink-500">
            Paste your own HTML &amp; inline CSS template below. Click any placeholder chip to insert it at your cursor.
          </p>

          <div className="flex flex-wrap gap-1.5">
            {PLACEHOLDER_TAGS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  if (mode !== "html") onModeChange("html");
                  insertPlaceholder(p.tag);
                }}
                className="rounded-md border border-line bg-white px-2 py-0.5 font-mono text-[11px] text-ink-700 transition-colors hover:border-ember-400 hover:text-ember-700"
              >
                {p.label}
              </button>
            ))}
          </div>

          <textarea
            ref={htmlRef}
            rows={14}
            spellCheck={false}
            value={customHtml}
            onChange={(e) => {
              onCustomHtmlChange(e.target.value);
              if (mode !== "html") onModeChange("html");
            }}
            placeholder="Paste custom HTML/CSS invoice template here, or click 'Load current design as HTML' above."
            className={cx(textareaClass, "min-h-[280px] font-mono text-xs leading-relaxed")}
          />
          <div className="flex items-center justify-between gap-2 text-[11px] text-ink-400">
            <span>Scripts &amp; external URLs are sanitized automatically when generating the PDF.</span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-ink-600">
              <input
                type="checkbox"
                checked={design.watermark.enabled}
                onChange={(e) =>
                  onDesignChange({
                    ...design,
                    watermark: { ...design.watermark, enabled: e.target.checked },
                  })
                }
                className="h-3.5 w-3.5 rounded accent-ember-600"
              />
              Watermark
            </label>
          </div>
        </div>
      )}

    </div>
  );
}
