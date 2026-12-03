"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Database,
  Headset,
  LayoutDashboard,
  Menu,
  ScrollText,
  ShieldCheck,
  Webhook,
  X,
} from "lucide-react";
import type { CrmTarget } from "@/types/architer";
import { CrmTargetBadge } from "./Badges";

interface NavItem {
  href: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Overview",
    description: "Governance & funnel",
    icon: LayoutDashboard,
  },
  {
    href: "/leads",
    label: "Staged Leads",
    description: "Provenance & gates",
    icon: Database,
  },
  {
    href: "/sdr-queue",
    label: "SDR Queue",
    description: "Dial-ready feed",
    icon: Headset,
  },
  {
    href: "/governance",
    label: "Governance Rules",
    description: "Policies & firewall",
    icon: ShieldCheck,
  },
  {
    href: "/ingest",
    label: "Ingest & API",
    description: "Webhooks & CSV",
    icon: Webhook,
  },
  {
    href: "/audit",
    label: "Audit Ledger",
    description: "Immutable diffs",
    icon: ScrollText,
  },
];

export interface AppShellProps {
  children: React.ReactNode;
  storageMode?: "supabase" | "demo";
  targetCrm?: CrmTarget;
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

export function AppShell({
  children,
  storageMode: storageModeProp,
  targetCrm: targetCrmProp,
  title,
  subtitle,
  actions,
}: AppShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fetchedMeta, setFetchedMeta] = useState<{
    storageMode: "supabase" | "demo";
    targetCrm: CrmTarget;
  } | null>(null);

  useEffect(() => {
    if (storageModeProp && targetCrmProp) return;
    let cancelled = false;
    fetch("/api/v1/overview", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          setFetchedMeta({
            storageMode: data.storageMode === "supabase" ? "supabase" : "demo",
            targetCrm: data.targetCrm ?? "hubspot",
          });
        }
      })
      .catch(() => {
        // Ignore network errors on shell metadata fallback
      });
    return () => {
      cancelled = true;
    };
  }, [storageModeProp, targetCrmProp]);

  const storageMode = storageModeProp ?? fetchedMeta?.storageMode ?? "demo";
  const targetCrm = targetCrmProp ?? fetchedMeta?.targetCrm ?? "hubspot";

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0E1118] border-r border-[#1F2633]">
      <div>
        <div className="flex items-center justify-between px-5 py-5 border-b border-[#1F2633]">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#6366F1]/15 border border-[#6366F1]/40 shadow-[0_0_20px_-6px_rgba(99,102,241,0.5)]">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-5 w-5 text-indigo-400"
                aria-hidden="true"
              >
                <path
                  d="M12 2.5L4 6.5V12.5C4 17.2 7.4 20.9 12 22C16.6 20.9 20 17.2 20 12.5V6.5L12 2.5Z"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                />
                <path
                  d="M8.5 12.2L10.9 14.6L15.7 9.6"
                  stroke="#10B981"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold tracking-wider text-slate-100">
                  ARCHITER
                </span>
                <span className="rounded bg-[#6366F1]/20 px-1.5 py-0.5 font-mono text-[10px] font-medium text-indigo-300">
                  v1
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                GTM Staging &amp; Governance
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-[#171C28] hover:text-slate-100 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="px-3 py-4 space-y-1" aria-label="Primary Navigation">
          <div className="px-2.5 pb-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            Command Studio
          </div>
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 transition-all ${
                  active
                    ? "bg-[#6366F1]/15 text-slate-100 border border-[#6366F1]/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                    : "text-slate-400 border border-transparent hover:bg-[#12161F] hover:text-slate-200"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-indigo-400" : "text-slate-500"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium leading-tight">
                    {item.label}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {item.description}
                  </div>
                </div>
                {active ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-[#1F2633] space-y-3 bg-[#0B0D12]/60">
        <div className="rounded-lg border border-[#1F2633] bg-[#12161F] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-400">
              Storage Engine
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium ${
                storageMode === "supabase"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-indigo-500/30 bg-indigo-500/10 text-indigo-300"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  storageMode === "supabase"
                    ? "bg-emerald-400"
                    : "bg-indigo-400"
                }`}
              />
              {storageMode === "supabase" ? "Supabase RLS" : "Demo Vault"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-400">
              Target CRM
            </span>
            <CrmTargetBadge target={targetCrm} />
          </div>
        </div>
        <div className="flex items-center justify-between px-1 text-[11px] text-slate-500">
          <span>Upstream Gated</span>
          <span className="font-mono text-emerald-400/90">● Protected</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B0D12] text-slate-100 flex">
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over sidebar */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">
            {sidebarContent}
          </div>
        </div>
      ) : null}

      {/* Main workspace column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile header bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#1F2633] bg-[#0B0D12]/90 backdrop-blur-md px-4 py-3 lg:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-[#1F2633] bg-[#12161F] p-2 text-slate-300 hover:text-white"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold tracking-wider text-slate-100">
              ARCHITER
            </span>
          </div>
          <div className="flex items-center gap-2">
            <CrmTargetBadge target={targetCrm} />
          </div>
        </header>

        {/* Optional Page Header */}
        {title || actions ? (
          <div className="border-b border-[#1F2633] bg-[#0B0D12]/80 px-4 py-5 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-[1440px] flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                {title ? (
                  <h1 className="text-xl font-semibold tracking-tight text-slate-100 sm:text-2xl">
                    {title}
                  </h1>
                ) : null}
                {subtitle ? (
                  <p className="mt-1 text-sm text-slate-400">{subtitle}</p>
                ) : null}
              </div>
              {actions ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  {actions}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
