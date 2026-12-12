import type { Metadata, Viewport } from "next";
import { Host_Grotesk, Inter } from "next/font/google";
import { Sidebar } from "@/components/Nav";
import { BRAND } from "@/lib/brand";
import "./globals.css";

// Self-hosted at build time by next/font: no request to Google from the browser.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const grotesk = Host_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", display: "swap" });

export const metadata: Metadata = {
  title: { default: `${BRAND.name} · ${BRAND.tagline}`, template: `%s · ${BRAND.name}` },
  description: "Upload invoices in any format, let AI read them, check every number, and review what needs a person.",
  robots: { index: false, follow: false },
  referrer: "strict-origin-when-cross-origin",
};

export const viewport: Viewport = {
  themeColor: "#f1f1f1",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${grotesk.variable} h-full`}>
      <body className="min-h-full bg-paper text-ink-900 antialiased">
        <a href="#main" className="skip-link">Skip to content</a>
        <div className="lg:flex lg:min-h-screen">
          <Sidebar />
          <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
            <div className="mx-auto w-full max-w-[1440px] px-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 lg:px-10 lg:py-9">{children}</div>
          </main>
        </div>
      </body>
    </html>
  );
}
