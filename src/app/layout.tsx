import type { Metadata, Viewport } from "next";
import { Host_Grotesk, Inter } from "next/font/google";
import { Sidebar } from "@/components/Nav";
import { AuthProvider } from "@/components/AuthProvider";
import { CopilotProvider } from "@/components/CopilotDrawer";
import { ToastProvider } from "@/components/Toast";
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

const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("adis-theme");var d=t==="dark"||(!t&&window.matchMedia("(prefers-color-scheme: dark)").matches);if(d)document.documentElement.classList.add("dark");}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${grotesk.variable} h-full`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full bg-paper text-ink-900 antialiased" suppressHydrationWarning>
        <ToastProvider>
          <AuthProvider>
            <CopilotProvider>
              <a href="#main" className="skip-link">Skip to content</a>
              <div className="lg:flex lg:min-h-screen">
                <Sidebar />
                <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
                  <div className="mx-auto w-full max-w-[1440px] px-3.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pt-6 lg:px-10 lg:py-9">{children}</div>
                </main>
              </div>
            </CopilotProvider>
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
