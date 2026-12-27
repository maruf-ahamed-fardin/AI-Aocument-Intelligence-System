import { InvoiceBuilder } from "@/components/create/InvoiceBuilder";
import { PageHeader } from "@/components/ui";

export default function CreateInvoicePage() {
  return (
    <div className="space-y-6">
      <div className="print-hidden">
        <PageHeader
          eyebrow="Builder"
          title="Create invoice"
          description="Draft a clean A4 invoice with live preview and exact decimal totals. Download the vector PDF or save it straight into DocDesk for search and cross-verification."
        />
      </div>
      <InvoiceBuilder />
    </div>
  );
}
