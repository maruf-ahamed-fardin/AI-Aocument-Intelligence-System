import type { Metadata } from "next";
import { ExecutiveDashboard } from "@/components/dashboard/ExecutiveDashboard";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Executive overview of spend, AI extraction accuracy, 2-way/3-way verifications, activity, and invoice studio stats.",
};

export default function DashboardPage() {
  return <ExecutiveDashboard />;
}
