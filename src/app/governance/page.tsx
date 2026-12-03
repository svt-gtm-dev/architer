"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { LeadStatusBadge } from "@/components/layout/Badges";
import { PromotionGatesCard } from "@/components/governance/PromotionGatesCard";
import { OverwriteMatrixCard } from "@/components/governance/OverwriteMatrixCard";
import { SuppressionFirewallCard } from "@/components/governance/SuppressionFirewallCard";
import type {
  GovernanceRuleConfig,
  LeadStatus,
  SuppressionEntry,
  SuppressionMatchType,
  SuppressionReason,
} from "@/types/architer";
import {
  CheckCircle2,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
  ArrowRight,
  X,
} from "lucide-react";

interface EvaluationTransition {
  leadId: string;
  leadName?: string;
  leadEmail?: string | null;
  from: LeadStatus;
  to: LeadStatus;
}

interface EvaluationBanner {
  evaluated: number;
  summary: string;
  transitions: EvaluationTransition[];
}

export default function GovernancePage() {
  const [savedRules, setSavedRules] = useState<GovernanceRuleConfig | null>(null);
  const [draftRules, setDraftRules] = useState<GovernanceRuleConfig | null>(null);
  const [suppressions, setSuppressions] = useState<SuppressionEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [evalBanner, setEvalBanner] = useState<EvaluationBanner | null>(null);
  const [firewallNotice, setFirewallNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rulesRes, suppRes] = await Promise.all([
        fetch("/api/v1/governance/rules", { cache: "no-store" }),
        fetch("/api/v1/suppression", { cache: "no-store" }),
      ]);
      if (!rulesRes.ok) {
        throw new Error(`Failed to fetch governance rules (${rulesRes.status})`);
      }
      if (!suppRes.ok) {
        throw new Error(`Failed to fetch suppression rules (${suppRes.status})`);
      }
      const rulesJson = (await rulesRes.json()) as { rules: GovernanceRuleConfig };
      const suppJson = (await suppRes.json()) as { entries: SuppressionEntry[] };
      setSavedRules(rulesJson.rules);
      setDraftRules(rulesJson.rules);
      setSuppressions(suppJson.entries ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load governance configuration");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const isDirty = useMemo(() => {
    if (!savedRules || !draftRules) return false;
    return JSON.stringify(savedRules) !== JSON.stringify(draftRules);
  }, [savedRules, draftRules]);

  const handleSaveAndEvaluate = async () => {
    if (!draftRules) return;
    setSaving(true);
    setError(null);
    setEvalBanner(null);

    try {
      const patchRes = await fetch("/api/v1/governance/rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draftRules),
      });
      const patchData = await patchRes.json();
      if (!patchRes.ok) {
        throw new Error(patchData.error || "Failed to save governance rules");
      }

      const evalRes = await fetch("/api/v1/governance/evaluate", {
        method: "POST",
      });
      const evalData = await evalRes.json();
      if (!evalRes.ok) {
        throw new Error(evalData.error || "Failed to re-evaluate leads");
      }

      setSavedRules(patchData.rules);
      setDraftRules(patchData.rules);
      setEvalBanner({
        evaluated: evalData.evaluated ?? 0,
        summary:
          evalData.summary ??
          `Evaluated ${evalData.evaluated ?? 0} leads against updated rules.`,
        transitions: Array.isArray(evalData.transitions)
          ? evalData.transitions
          : [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save & re-evaluate failed");
    } finally {
      setSaving(false);
    }
  };

  const handleAddSuppression = async (input: {
    matchType: SuppressionMatchType;
    matchValue: string;
    reason: SuppressionReason;
    source: string;
  }) => {
    setFirewallNotice(null);
    const res = await fetch("/api/v1/suppression", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to add suppression entry");
    }
    setSuppressions((prev) => [data.entry, ...prev]);
    const count = data.suppressedLeadsCount ?? 0;
    setFirewallNotice(
      `Added ${input.matchType} rule "${input.matchValue}". ${count} matching staged ${
        count === 1 ? "lead was" : "leads were"
      } immediately routed to suppressed.`
    );
  };

  const handleRemoveSuppression = async (id: string) => {
    setFirewallNotice(null);
    const res = await fetch(`/api/v1/suppression?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Failed to remove suppression rule");
      return;
    }
    setSuppressions((prev) => prev.filter((item) => item.id !== id));
    setFirewallNotice(
      "Suppression rule removed. Click 'Save & Re-Evaluate All Leads' to re-score any previously suppressed records."
    );
  };

  return (
    <AppShell
      title="Governance Rules & Suppression Firewall"
      subtitle="Configure promotion gates, field-level overwrite policies, and customer/DNC firewall rules before data touches your CRM."
      targetCrm={draftRules?.targetCrm}
      actions={
        <div className="flex flex-wrap items-center gap-2.5">
          {isDirty && savedRules ? (
            <button
              type="button"
              onClick={() => setDraftRules(savedRules)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3547] bg-[#12161F] px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-[#171C28] hover:text-white disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Discard Draft
            </button>
          ) : null}
          <button
            type="button"
            onClick={handleSaveAndEvaluate}
            disabled={saving || !draftRules}
            className="inline-flex items-center gap-2 rounded-lg bg-[#6366F1] px-4 py-2 text-xs font-semibold text-white shadow-[0_0_20px_-6px_rgba(99,102,241,0.7)] transition-colors hover:bg-indigo-500 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            {saving
              ? "Saving & Re-Evaluating..."
              : "Save & Re-Evaluate All Leads"}
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {isDirty ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            <span>
              You have unsaved rule changes. Apply them and re-evaluate staged leads to update queue eligibility.
            </span>
            <span className="font-mono text-[11px] uppercase tracking-wider text-amber-300">
              Unsaved Draft
            </span>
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
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {evalBanner ? (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-400" />
                <div>
                  <div className="text-sm font-semibold text-emerald-200">
                    Governance Rules Saved & Re-Evaluation Complete
                  </div>
                  <p className="mt-0.5 text-xs text-emerald-300/90">
                    {evalBanner.summary} ({evalBanner.evaluated} leads evaluated)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEvalBanner(null)}
                className="text-emerald-300 hover:text-white"
                aria-label="Dismiss evaluation summary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {evalBanner.transitions.length > 0 ? (
              <div className="mt-3 grid gap-2 border-t border-emerald-500/20 pt-3 sm:grid-cols-2 lg:grid-cols-3">
                {evalBanner.transitions.map((t, idx) => (
                  <div
                    key={`${t.leadId}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#1F2633] bg-[#0B0D12]/80 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-200">
                        {t.leadName || t.leadEmail || t.leadId}
                      </div>
                      {t.leadEmail ? (
                        <div className="truncate font-mono text-[10px] text-slate-400">
                          {t.leadEmail}
                        </div>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <LeadStatusBadge status={t.from} size="xs" />
                      <ArrowRight className="h-3 w-3 text-slate-500" />
                      <LeadStatusBadge status={t.to} size="xs" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 font-mono text-[11px] text-emerald-300/80">
                0 lead status transitions triggered by this threshold update.
              </p>
            )}
          </div>
        ) : null}

        {firewallNotice ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-4 py-2.5 text-xs text-indigo-200">
            <span>{firewallNotice}</span>
            <button
              type="button"
              onClick={() => setFirewallNotice(null)}
              className="text-indigo-300 hover:text-white"
              aria-label="Dismiss notice"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {loading || !draftRules ? (
          <div className="flex h-64 items-center justify-center rounded-xl border border-[#1F2633] bg-[#12161F]">
            <div className="flex items-center gap-2.5 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
              Loading governance policy matrix...
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <PromotionGatesCard rules={draftRules} onChange={setDraftRules} />
            <OverwriteMatrixCard rules={draftRules} onChange={setDraftRules} />
            <SuppressionFirewallCard
              entries={suppressions}
              onAdd={handleAddSuppression}
              onRemove={handleRemoveSuppression}
            />
          </div>
        )}
      </div>
    </AppShell>
  );
}
