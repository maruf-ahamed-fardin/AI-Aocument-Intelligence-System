import { Suspense } from "react";
import { cookies } from "next/headers";
import { DocumentsDashboard } from "@/components/dashboard/DocumentsDashboard";
import type { DocumentList, StatsOut } from "@/lib/api";

const BACKEND_URL = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(
  /\/+$/,
  "",
);
const SERVER_API_KEY = process.env.API_KEY || process.env.NEXT_PUBLIC_API_KEY || "";

async function fetchJson<T>(path: string, sessionCookie?: string): Promise<T | undefined> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);
  const reqHeaders: Record<string, string> = {};
  if (SERVER_API_KEY) reqHeaders["X-API-Key"] = SERVER_API_KEY;
  if (sessionCookie) reqHeaders.Cookie = `docdesk_session=${sessionCookie}`;
  try {
    const res = await fetch(`${BACKEND_URL}${path}`, {
      headers: Object.keys(reqHeaders).length ? reqHeaders : undefined,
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
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("docdesk_session")?.value;
  const [initialStats, initialDocs] = await Promise.all([
    fetchJson<StatsOut>("/api/stats", sessionCookie),
    fetchJson<DocumentList>("/api/documents?limit=25&offset=0", sessionCookie),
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
