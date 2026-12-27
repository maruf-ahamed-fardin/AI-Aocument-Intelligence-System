"use client";

import { useRef, useState } from "react";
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
import { buttonClass, inputClass, labelClass, selectClass, textareaClass } from "@/components/ui";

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
];

const WATERMARK_CHIPS = ["", "PAID", "DRAFT", "CONFIDENTIAL", "ORIGINAL", "COPY"];
const SAVED_KEY = "docdesk-saved-invoice-designs";

interface SavedDesign {
  id: string;
  name: string;
  mode: "visual" | "html";
  design: DesignConfig;
  customHtml: string;
}

function loadSavedDesigns(): SavedDesign[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function MiniThumbnail({ preset }: { preset: InvoicePresetMeta }) {
  const isDark = preset.headerBg !== "#ffffff" && preset.headerBg !== "#fbfaf7" && preset.headerBg !== "#f6f8fa" && preset.headerBg !== "#f1f8f5" && preset.headerBg !== "#f5f3ff";
  return (
    <div
      className="relative h-20 w-full overflow-hidden rounded border border-line"
      style={{ background: preset.pageBg }}
    >
      {/* Header strip */}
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
        <span
          className="h-2 w-6 rounded-sm"
          style={{ background: preset.accent }}
        />
      </div>
      {/* Mini body lines */}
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
        <span className="pointer-events-none absolute inset-0 grid place-items-center -rotate-12 text-[9px] font-black tracking-[0.18em] text-black/15">
          WATERMARK
        </span>
      )}
    </div>
  );
}

