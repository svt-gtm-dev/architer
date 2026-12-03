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
  title: "Architer — Gobernanza de Leads AI-Native",
  description:
    "Base de staging y gobernanza de leads B2B previa al CRM con trazabilidad por campo, bloqueos humanos, señales IA y contratos multi-CRM.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`dark ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#090B10] text-slate-100 antialiased selection:bg-[#6366F1]/30 selection:text-indigo-100">
        {children}
      </body>
    </html>
  );
}
