import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Architer — GTM Lead Staging & Governance DB",
  description:
    "Upstream B2B lead staging database with field-level provenance, overwrite protection, negative enrichment memory, and CRM promotion gates.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#0B0D12] text-slate-100 antialiased selection:bg-[#6366F1]/30 selection:text-indigo-100">
        {children}
      </body>
    </html>
  );
}