export function DesignStudioPanel({
  design,
  onDesignChange,
  mode,
  onModeChange,
  customHtml,
  onCustomHtmlChange,
  supplierName,
}: {
  design: DesignConfig;
  onDesignChange: (next: DesignConfig) => void;
  mode: "visual" | "html";
  onModeChange: (next: "visual" | "html") => void;
  customHtml: string;
  onCustomHtmlChange: (html: string) => void;
  supplierName: string;
}) {
  const { notify } = useToast();
  const [studioTab, setStudioTab] = useState<"templates" | "mix" | "html">("templates");
  const [category, setCategory] = useState<"all" | TemplateCategory>("all");
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [savedList, setSavedList] = useState<SavedDesign[]>(loadSavedDesigns);
  const [saveName, setSaveName] = useState("");
  const htmlRef = useRef<HTMLTextAreaElement>(null);

  const filteredPresets =
    category === "all" ? INVOICE_PRESETS : INVOICE_PRESETS.filter((p) => p.category === category);

  function applyPreset(id: TemplateId) {
    onDesignChange(createPresetDesign(id, design.logoDataUrl));
    onModeChange("visual");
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

  function saveCurrentDesign() {
    const name = saveName.trim();
    if (!name) {
      notify("Enter a name to save this design.", "error");
      return;
    }
    const entry: SavedDesign = {
      id: `d-${Date.now()}`,
      name,
      mode,
      design,
      customHtml,
    };
    const next = [entry, ...savedList.slice(0, 11)];
    setSavedList(next);
    setSaveName("");
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(next));
    } catch {
      // ignore quota issues
    }
    notify(`Saved "${name}" to your designs.`, "success");
  }

  function loadSaved(s: SavedDesign) {
    onDesignChange(s.design);
    if (s.customHtml) onCustomHtmlChange(s.customHtml);
    onModeChange(s.mode);
    notify(`Loaded "${s.name}".`, "info");
  }

  function deleteSaved(id: string) {
    const next = savedList.filter((s) => s.id !== id);
    setSavedList(next);
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-4">
      {/* Studio Tab Switcher */}
      <div className="flex flex-wrap gap-1 rounded-lg border border-line bg-ink-50/70 p-1">
        {(
          [
            { id: "templates", label: `Templates (${INVOICE_PRESETS.length})`, icon: "layout" },
            { id: "mix", label: "Mix & Watermark", icon: "sparkles" },
            { id: "html", label: "HTML Code", icon: "code" },
          ] as const
        ).map((t) => {
          const active = studioTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setStudioTab(t.id)}
              className={cx(
                "flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-2 text-xs font-semibold transition-all",
                active
                  ? "bg-white text-ink-900 shadow-sm ring-1 ring-ink-100"
                  : "text-ink-500 hover:text-ink-900",
              )}
            >
              <Icon name={t.icon} size={14} className={active ? "text-ember-600" : ""} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ---------------- TAB 1: TEMPLATES GALLERY ---------------- */}
      {studioTab === "templates" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(["all", "minimal", "tech", "bold"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={cx(
                    "rounded-full px-3 py-1 text-xs font-semibold capitalize transition-colors",
                    category === c
                      ? "bg-ink-900 text-white"
                      : "border border-line bg-white text-ink-600 hover:border-ink-300",
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-700">
              <input
                type="checkbox"
                checked={design.watermark.enabled}
                onChange={(e) =>
                  onDesignChange({
                    ...design,
                    watermark: { ...design.watermark, enabled: e.target.checked },
                  })
                }
                className="h-4 w-4 cursor-pointer rounded accent-ember-600"
              />
              Watermark
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {filteredPresets.map((preset) => {
              const active = mode === "visual" && design.presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={cx(
                    "group flex flex-col gap-1.5 rounded-lg border p-2 text-left transition-all",
                    active
                      ? "border-ember-500 bg-ember-50/40 ring-2 ring-ember-500/20"
                      : "border-line bg-white hover:border-ink-300",
                  )}
                >
                  <MiniThumbnail preset={preset} />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink-900">{preset.name}</p>
                    <p className="truncate text-[11px] text-ink-400">{preset.tagline}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Save / Load Custom Designs */}
          <div className="space-y-2.5 rounded-lg border border-line bg-paper/50 p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-700">
              <Icon name="bookmark" size={14} className="text-ember-600" />
              Save current design
            </p>
            <div className="flex gap-2">
              <input
                className={cx(inputClass, "h-9 flex-1 text-xs")}
                placeholder="e.g. My Agency Bold"
                value={saveName}
                maxLength={48}
                onChange={(e) => setSaveName(e.target.value)}
              />
              <button type="button" onClick={saveCurrentDesign} className={buttonClass("secondary", "sm")}>
                Save
              </button>
            </div>
            {savedList.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {savedList.map((s) => (
                  <span
                    key={s.id}
                    className="inline-flex items-center gap-1 rounded-md border border-line bg-white px-2 py-1 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => loadSaved(s)}
                      className="font-medium text-ink-800 hover:text-ember-600"
                    >
                      {s.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSaved(s.id)}
                      aria-label={`Delete ${s.name}`}
                      className="text-ink-400 hover:text-red-600"
                    >
                      <Icon name="x" size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- TAB 2: MIX, DRAG & WATERMARK ---------------- */}
      {studioTab === "mix" && (
        <div className="space-y-5">
          {/* Watermark controls */}
          <div className="space-y-3 rounded-lg border border-line bg-paper/40 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-700">
                <Icon name="stamp" size={14} className="text-ember-600" />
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
                    Watermark text (leave blank to use Supplier name)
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
                          watermark: {
                            ...design.watermark,
                            style: e.target.value as WatermarkStyle,
                          },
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
                          watermark: {
                            ...design.watermark,
                            opacity: Number(e.target.value),
                          },
                        })
                      }
                      className="mt-2 w-full accent-ember-600"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Theme customization */}
          <div className="space-y-3 rounded-lg border border-line bg-paper/40 p-3.5">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-700">Theme & Branding</p>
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

          {/* Drag-and-Drop Section Mixer */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-700">
                Drag & Drop Sections
              </p>
              <span className="text-[11px] text-ink-400">Mix any template per block</span>
            </div>
            <ul className="space-y-2">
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
                  <span
                    className="cursor-grab text-ink-400 active:cursor-grabbing"
                    title="Drag to reorder"
                  >
                    <Icon name="grip" size={16} />
                  </span>
                  <span className="min-w-[110px] flex-1 text-xs font-semibold text-ink-900">
                    {SECTION_LABELS[sec.id]}
                  </span>
                  <select
                    aria-label={`${SECTION_LABELS[sec.id]} design style`}
                    className={cx(selectClass, "h-8 w-36 py-0 text-xs")}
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
          </div>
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
            Paste your own HTML &amp; inline CSS template below. Click any tag chip to insert it at your cursor — live preview and PDF export update instantly.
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
