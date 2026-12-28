import type { Metadata } from "next";
import { AnalyticsDashboard } from "@/components/analytics/AnalyticsDashboard";

export const metadata: Metadata = {
  title: "Analytics",
  description: "Spend trends, top suppliers, validation health, and 1-click CSV/Excel exports.",
};

export default function AnalyticsPage() {
  return <AnalyticsDashboard />;
}
