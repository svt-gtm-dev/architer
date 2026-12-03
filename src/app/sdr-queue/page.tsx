"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { LeadStatusBadge } from "@/components/layout/Badges";
import {
  SdrLeadCard,
  type FeedbackSubmission,
} from "@/components/sdr/SdrLeadCard";
import type {
  LeadStatus,
  SdrFlagType,
  StagedLead,
  SuppressionEntry,
} from "@/types/architer";
import {
  CheckCircle2,
  Eye,
  Headset,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";

interface RoutingOutcome {
  leadName: string;
  flagType: SdrFlagType;
  newStatus: LeadStatus;
  summary: string;
  suppressionAdded?: SuppressionEntry;
}

export default function SdrQueuePage() {
  const [leads, setLeads] = useState<StagedLead[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showFlagged, setShowFlagged] = useState(false);
  const [submittingState, setSubmittingState] = useState<{
    leadId: string;
    flagType: SdrFlagType;
  } | null>(null);
  const [routingOutcome, setRoutingOutcome] = useState<RoutingOutcome | null>(
    null
  );

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/leads", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Failed to fetch SDR queue (${res.status})`);
      }
      const data = (await res.json()) as {
        leads: StagedLead[];
        counts?: Record<string, number>;
      };
      setLeads(data.leads ?? []);
      setCounts(data.counts ?? {});
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load SDR queue"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  const frontlineLeads = useMemo(() => {
    return leads.filter(
      (lead) => lead.status === "crm_ready" || lead.status === "promoted"
    );
  }, [leads]);

  const flaggedLeads = useMemo(() => {
    return leads.filter(
      (lead) =>
        lead.status === "quarantined" ||
        lead.status === "stale" ||
        lead.status === "suppressed"
    );
  }, [leads]);

  const visibleLeads = useMemo(() => {
    const pool = showFlagged ? flaggedLeads : frontlineLeads;
    const q = search.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter((lead) => {
      return (
        lead.fullName.toLowerCase().includes(q) ||
        (lead.email ?? "").toLowerCase().includes(q) ||
        lead.companyName.toLowerCase().includes(q) ||
        (lead.companyDomain ?? "").toLowerCase().includes(q) ||
        (lead.normalizedTitle ?? lead.jobTitle).toLowerCase().includes(q)
      );
    });
  }, [showFlagged, flaggedLeads, frontlineLeads, search]);

  const handleSubmitFeedback = async (input: FeedbackSubmission) => {
    setSubmittingState({ leadId: input.leadId, flagType: input.flagType });
    setError(null);
    try {
      const res = await fetch(`/api/v1/leads/${input.leadId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flagType: input.flagType,
          note: input.note,
          reportedBy: "sdr-queue",
          newPhone: input.newPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to record SDR feedback");
      }

      const updatedLead = data.lead as StagedLead;
      setLeads((prev) =>
        prev.map((item) => (item.id === updatedLead.id ? updatedLead : item))
      );

      setRoutingOutcome({
        leadName: updatedLead.fullName,
        flagType: input.flagType,
        newStatus: updatedLead.status,
        summary:
          data.auditEntry?.summary ??
          `Lead updated to ${updatedLead.status} via SDR feedback.`,
        suppressionAdded: data.suppressionAdded,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to submit SDR feedback"
      );
    } finally {
      setSubmittingState(null);
    }
  };

  return (
    <AppShell
      title="SDR Lead-Readiness Queue"
      subtitle="Frontline outbound feed showing only verified, dial-ready leads that passed Architer's governance gates."
      actions={
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowFlagged((prev) => !prev)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
              showFlagged
                ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                : "border-[#2C3547] bg-[#12161F] text-slate-300 hover:bg-[#171C28]"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            {showFlagged
              ? `Viewing Flagged / Quarantined (${flaggedLeads.length})`
              : `Inspect Quarantined & Flagged (${flaggedLeads.length})`}
          </button>
          <button
            type="button"
            onClick={() => void loadLeads()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3547] bg-[#12161F] px-3 py-2 text-xs font-medium text-slate-300 hover:bg-[#171C28] hover:text-white disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Queue Mode Summary Strip */}
        <div className="grid gap-3 sm:grid-cols-4">
          <StatPill
            label="Dial-Ready Queue"
            value={frontlineLeads.length}
            accent="text-emerald-400"
            sub="crm_ready + promoted"
          />
          <StatPill
            label="CRM Ready"
            value={counts.crm_ready ?? leads.filter((l) => l.status === "crm_ready").length}
            accent="text-emerald-300"
            sub="Passed all gates"
          />
          <StatPill
            label="Promoted to CRM"
            value={counts.promoted ?? leads.filter((l) => l.status === "promoted").length}
            accent="text-indigo-300"
            sub="Active in CRM"
          />
          <StatPill
            label="Held Out of Queue"
            value={flaggedLeads.length}
            accent="text-amber-300"
            sub="Quarantined / Stale / Suppressed"
          />
        </div>

        {/* Routing Feedback Toast */}
        {routingOutcome ? (
          <div className="flex flex-col gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-400" />
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-200">
                  <span>Feedback Routed for {routingOutcome.leadName}</span>
                  <LeadStatusBadge status={routingOutcome.newStatus} size="xs" />
                </div>
                <p className="text-xs text-emerald-200/90">
                  {routingOutcome.summary}
                </p>
                {routingOutcome.suppressionAdded ? (
                  <p className="font-mono text-[11px] text-rose-300">
                    Firewall rule added: {routingOutcome.suppressionAdded.matchType} ={" "}
                    {routingOutcome.suppressionAdded.matchValue}
                  </p>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRoutingOutcome(null)}
              className="self-start text-emerald-300 hover:text-white"
              aria-label="Dismiss routing outcome"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {error ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-rose-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {/* Search & Mode Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-[#1F2633] bg-[#12161F] p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, company, domain, email, or title..."
              className="w-full rounded-lg border border-[#1F2633] bg-[#0B0D12] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Headset className="h-4 w-4 text-indigo-400" />
            {showFlagged ? (
              <span>
                Inspecting <strong className="text-amber-300">flagged / quarantined</strong> records held back from SDR dialing
              </span>
            ) : (
              <span>
                Showing <strong className="text-emerald-300">crm_ready</strong> &amp; <strong className="text-indigo-300">promoted</strong> prospects only
              </span>
            )}
          </div>
        </div>

        {/* Lead Cards */}
        {loading ? (
          <div className="flex h-64 items-center justify-center rounded-xl border border-[#1F2633] bg-[#12161F]">
            <div className="flex items-center gap-2.5 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
              Loading SDR queue...
            </div>
          </div>
        ) : visibleLeads.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#2C3547] bg-[#12161F] py-12 text-center">
            <p className="text-sm font-medium text-slate-300">
              No leads match this view.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {showFlagged
                ? "All leads are currently passing governance gates."
                : "Try ingesting a Clay lead or relaxing gate thresholds in Governance Rules."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleLeads.map((lead) => (
              <SdrLeadCard
                key={lead.id}
                lead={lead}
                submittingFlag={
                  submittingState?.leadId === lead.id
                    ? submittingState.flagType
                    : null
                }
                onSubmitFeedback={handleSubmitFeedback}
              />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}

function StatPill({
  label,
  value,
  accent,
  sub,
}: {
  label: string;
  value: number;
  accent: string;
  sub: string;
}) {
  return (
    <div className="rounded-xl border border-[#1F2633] bg-[#12161F] px-4 py-3">
      <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
        {label}
      </div>
      <div className={`mt-1 font-mono text-2xl font-semibold ${accent}`}>
        {value}
      </div>
      <div className="mt-0.5 text-[11px] text-slate-500">{sub}</div>
    </div>
  );
}
