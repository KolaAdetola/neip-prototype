import type { Metadata, Viewport } from "next";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/instrument-sans";
import "./globals.css";
import Header from "@/components/Header";
import DemoBanner from "@/components/DemoBanner";
import Footer from "@/components/Footer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "NEIP — Nigeria Energy Intelligence Platform (prototype)", template: "%s · NEIP" },
  description:
    "Prototype dashboard comparing electricity access and energy indicators across Nigerian states. Demo data — not official statistics.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0f4f38", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-forest-800 focus:px-3 focus:py-2 focus:text-white"
        >
          Skip to content
        </a>
        <DemoBanner />
        <Header />
        <main id="main" className="mx-auto w-full max-w-7xl px-4 pt-6">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
