"use client";

export function InvoicePreview({ html }: { html: string }) {
  return (
    <div
      className="invoice-sheet overflow-hidden rounded-lg border border-[#e5e5e5] bg-[#ffffff] shadow-[var(--shadow-raised)]"
      style={{ colorScheme: "light" }}
    >
      <iframe
        sandbox=""
        srcDoc={html}
        title="Live A4 invoice preview"
        className="block h-[760px] w-full border-0 bg-[#ffffff]"
      />
    </div>
  );
}
