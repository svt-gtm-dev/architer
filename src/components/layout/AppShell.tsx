"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Menu,
  Plug,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import type { CrmTarget } from "@/types/architer";
import { CrmTargetBadge } from "./Badges";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Resumen",
    icon: LayoutDashboard,
  },
  {
    href: "/leads",
    label: "Leads",
    icon: Users,
  },
  {
    href: "/conectores",
    label: "Conectores y CLI",
    icon: Plug,
  },
  {
    href: "/gobernanza",
    label: "Gobernanza y CRM",
    icon: ShieldCheck,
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
        // Ignorar errores de red en metadatos del shell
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
    <div className="flex h-full flex-col justify-between bg-[#090B10] border-r border-[#1C212E]">
      <div>
        <div className="flex items-center justify-between px-5 py-5">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#11141C] border border-[#1C212E]">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-4 w-4 text-[#6366F1]"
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
              <span className="text-sm font-semibold tracking-tight text-slate-100">
                Architer
              </span>
              <p className="text-[11px] text-slate-500">Gobernanza GTM</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-[#11141C] hover:text-slate-100 lg:hidden"
            aria-label="Cerrar navegación"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="px-3 py-2 space-y-1" aria-label="Navegación principal">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#11141C] text-slate-100 border border-[#1C212E]"
                    : "text-slate-400 border border-transparent hover:bg-[#11141C]/60 hover:text-slate-200"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-[#6366F1]" : "text-slate-500"
                  }`}
                />
                <span className="truncate flex-1">{item.label}</span>
                {active ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#6366F1]" />
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="px-4 py-4 border-t border-[#1C212E] space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500">Motor</span>
          <span
            className={`inline-flex items-center gap-1.5 font-mono text-[11px] ${
              storageMode === "supabase"
                ? "text-emerald-300"
                : "text-slate-300"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                storageMode === "supabase" ? "bg-emerald-400" : "bg-[#6366F1]"
              }`}
            />
            {storageMode === "supabase" ? "Supabase" : "Demo"}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500">CRM activo</span>
          <CrmTargetBadge target={targetCrm} />
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#090B10] text-slate-100 flex">
      <aside className="hidden lg:block lg:w-60 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[85vw] h-full">
            {sidebarContent}
          </div>
        </div>
      ) : null}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#1C212E] bg-[#090B10]/90 backdrop-blur-md px-4 py-3 lg:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-[#1C212E] bg-[#11141C] p-2 text-slate-300 hover:text-white"
              aria-label="Abrir navegación"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold tracking-tight text-slate-100">
              Architer
            </span>
          </div>
          <CrmTargetBadge target={targetCrm} />
        </header>

        {title || actions ? (
          <div className="border-b border-[#1C212E] px-4 py-6 sm:px-8">
            <div className="mx-auto flex max-w-[1320px] flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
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

        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto max-w-[1320px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
