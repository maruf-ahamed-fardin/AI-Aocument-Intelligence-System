import { InvoiceBuilder } from "@/components/create/InvoiceBuilder";
import { PageHeader } from "@/components/ui";

export default function CreateInvoicePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Design Studio"
        title="Create invoice"
        description="Choose from 12 professional designs, drag & mix sections from any template, toggle company watermarks, or paste your own HTML/CSS. Export as a crisp vector A4 PDF or save straight to DocDesk."
      />
      <InvoiceBuilder />
    </div>
  );
}
