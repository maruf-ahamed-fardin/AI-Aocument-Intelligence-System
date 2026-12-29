"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { api, API_URL, type HealthOut, type StatsOut } from "@/lib/api";
import { BRAND } from "@/lib/brand";
import { cx } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { Icon, LogoMark, type IconName } from "./Icon";
import { ThemeToggle } from "./ThemeToggle";
import { useAuth } from "./AuthProvider";

interface NavLink {
  href: string;
  label: string;
  short: string;
  icon: IconName;
}

const LINKS: NavLink[] = [
  { href: "/dashboard", label: "Dashboard", short: "Dashboard", icon: "barChart" },
  { href: "/", label: "Documents", short: "Documents", icon: "inbox" },
  { href: "/cross-verify", label: "Cross-verify", short: "Compare", icon: "compare" },
  { href: "/reports", label: "Tax Reports", short: "Reports", icon: "fileSpreadsheet" },
  { href: "/create", label: "Create invoice", short: "Create", icon: "filePlus" },
  { href: "/settings", label: "Settings & Security", short: "Settings", icon: "shield" },
];

function isActive(href: string, pathname: string | null): boolean {
  if (!pathname) return false;
  if (href === "/dashboard") return pathname.startsWith("/dashboard") || pathname.startsWith("/analytics");
  return href === "/" ? pathname === "/" || pathname.startsWith("/documents") : pathname.startsWith(href);
}

// ------------------------------------------------------------------ shared data

/** Counts shown next to the navigation; refreshed quietly in the background. */
function useNavStats() {
  const { data } = useApi<StatsOut>("stats", api.stats, 15000);
  return {
    review: data?.invoices_needing_review ?? 0,
    busy: (data?.by_status.queued ?? 0) + (data?.by_status.processing ?? 0),
  };
}

type Health = "ok" | "limited" | "down" | "checking";

function useHealth(): { state: Health; data?: HealthOut } {
  const { data, error } = useApi<HealthOut>("health", api.health, 30000);
  if (error) return { state: "down" };
  if (!data) return { state: "checking" };
  const limited = data.status !== "ok" || data.llm === "disabled" || !data.tesseract;
  return { state: limited ? "limited" : "ok", data };
}

const HEALTH_TEXT: Record<Health, string> = {
  ok: "All systems normal",
  limited: "Running with limits",
  down: "API unreachable",
  checking: "Checking status…",
};

const HEALTH_DOT: Record<Health, string> = {
  ok: "bg-emerald-500",
  limited: "bg-amber-500",
  down: "bg-red-500",
  checking: "bg-ink-300",
};

// ------------------------------------------------------------------ keyboard

/** Press "/" anywhere (outside a text field) to jump to search. */
function SlashToSearch() {
  const router = useRouter();
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      e.preventDefault();
      router.push("/search");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
  return null;
}

// ------------------------------------------------------------------ desktop sidebar

