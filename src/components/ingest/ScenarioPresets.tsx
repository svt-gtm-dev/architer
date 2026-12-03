"use client";

import type { IngestLeadInput } from "@/types/architer";
import { Ban, Play, ShieldAlert, Sparkles, ShieldCheck, FileCode2 } from "lucide-react";

export interface PresetScenario {
  id: string;
  title: string;
  badge: string;
  badgeClass: string;
  description: string;
  expectedOutcome: string;
  payload: IngestLeadInput;
  icon: React.ReactNode;
}

export interface LockedLeadTarget {
  fullName: string;
  email: string;
  phone?: string | null;
  companyName?: string;
  companyDomain?: string | null;
}

export function buildPresetScenarios(
  lockedLead: LockedLeadTarget | null,
  suppressedDomain: string
): PresetScenario[] {
  const targetEmail = lockedLead?.email ?? "elena.rostova@lattice.com";
  const targetName = lockedLead?.fullName ?? "Elena Rostova";
  const [firstName = "Elena", ...restName] = targetName.split(" ");
  const lastName = restName.join(" ") || "Rostova";
  const cleanDomain = suppressedDomain || "acme-customer.io";

  return [
    {
      id: "clean-clay",
      title: "1. Clean Clay Waterfall Lead",
      badge: "Passes -> crm_ready",
      badgeClass: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
      description:
        "Sends messy URL (HTTPS://WWW.../?utm=clay) and ALL-CAPS title. Architer normalizes domain & persona and promotes to crm_ready.",
      expectedOutcome: "Normalized domain + VP Revenue/GTM -> CRM Ready",
      icon: <Sparkles className="h-4 w-4 text-emerald-400" />,
      payload: {
        firstName: "aria",
        lastName: "PATEL",
        email: `aria.patel.${Date.now().toString().slice(-4)}@vanta-prospect.io`,
        emailStatus: "verified",
        phone: "+1-415-890-4421",
        phoneScore: 91,
        jobTitle: "VICE PRESIDENT OF REVENUE OPERATIONS",
        companyName: "Vanta Prospect",
        companyDomain: "HTTPS://WWW.VANTA-PROSPECT.IO/security?utm_source=clay",
        linkedinUrl: "https://www.linkedin.com/in/aria-patel-gtm",
        confidenceScore: 92,
        source: "clay_waterfall",
        signalReason: "Series C expansion + hiring 4 Enterprise AEs on Greenhouse",
        fieldConfidences: {
          email: 95,
          phone: 91,
          jobTitle: 90,
          companyDomain: 94,
        },
      },
    },
    {
      id: "overwrite-attack",
      title: "2. Overwrite Attack on Locked Dial",
      badge: "Overwrite BLOCKED",
      badgeClass: "border-indigo-500/35 bg-indigo-500/10 text-indigo-300",
      description: `Targets ${targetEmail} (human-verified direct dial) with a stale Apollo phone. Diff engine blocks the overwrite and logs it.`,
      expectedOutcome: "Human-locked phone preserved • overwrite_blocked logged",
      icon: <ShieldCheck className="h-4 w-4 text-indigo-400" />,
      payload: {
        firstName,
        lastName,
        email: targetEmail,
        emailStatus: "verified",
        phone: "+1-555-019-9900",
        phoneScore: 58,
        jobTitle: "VP of Sales",
        companyName: lockedLead?.companyName ?? "Lattice",
        companyDomain: lockedLead?.companyDomain ?? "lattice.com",
        confidenceScore: 62,
        source: "apollo_enrichment",
        fieldConfidences: {
          phone: 58,
          email: 80,
          jobTitle: 70,
        },
      },
    },
    {
      id: "customer-collision",
      title: "3. Existing Customer Collision",
      badge: "Auto-SUPPRESSED",
      badgeClass: "border-rose-500/35 bg-rose-500/10 text-rose-300",
      description: `Inbound enrichment matches suppressed domain "${cleanDomain}". Firewall intercepts before CRM or AI SDRs ever see it.`,
      expectedOutcome: "Immediate SUPPRESSED status via Customer Firewall",
      icon: <Ban className="h-4 w-4 text-rose-400" />,
      payload: {
        firstName: "Jordan",
        lastName: "Miller",
        email: `jordan.miller@${cleanDomain}`,
        emailStatus: "verified",
        phone: "+1-650-555-0182",
        phoneScore: 89,
        jobTitle: "Head of Growth",
        companyName: "Acme Customer",
        companyDomain: cleanDomain,
        confidenceScore: 90,
        source: "clay_outbound_signal",
        signalReason: "New Head of Growth hire detected",
      },
    },
    {
      id: "catch-all-quarantine",
      title: "4. Catch-All Email & Low Phone Score",
      badge: "Held in QUARANTINE",
      badgeClass: "border-amber-500/35 bg-amber-500/10 text-amber-300",
      description:
        "Catch-all email and 28/100 carrier dial score fail Promotion Gates. Held safely in staging quarantine instead of polluting CRM.",
      expectedOutcome: "Quarantined with explicit gate failure reasons",
      icon: <ShieldAlert className="h-4 w-4 text-amber-400" />,
      payload: {
        firstName: "Devon",
        lastName: "Brooks",
        email: `devon.brooks.${Date.now().toString().slice(-4)}@northstar-ops.co`,
        emailStatus: "catch_all",
        phone: "+1-212-555-0147",
        phoneScore: 28,
        jobTitle: "Director of Demand Gen",
        companyName: "Northstar Ops",
        companyDomain: "northstar-ops.co",
        confidenceScore: 52,
        source: "apollo_bulk_export",
      },
    },
  ];
}

interface ScenarioPresetsProps {
  scenarios: PresetScenario[];
  runningScenarioId: string | null;
  onLoadOnly: (scenario: PresetScenario) => void;
  onLoadAndRun: (scenario: PresetScenario) => void;
}

export function ScenarioPresets({
  scenarios,
  runningScenarioId,
  onLoadOnly,
  onLoadAndRun,
}: ScenarioPresetsProps) {
  return (
    <section className="rounded-xl border border-[#1F2633] bg-[#12161F] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F2633] pb-3.5">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            GTM Governance Test Scenarios
          </h2>
          <p className="text-xs text-slate-400">
            1-click webhook simulations demonstrating normalization, overwrite locks, customer firewall, and quarantine gates.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {scenarios.map((scenario) => {
          const isRunning = runningScenarioId === scenario.id;
          return (
            <div
              key={scenario.id}
              className="flex flex-col justify-between rounded-lg border border-[#1F2633] bg-[#0B0D12]/70 p-4 transition-colors hover:border-[#2C3547]"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {scenario.icon}
                    <h3 className="text-sm font-semibold text-slate-100">
                      {scenario.title}
                    </h3>
                  </div>
                  <span
                    className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${scenario.badgeClass}`}
                  >
                    {scenario.badge}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  {scenario.description}
                </p>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#1F2633] pt-3">
                <span className="font-mono text-[11px] text-slate-500">
                  {scenario.expectedOutcome}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onLoadOnly(scenario)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#2C3547] bg-[#12161F] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-[#171C28] hover:text-white"
                  >
                    <FileCode2 className="h-3.5 w-3.5" />
                    Load JSON
                  </button>
                  <button
                    type="button"
                    disabled={runningScenarioId !== null}
                    onClick={() => onLoadAndRun(scenario)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#6366F1] px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {isRunning ? "Running..." : "Load & Run"}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
