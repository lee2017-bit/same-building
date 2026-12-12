import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Fraunces, JetBrains_Mono, Public_Sans } from "next/font/google";
import SiteHeader from "@/components/SiteHeader";
import "./globals.css";

const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], display: "swap" });
const publicSans = Public_Sans({ variable: "--font-public-sans", subsets: ["latin"], display: "swap" });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Same Building — compare your rent increase", template: "%s · Same Building" },
  description: "Compare your rent increase with your building — without anyone seeing yours. For Toronto tenants who got an N1 notice.",
};

export const viewport: Viewport = {
  themeColor: "#1e1a2c",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-CA">
      <body className={`${fraunces.variable} ${publicSans.variable} ${jetbrains.variable} flex min-h-screen flex-col bg-paper text-ink`}>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <footer className="border-t border-paper-2 bg-paper-2/50">
          <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-6 text-sm text-ink-soft sm:flex-row sm:items-center sm:justify-between">
            <p>Same Building is not legal advice. For help with a rent increase, contact a local tenant clinic.</p>
            <p className="flex gap-4">
              <Link href="/privacy" className="underline hover:text-ink">
                Privacy
              </Link>
              <Link href="/demo" className="underline hover:text-ink">
                Demo
              </Link>
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
