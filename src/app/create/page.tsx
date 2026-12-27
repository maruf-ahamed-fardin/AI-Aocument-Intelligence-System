import { InvoiceBuilder } from "@/components/create/InvoiceBuilder";
import { PageHeader } from "@/components/ui";

export default function CreateInvoicePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Design Studio"
        title="Create invoice"
        description="Choose from 20 distinct designs (10 classic styles + 10 unique structural shapes), drag & mix sections, toggle company watermarks, paste custom HTML/CSS, and save your own designs permanently."
      />
      <InvoiceBuilder />
    </div>
  );
}