function NavList({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  const { review, busy } = useNavStats();
  return (
    <ul className="space-y-0.5">
      {LINKS.map((l) => {
        const active = isActive(l.href, pathname);
        return (
          <li key={l.href}>
            <Link
              href={l.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cx(
                "group flex h-11 items-center lg:h-9 gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors",
                active
                  ? "bg-white text-ink-900 shadow-[0_1px_2px_rgb(28_28_28/0.06)] ring-1 ring-black/[0.06]"
                  : "text-ink-600 hover:bg-side-hover hover:text-ink-900",
              )}
            >
              <Icon name={l.icon} size={17} className={active ? "text-ink-900" : "text-ink-400 group-hover:text-ink-700"} />
              <span className="flex-1">{l.label}</span>
              {l.href === "/" && busy > 0 && (
                <span className="flex items-center" title={`${busy} processing`}>
                  <span aria-hidden className="live-dot h-1.5 w-1.5 rounded-full bg-ember-500" />
                  <span className="sr-only">{busy} processing</span>
                </span>
              )}
              {l.href === "/" && review > 0 && (
                <span
                  className="num rounded-md bg-amber-100 px-1.5 py-px text-xs font-semibold text-amber-800"
                  title={`${review} invoice${review === 1 ? "" : "s"} waiting for review`}
                >
                  {review}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function RoutedNavList({ onNavigate }: { onNavigate?: () => void }) {
  return <NavList pathname={usePathname()} onNavigate={onNavigate} />;
}

function StatusLine({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-ink-400">{label}</dt>
      <dd className="flex min-w-0 items-center gap-1.5 font-medium text-ink-700">
        <span className="truncate" title={value}>{value}</span>
        <span aria-hidden className={cx("h-1.5 w-1.5 shrink-0 rounded-full", ok ? "bg-emerald-500" : "bg-amber-500")} />
      </dd>
    </div>
  );
}

function StatusPanel() {
  const { state, data } = useHealth();
  return (
    <details className="group">
      <summary className="flex h-9 cursor-pointer list-none items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-ink-600 transition-colors hover:bg-side-hover hover:text-ink-900">
        <span className="grid h-[17px] w-[17px] place-items-center">
          <span aria-hidden className={cx("h-2 w-2 rounded-full ring-[3px] ring-white", HEALTH_DOT[state], state === "checking" && "live-dot")} />
        </span>
        <span className="flex-1 font-medium">{HEALTH_TEXT[state]}</span>
        <Icon name="chevronDown" size={15} className="text-ink-400 transition-transform group-open:rotate-180" />
      </summary>
      <dl className="mx-1 mb-1 mt-1 space-y-2 rounded-lg bg-white px-3 py-3 text-xs ring-1 ring-black/[0.06]">
        {state === "down" ? (
          <p className="leading-relaxed text-ink-500">The backend at <span className="font-mono text-ink-700">{API_URL}</span> is not answering.</p>
        ) : !data ? (
          <p className="text-ink-400">Checking…</p>
        ) : (
          <>
            <StatusLine label="API" value={data.status === "ok" ? "Online" : data.status} ok={data.status === "ok"} />
            <StatusLine label="AI model" value={data.llm === "disabled" ? "Off · patterns only" : data.llm} ok={data.llm !== "disabled"} />
            <StatusLine label="OCR" value={data.tesseract ? "Tesseract" : "AI vision only"} ok={data.tesseract} />
            <StatusLine label="Queue" value={data.queue} ok />
          </>
        )}
      </dl>
    </details>
  );
}

function SearchShortcutLink({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = isActive("/search", pathname);
  return (
    <Link
      href="/search"
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex h-9 items-center gap-2 rounded-lg bg-white px-2.5 text-[13px] transition",
        active
          ? "font-medium text-ink-900 shadow-[0_1px_2px_rgb(28_28_28/0.06)] ring-1 ring-ember-400"
          : "text-ink-400 ring-1 ring-black/[0.06] hover:text-ink-600 hover:ring-black/[0.12]",
      )}
    >
      <Icon name="search" size={15} className={active ? "text-ember-600" : undefined} />
      <span className="flex-1">Search invoices</span>
    </Link>
  );
}

function SidebarAccount({ onNavigate }: { onNavigate?: () => void }) {
  const { user, hasUsers, logout } = useAuth();
  if (user) {
    return (
      <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-side-line bg-white px-2.5 py-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-ink-900">{user.full_name}</p>
          <p className="truncate text-[11px] capitalize text-ink-500">{user.role}</p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold text-ink-600 transition hover:bg-ink-100 hover:text-ink-900"
        >
          Sign out
        </button>
      </div>
    );
  }
  if (!hasUsers) {
    return (
      <Link
        href="/login"
        onClick={onNavigate}
        className="mb-2 flex h-9 items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
      >
        <Icon name="shield" size={14} className="shrink-0 text-amber-700" />
        <span className="truncate">Lock workspace (Login)</span>
      </Link>
    );
  }
  return null;
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex items-center gap-2.5 px-4 pb-4 pt-5">
        <LogoMark size={30} />
        <div className="min-w-0 leading-tight">
          <p className="truncate font-display text-[15px] font-bold tracking-tight text-ink-900">{BRAND.name}</p>
          <p className="truncate text-xs text-ink-400">{BRAND.tagline}</p>
        </div>
      </div>

      {/* Primary actions */}
      <div className="space-y-2 px-3">
        <Suspense
          fallback={
            <Link
              href="/search"
              onClick={onNavigate}
              className="flex h-9 items-center gap-2 rounded-lg bg-white px-2.5 text-[13px] text-ink-400 ring-1 ring-black/[0.06]"
            >
              <Icon name="search" size={15} />
              <span className="flex-1">Search invoices</span>
            </Link>
          }
        >
          <SearchShortcutLink onNavigate={onNavigate} />
        </Suspense>
      </div>

      {/* Navigation */}
      <nav aria-label="Main" className="mt-6 px-3">
        <p className="mb-1.5 px-2.5 text-xs font-semibold text-ink-400">Workspace</p>
        <Suspense fallback={<NavList pathname={null} />}>
          <RoutedNavList onNavigate={onNavigate} />
        </Suspense>
      </nav>

      {/* Footer */}
      <div className="mt-auto space-y-0.5 border-t border-side-line px-3 py-3">
        <SidebarAccount onNavigate={onNavigate} />
        <ThemeToggle />
        <StatusPanel />
        <a
          href={`${API_URL}/docs`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium text-ink-600 transition-colors hover:bg-side-hover hover:text-ink-900"
        >
          <Icon name="book" size={17} className="text-ink-400" />
          <span className="flex-1">API reference</span>
          <Icon name="external" size={13} className="text-ink-300" />
        </a>
      </div>
    </div>
  );
}

function DesktopSidebar() {
  return (
    <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 border-r border-side-line bg-side lg:block">
      <SidebarBody />
    </aside>
  );
}

// ------------------------------------------------------------------ mobile

function MobileNav() {
  const [open, setOpen] = useState(false);
  const { state } = useHealth();
  const { review } = useNavStats();
  const close = () => setOpen(false);

  // While the drawer is open: Escape closes it and the page behind does not scroll.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-side-line bg-side/90 backdrop-blur-md lg:hidden">
        <div className="flex h-14 items-center gap-2 px-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="mobile-sidebar"
            className="relative grid h-10 w-10 shrink-0 place-items-center rounded-lg text-ink-700 transition-colors hover:bg-side-hover active:bg-side-hover"
          >
            <Icon name="menu" size={21} />
            {review > 0 && (
              <span aria-hidden className="absolute right-2 top-2 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-side" />
            )}
          </button>
          <Link href="/" className="flex min-w-0 flex-1 items-center justify-center gap-2">
            <LogoMark size={26} />
            <span className="truncate font-display text-[15px] font-bold tracking-tight text-ink-900">{BRAND.name}</span>
            <span title={HEALTH_TEXT[state]} className="inline-flex shrink-0 items-center">
              <span aria-hidden className={cx("h-1.5 w-1.5 rounded-full", HEALTH_DOT[state])} />
              <span className="sr-only">{HEALTH_TEXT[state]}</span>
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              href="/search"
              aria-label="Search invoices"
              className="grid h-9 w-9 place-items-center rounded-lg text-ink-600 transition-colors hover:bg-side-hover active:bg-side-hover"
            >
              <Icon name="search" size={18} />
            </Link>
            <Link
              href="/#upload"
              aria-label="New upload"
              className="grid h-9 w-9 place-items-center rounded-lg bg-ink-900 text-white shadow-sm active:bg-ink-800"
            >
              <Icon name="plus" size={18} />
            </Link>
          </div>
        </div>
      </header>

      {/* Drawer: always mounted so it can slide; inert while closed so it is skipped by keyboard and screen readers. */}
      <div className="lg:hidden" inert={!open}>
        <div
          aria-hidden
          onClick={close}
          className={cx(
            "fixed inset-0 z-40 bg-ink-950/40 backdrop-blur-[2px] transition-opacity duration-300",
            open ? "opacity-100" : "pointer-events-none opacity-0",
          )}
        />
        <aside
          id="mobile-sidebar"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className={cx(
            "fixed inset-y-0 left-0 z-50 w-[284px] max-w-[86vw] border-r border-side-line bg-side pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] shadow-2xl transition-transform duration-300 ease-out",
            open ? "translate-x-0" : "-translate-x-full",
          )}
        >
          <button
            type="button"
            onClick={close}
            aria-label="Close menu"
            className="absolute right-2.5 top-[calc(1rem+env(safe-area-inset-top))] grid h-9 w-9 place-items-center rounded-lg text-ink-500 hover:bg-side-hover"
          >
            <Icon name="x" size={19} />
          </button>
          <SidebarBody onNavigate={close} />
        </aside>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ shell

export function Sidebar() {
  const pathname = usePathname();
  if (pathname === "/login" || pathname?.startsWith("/share/")) return null;
  return (
    <>
      <SlashToSearch />
      <DesktopSidebar />
      <MobileNav />
    </>
  );
}
