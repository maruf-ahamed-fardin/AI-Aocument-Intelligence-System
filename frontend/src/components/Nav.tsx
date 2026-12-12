"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { api, type HealthOut } from "@/lib/api";
import { cx } from "@/lib/format";
import { useApi } from "@/lib/useApi";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/search", label: "Search" },
  { href: "/cross-verify", label: "Cross-verify" },
] as const;

function linkClass(active: boolean) {
  return cx(
    "rounded-md px-3 py-1.5 text-sm font-medium",
    active ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
  );
}

function NavLinks() {
  const pathname = usePathname();
  return (
    <>
      {LINKS.map((l) => {
        const active = l.href === "/" ? pathname === "/" || pathname.startsWith("/documents") : pathname.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className={linkClass(active)} aria-current={active ? "page" : undefined}>
            {l.label}
          </Link>
        );
      })}
    </>
  );
}

function StaticLinks() {
  return (
    <>
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} className={linkClass(false)}>
          {l.label}
        </Link>
      ))}
    </>
  );
}

function Dot({ ok, warn }: { ok: boolean; warn?: boolean }) {
  return (
    <span
      aria-hidden
      className={cx("inline-block h-2 w-2 rounded-full", ok ? "bg-emerald-500" : warn ? "bg-amber-500" : "bg-red-500")}
    />
  );
}

function HealthIndicator() {
  const { data, error } = useApi<HealthOut>("health", api.health, 30000);
  if (error) {
    return (
      <span className="flex items-center gap-1.5 text-xs text-red-700" title={error}>
        <Dot ok={false} /> API offline
      </span>
    );
  }
  if (!data) return <span className="text-xs text-slate-400">Checking API…</span>;
  const llmOn = data.llm !== "disabled";
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600" aria-label="Backend health">
      <span className="flex items-center gap-1.5" title={`Database: ${data.database}`}>
        <Dot ok={data.status === "ok"} /> API
      </span>
      <span className="flex items-center gap-1.5" title={llmOn ? `LLM model: ${data.llm}` : "LLM disabled — heuristic extraction only"}>
        <Dot ok={llmOn} warn /> LLM{llmOn ? `: ${data.llm}` : " off"}
      </span>
      <span className="flex items-center gap-1.5" title={data.tesseract ? "Tesseract OCR available" : "Tesseract not installed"}>
        <Dot ok={data.tesseract} warn /> OCR
      </span>
      <span className="flex items-center gap-1.5" title="Job queue mode">
        <Dot ok /> Queue: {data.queue}
      </span>
    </div>
  );
}

export function Nav() {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/" className="text-base font-semibold tracking-tight text-slate-900">
            Document Intelligence
          </Link>
          <nav aria-label="Main" className="flex gap-1">
            <Suspense fallback={<StaticLinks />}>
              <NavLinks />
            </Suspense>
          </nav>
        </div>
        <HealthIndicator />
      </div>
    </header>
  );
}
