import type { Metadata } from "next";
import { TaxReportView } from "@/components/reports/TaxReportView";

export const metadata: Metadata = {
  title: "Tax & VAT Reports · DocDesk",
};

export default function ReportsPage() {
  return <TaxReportView />;
}
