import { Suspense } from "react";
import { DocumentsDashboard } from "@/components/dashboard/DocumentsDashboard";
import type { DocumentList, StatsOut } from "@/lib/api";

const BACKEND_URL = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(
  /\/+$/,
  "",
);
const SERVER_API_KEY = process.env.API_KEY || process.env.NEXT_PUBLIC_API_KEY || "";

async function fetchJson<T>(path: string): Promise<T | undefined> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(`${BACKEND_URL}${path}`, {
      headers: SERVER_API_KEY ? { "X-API-Key": SERVER_API_KEY } : undefined,
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return undefined;
    return (await res.json()) as T;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeout);
  }
}

async function DashboardServer() {
  const [initialStats, initialDocs] = await Promise.all([
    fetchJson<StatsOut>("/api/stats"),
    fetchJson<DocumentList>("/api/documents?limit=25&offset=0"),
  ]);
  return <DocumentsDashboard initialStats={initialStats} initialDocs={initialDocs} />;
}

export default function DocumentsPage() {
  return (
    <Suspense fallback={<DocumentsDashboard />}>
      <DashboardServer />
    </Suspense>
  );
}
