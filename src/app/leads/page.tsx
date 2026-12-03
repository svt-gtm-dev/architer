"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Database,
  Lock,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  ConfidenceBar,
  EmailStatusBadge,
  FreshnessBadge,
  LeadStatusBadge,
  PhoneScoreMeter,
} from "@/components/layout/Badges";
import { LeadDrawer } from "@/components/leads/LeadDrawer";
import type { EmailStatus, FreshnessState, LeadStatus, StagedLead } from "@/types/architer";

type StatusTab = "all" | LeadStatus;

interface LeadsResponse {
  leads: StagedLead[];
  total: number;
  counts: Record<string, number>;
}

const STATUS_TABS: Array<{ key: StatusTab; label: string }> = [
  { key: "all", label: "All Staged" },
  { key: "crm_ready", label: "CRM-Ready" },
  { key: "quarantined", label: "Quarantined" },
  { key: "stale", label: "Stale / Decay" },
  { key: "suppressed", label: "Suppressed" },
  { key: "promoted", label: "Promoted" },
];

function StagedLeadsContent() {
  const searchParams = useSearchParams();
  const initialStatus = (searchParams.get("status") as StatusTab) || "all";
  const initialQuery = searchParams.get("q") || "";

  const [statusFilter, setStatusFilter] = useState<StatusTab>(
    STATUS_TABS.some((t) => t.key === initialStatus) ? initialStatus : "all"
  );
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [freshnessFilter, setFreshnessFilter] = useState<"" | FreshnessState>("");
  const [emailFilter, setEmailFilter] = useState<"" | EmailStatus>("");

  const [leads, setLeads] = useState<StagedLead[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeLeadId, setActiveLeadId] = useState<string | null>(null);
  const [activeInitialLead, setActiveInitialLead] = useState<StagedLead | null>(
    null
  );

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (freshnessFilter) params.set("freshness", freshnessFilter);
      if (emailFilter) params.set("emailStatus", emailFilter);

      const res = await fetch(`/api/v1/leads?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`Leads API returned ${res.status}`);
      }
      const json: LeadsResponse = await res.json();
      setLeads(json.leads ?? []);
      setTotal(json.total ?? json.leads?.length ?? 0);
      setCounts(json.counts ?? {});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load leads");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, debouncedQuery, freshnessFilter, emailFilter]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  function handleLeadUpdated(updated: StagedLead) {
    setLeads((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setActiveInitialLead(updated);
    fetchLeads();
  }

  function hasLockedFields(lead: StagedLead): boolean {
    return Object.values(lead.fieldProvenance ?? {}).some(
      (p) => p.lockedByHuman
    );
  }

  const clearFilters = () => {
    setStatusFilter("all");
    setSearchQuery("");
    setFreshnessFilter("");
    setEmailFilter("");
  };

  const hasActiveFilters =
    statusFilter !== "all" ||
    Boolean(searchQuery) ||
    Boolean(freshnessFilter) ||
    Boolean(emailFilter);

  return (
    <AppShell
      title="Staged Leads Explorer"
      subtitle="Inspect field-level provenance, human locks, negative enrichment memory, and promotion gate checks."
      actions={
        <button
          type="button"
          onClick={fetchLeads}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-[#1F2633] bg-[#12161F] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-600 hover:bg-[#171C28] cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Vault
        </button>
      }
    >
      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#1F2633] pb-4">
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.key;
          const count =
            tab.key === "all"
              ? counts.all ??
                Object.entries(counts)
                  .filter(([k]) => k !== "all")
                  .reduce((acc, [, v]) => acc + (Number(v) || 0), 0)
              : counts[tab.key] ?? 0;

          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                active
                  ? "border-[#6366F1]/50 bg-[#6366F1]/15 text-indigo-200"
                  : "border-[#1F2633] bg-[#12161F] text-slate-400 hover:border-[#2C3547] hover:text-slate-200"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                  active
                    ? "bg-[#6366F1]/25 text-indigo-100"
                    : "bg-[#0B0D12] text-slate-400"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & Attribute Filter Bar */}
      <div className="mt-4 flex flex-col gap-3 rounded-xl border border-[#1F2633] bg-[#12161F] p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, email, company, domain, or title..."
            className="w-full rounded-lg border border-[#1F2633] bg-[#0B0D12] py-2 pl-9 pr-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#6366F1] focus:outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
            <span className="hidden md:inline">Filters:</span>
          </div>

          <select
            value={freshnessFilter}
            onChange={(e) =>
              setFreshnessFilter(e.target.value as "" | FreshnessState)
            }
            aria-label="Filter by freshness"
            className="rounded-lg border border-[#1F2633] bg-[#0B0D12] px-2.5 py-2 text-xs text-slate-200 focus:border-[#6366F1] focus:outline-none"
          >
            <option value="">All Freshness</option>
            <option value="fresh">Fresh</option>
            <option value="aging">Aging</option>
            <option value="stale">Stale</option>
          </select>

          <select
            value={emailFilter}
            onChange={(e) =>
              setEmailFilter(e.target.value as "" | EmailStatus)
            }
            aria-label="Filter by email status"
            className="rounded-lg border border-[#1F2633] bg-[#0B0D12] px-2.5 py-2 text-xs text-slate-200 focus:border-[#6366F1] focus:outline-none"
          >
            <option value="">All Email Status</option>
            <option value="verified">Verified</option>
            <option value="catch_all">Catch-All</option>
            <option value="unverified">Unverified</option>
            <option value="invalid">Invalid</option>
          </select>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg border border-[#1F2633] bg-[#0B0D12] px-2.5 py-2 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              Reset
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200">
          {error}
        </div>
      ) : null}

      {/* Dense Staged Leads Table */}
      <div className="mt-4 rounded-xl border border-[#1F2633] bg-[#12161F] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1F2633] px-4 py-2.5 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Database className="h-3.5 w-3.5 text-indigo-400" />
            <span>
              Showing <strong className="font-mono text-slate-200">{leads.length}</strong>{" "}
              of <strong className="font-mono text-slate-200">{total}</strong>{" "}
              staged leads
            </span>
          </div>
          <span className="hidden sm:inline text-[11px] text-slate-500">
            Click any row to inspect provenance, locks &amp; CRM payload
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1F2633] bg-[#0B0D12]/70 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Lead &amp; Email</th>
                <th className="px-4 py-3 font-medium">Normalized Role</th>
                <th className="px-4 py-3 font-medium">Company</th>
                <th className="px-4 py-3 font-medium">Email Gate</th>
                <th className="px-4 py-3 font-medium">Dial Score</th>
                <th className="px-4 py-3 font-medium">Confidence</th>
                <th className="px-4 py-3 font-medium">Freshness</th>
                <th className="px-4 py-3 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2633]">
              {loading && leads.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-sm text-slate-500"
                  >
                    Loading staged leads vault...
                  </td>
                </tr>
              ) : leads.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-sm text-slate-500"
                  >
                    No leads match the current filters.
                  </td>
                </tr>
              ) : (
                leads.map((lead) => {
                  const locked = hasLockedFields(lead);
                  const phoneLocked = Boolean(
                    lead.fieldProvenance?.phone?.lockedByHuman
                  );

                  return (
                    <tr
                      key={lead.id}
                      onClick={() => {
                        setActiveLeadId(lead.id);
                        setActiveInitialLead(lead);
                      }}
                      className="cursor-pointer transition hover:bg-[#171C28]"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-slate-100">
                            {lead.fullName}
                          </span>
                          {locked ? (
                            <span
                              title="Contains human-verified locked fields"
                              className="inline-flex items-center rounded bg-emerald-500/10 px-1 py-0.5 text-emerald-400"
                            >
                              <Lock className="h-2.5 w-2.5" />
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                          {lead.email ?? "—"}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="text-slate-200 max-w-[200px] truncate">
                          {lead.normalizedTitle ?? lead.jobTitle}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] uppercase text-slate-500">
                          {lead.seniority} · {lead.department}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-200">
                          {lead.companyName}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-indigo-300/90">
                          {lead.companyDomain ?? "missing-domain"}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <EmailStatusBadge status={lead.emailStatus} size="xs" />
                      </td>

                      <td className="px-4 py-3">
                        <PhoneScoreMeter
                          score={lead.phoneScore}
                          compact
                          locked={phoneLocked}
                        />
                        <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                          {lead.phone ?? "no phone"}
                        </div>
                      </td>

                      <td className="px-4 py-3 min-w-[110px]">
                        <ConfidenceBar score={lead.confidenceScore} />
                      </td>

                      <td className="px-4 py-3">
                        <FreshnessBadge
                          state={lead.freshnessState}
                          lastVerifiedAt={lead.lastVerifiedAt}
                          size="xs"
                        />
                      </td>

                      <td className="px-4 py-3 text-right">
                        <LeadStatusBadge status={lead.status} size="xs" />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slide-over Lead Governance Drawer */}
      <LeadDrawer
        leadId={activeLeadId}
        initialLead={activeInitialLead}
        onClose={() => {
          setActiveLeadId(null);
          setActiveInitialLead(null);
        }}
        onLeadUpdated={handleLeadUpdated}
      />
    </AppShell>
  );
}

export default function StagedLeadsPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Staged Leads Explorer">
          <div className="py-12 text-center text-sm text-slate-500">
            Loading Staged Leads Explorer...
          </div>
        </AppShell>
      }
    >
      <StagedLeadsContent />
    </Suspense>
  );
}
