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
        className="block h-[65vh] min-h-[460px] w-full border-0 bg-[#ffffff] sm:h-[min(84vh,900px)] sm:min-h-[680px]"
      />
    </div>
  );
}
