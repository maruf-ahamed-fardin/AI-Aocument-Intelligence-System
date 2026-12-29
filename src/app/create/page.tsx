import { InvoiceBuilder } from "@/components/create/InvoiceBuilder";
import { PageHeader } from "@/components/ui";

export default function CreateInvoicePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Design Studio"
        title="Create invoice"
        description="Fill in your invoice details, pick a template or generate one with AI, and download or save your A4 PDF in seconds."
      />
      <InvoiceBuilder />
    </div>
  );
}
