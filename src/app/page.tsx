"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  Coins,
  Database,
  Headset,
  Lock,
  RefreshCw,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  Webhook,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CrmTargetBadge } from "@/components/layout/Badges";
import type {
  AuditLogAction,
  AuditLogEntry,
  CrmTarget,
  GovernanceRuleConfig,
} from "@/types/architer";

interface OverviewResponse {
  storageMode: "supabase" | "demo";
  targetCrm: CrmTarget;
  kpis: {
    totalStaged: number;
    crmReady: number;
    promoted: number;
    quarantined: number;
    stale: number;
    suppressed: number;
    crmBloatPrevented: number;
    estMonthlySavingsUsd: number;
    creditsSaved: number;
  };
  funnel: {
    totalIngested: number;
    passedNormalization: number;
    passedGates: number;
    promotedToCrm: number;
    quarantined: number;
    suppressed: number;
  };
  recentAudit: AuditLogEntry[];
  rules: GovernanceRuleConfig;
}

interface EvaluateResponse {
  evaluated: number;
  transitions:
    | Array<{
        leadId: string;
        fullName?: string;
        email?: string | null;
        from: string;
        to: string;
      }>
    | number;
  summary: string | Record<string, unknown>;
}

function AuditActionPill({ action }: { action: AuditLogAction }) {
  const styles: Record<AuditLogAction, string> = {
    promoted_crm: "border-indigo-500/35 bg-indigo-500/15 text-indigo-300",
    overwrite_blocked: "border-amber-500/40 bg-amber-500/15 text-amber-300",
    suppressed: "border-rose-500/35 bg-rose-500/15 text-rose-300",
    quarantined: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    sdr_flagged: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    field_locked: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    field_updated: "border-sky-500/30 bg-sky-500/10 text-sky-300",
    ingested: "border-slate-600/50 bg-slate-800/80 text-slate-300",
    gate_evaluated: "border-indigo-500/25 bg-indigo-500/10 text-indigo-200",
    rule_updated: "border-purple-500/30 bg-purple-500/10 text-purple-300",
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
        styles[action] ?? "border-slate-700 bg-slate-800 text-slate-300"
      }`}
    >
      {action}
    </span>
  );
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [evalBanner, setEvalBanner] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch("/api/v1/overview", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Overview API returned ${res.status}`);
      }
      const json: OverviewResponse = await res.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load overview");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function handleReEvaluate() {
    setEvaluating(true);
    setEvalBanner(null);
    try {
      const res = await fetch("/api/v1/governance/evaluate", {
        method: "POST",
      });
      if (!res.ok) {
        throw new Error(`Evaluation failed (${res.status})`);
      }
      const result: EvaluateResponse = await res.json();
      const transitionCount = Array.isArray(result.transitions)
        ? result.transitions.length
        : typeof result.transitions === "number"
          ? result.transitions
          : 0;
      const summaryText =
        typeof result.summary === "string"
          ? result.summary
          : `${transitionCount} status transition${transitionCount === 1 ? "" : "s"}`;
      setEvalBanner(
        `Evaluated ${result.evaluated} staged records — ${summaryText}.`
      );
      await loadOverview();
    } catch (err) {
      setEvalBanner(
        err instanceof Error ? err.message : "Gate evaluation failed"
      );
    } finally {
      setEvaluating(false);
    }
  }

  const kpis = data?.kpis;
  const funnel = data?.funnel;
  const rules = data?.rules;

  const pct = (num: number, denom: number) =>
    denom > 0 ? Math.min(100, Math.round((num / denom) * 100)) : 0;

  return (
    <AppShell
      storageMode={data?.storageMode}
      targetCrm={data?.targetCrm}
      title="Governance Overview"
      subtitle="Upstream lead staging database protecting CRM hygiene, enrichment spend, and dial readiness."
      actions={
        <>
          <button
            type="button"
            onClick={handleReEvaluate}
            disabled={evaluating || loading}
            className="inline-flex items-center gap-2 rounded-lg border border-[#6366F1]/50 bg-[#6366F1]/15 px-3.5 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-[#6366F1]/25 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${evaluating ? "animate-spin" : ""}`}
            />
            {evaluating ? "Evaluating Gates..." : "Re-Evaluate All Gates"}
          </button>
          <Link
            href="/ingest"
            className="inline-flex items-center gap-2 rounded-lg border border-[#1F2633] bg-[#12161F] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-[#171C28]"
          >
            <Webhook className="h-3.5 w-3.5 text-indigo-400" />
            Ingest &amp; Test
          </Link>
          <Link
            href="/sdr-queue"
            className="inline-flex items-center gap-2 rounded-lg bg-[#6366F1] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
          >
            <Headset className="h-3.5 w-3.5" />
            SDR Queue
          </Link>
        </>
      }
    >
      {evalBanner ? (
        <div className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-4 py-3 text-sm text-indigo-200">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-indigo-400 shrink-0" />
            <span>{evalBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setEvalBanner(null)}
            className="text-xs text-indigo-300 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="mb-6 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-200">
          Failed to load overview metrics: <span className="font-mono">{error}</span>
        </div>
      ) : null}

      {/* 6 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {/* 1. Total Staged */}
        <Link
          href="/leads"
          className="group rounded-xl border border-[#1F2633] bg-[#12161F] p-5 transition hover:border-[#2C3547]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Total Staged Vault
            </span>
            <Database className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-semibold text-slate-100 tabular-nums">
              {loading ? "—" : kpis?.totalStaged ?? 0}
            </span>
            <span className="font-mono text-xs text-indigo-300">
              {kpis ? `${kpis.promoted} promoted` : ""}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Raw, normalized &amp; governed records held upstream of CRM
          </p>
        </Link>

        {/* 2. CRM-Ready */}
        <Link
          href="/leads?status=crm_ready"
          className="group rounded-xl border border-[#1F2633] bg-[#12161F] p-5 transition hover:border-emerald-500/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              CRM-Ready Leads
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-semibold text-emerald-400 tabular-nums">
              {loading ? "—" : kpis?.crmReady ?? 0}
            </span>
            <span className="rounded bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
              Gates Passed
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Verified email, high dial confidence &amp; active freshness window
          </p>
        </Link>

        {/* 3. Quarantined */}
        <Link
          href="/leads?status=quarantined"
          className="group rounded-xl border border-[#1F2633] bg-[#12161F] p-5 transition hover:border-amber-500/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Quarantined
            </span>
            <ShieldAlert className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-semibold text-amber-400 tabular-nums">
              {loading ? "—" : kpis?.quarantined ?? 0}
            </span>
            <span className="rounded bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] text-amber-300">
              Blocked from CRM
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Catch-all emails, weak phone scores, or missing normalization
          </p>
        </Link>

        {/* 4. Stale / Decay */}
        <Link
          href="/leads?status=stale"
          className="group rounded-xl border border-[#1F2633] bg-[#12161F] p-5 transition hover:border-rose-500/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Stale / Time Decay
            </span>
            <Clock className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-semibold text-rose-400 tabular-nums">
              {loading ? "—" : kpis?.stale ?? 0}
            </span>
            <span className="font-mono text-xs text-slate-400">
              {rules ? `>${rules.maxFreshnessDays}d threshold` : ""}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Demoted automatically before SDRs dial out-of-date contacts
          </p>
        </Link>

        {/* 5. CRM Bloat Prevented */}
        <div className="rounded-xl border border-[#1F2633] bg-[#12161F] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              CRM Bloat Prevented
            </span>
            <TrendingDown className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-semibold text-slate-100 tabular-nums">
              {loading ? "—" : kpis?.crmBloatPrevented ?? 0}
            </span>
            <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-300">
              {loading
                ? "—"
                : `~$${kpis?.estMonthlySavingsUsd ?? 0}/mo saved`}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Unqualified, stale &amp; suppressed records kept out of paid CRM tiers
          </p>
        </div>

        {/* 6. Enrichment Credits Saved */}
        <div className="rounded-xl border border-[#1F2633] bg-[#12161F] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Enrichment Credits Saved
            </span>
            <Coins className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-semibold text-indigo-300 tabular-nums">
              {loading ? "—" : kpis?.creditsSaved ?? 0}
            </span>
            <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-[11px] text-indigo-200">
              Negative Memory
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Repeated waterfall calls skipped via cached attempt lineage
          </p>
        </div>
      </section>

      {/* Main Middle Grid: Visual Governance Funnel + Active Policy Snapshot */}
      <section className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Governance Funnel (2 cols) */}
        <div className="xl:col-span-2 rounded-xl border border-[#1F2633] bg-[#12161F] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2633] pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Upstream Governance Funnel
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Deterministic pipeline from webhook/CSV ingestion to CRM promotion
              </p>
            </div>
            {data?.targetCrm ? <CrmTargetBadge target={data.targetCrm} /> : null}
          </div>

          {loading || !funnel || !kpis ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Loading funnel telemetry...
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              {/* Stage 1: Ingested */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">
                    1. Raw Ingested &amp; Deduplicated
                  </span>
                  <span className="font-mono text-slate-300 tabular-nums">
                    {funnel.totalIngested} records (100%)
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-md bg-[#0B0D12] border border-[#1F2633]">
                  <div
                    className="h-full bg-slate-500/70 transition-all"
                    style={{ width: "100%" }}
                  />
                </div>
              </div>

              {/* Stage 2: Normalization & Diff Engine */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">
                    2. Normalized &amp; Provenance-Protected
                  </span>
                  <span className="font-mono text-indigo-300 tabular-nums">
                    {funnel.passedNormalization} records (
                    {pct(funnel.passedNormalization, funnel.totalIngested)}%)
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-md bg-[#0B0D12] border border-[#1F2633]">
                  <div
                    className="h-full bg-[#6366F1] transition-all"
                    style={{
                      width: `${pct(
                        funnel.passedNormalization,
                        funnel.totalIngested
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {/* Stage 3: Gate Evaluation Split */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">
                    3. Promotion Gate Routing
                  </span>
                  <span className="font-mono text-slate-400">
                    {funnel.passedGates} passed all gates
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
                  {/* CRM Ready / Promoted */}
                  <div className="rounded-lg border border-emerald-500/25 bg-[#0B0D12] p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-emerald-300 flex items-center gap-1.5">
                        <Rocket className="h-3.5 w-3.5" />
                        CRM-Ready / Promoted
                      </span>
                      <span className="font-mono text-xs text-emerald-400">
                        {pct(
                          kpis.crmReady + kpis.promoted,
                          funnel.totalIngested
                        )}
                        %
                      </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="font-mono text-2xl font-semibold text-slate-100">
                        {kpis.crmReady + kpis.promoted}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        ({kpis.crmReady} ready · {kpis.promoted} synced)
                      </span>
                    </div>
                  </div>

                  {/* Quarantined / Stale */}
                  <div className="rounded-lg border border-amber-500/25 bg-[#0B0D12] p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-amber-300 flex items-center gap-1.5">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Quarantined &amp; Stale
                      </span>
                      <span className="font-mono text-xs text-amber-400">
                        {pct(
                          funnel.quarantined + kpis.stale,
                          funnel.totalIngested
                        )}
                        %
                      </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="font-mono text-2xl font-semibold text-slate-100">
                        {kpis.quarantined + kpis.stale}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        ({kpis.quarantined} gate · {kpis.stale} decay)
                      </span>
                    </div>
                  </div>

                  {/* Suppressed */}
                  <div className="rounded-lg border border-rose-500/25 bg-[#0B0D12] p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-rose-300 flex items-center gap-1.5">
                        <Ban className="h-3.5 w-3.5" />
                        Firewall Suppressed
                      </span>
                      <span className="font-mono text-xs text-rose-400">
                        {pct(funnel.suppressed, funnel.totalIngested)}%
                      </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="font-mono text-2xl font-semibold text-slate-100">
                        {funnel.suppressed}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        customers / opt-out
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Active Governance Policy Snapshot */}
        <div className="rounded-xl border border-[#1F2633] bg-[#12161F] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-[#1F2633] pb-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-indigo-400" />
                <h2 className="text-base font-semibold text-slate-100">
                  Active Gate Policy
                </h2>
              </div>
              <Link
                href="/governance"
                className="text-xs font-medium text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
              >
                Configure <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {rules ? (
              <dl className="mt-4 space-y-3 text-xs">
                <div className="flex items-center justify-between py-1 border-b border-[#1F2633]/60">
                  <dt className="text-slate-400">Verified Email Required</dt>
                  <dd className="font-mono font-semibold text-slate-100">
                    {rules.requireVerifiedEmail ? (
                      <span className="text-emerald-400">ENFORCED</span>
                    ) : (
                      <span className="text-slate-400">OPTIONAL</span>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-[#1F2633]/60">
                  <dt className="text-slate-400">Catch-All Domains</dt>
                  <dd className="font-mono font-semibold">
                    {rules.blockCatchAllEmails ? (
                      <span className="text-amber-400">QUARANTINED</span>
                    ) : (
                      <span className="text-slate-300">ALLOWED</span>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-[#1F2633]/60">
                  <dt className="text-slate-400">Min Phone Score</dt>
                  <dd className="font-mono font-semibold text-slate-100">
                    &ge; {rules.minPhoneScore} / 100
                  </dd>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-[#1F2633]/60">
                  <dt className="text-slate-400">Min Composite Confidence</dt>
                  <dd className="font-mono font-semibold text-slate-100">
                    &ge; {rules.minConfidenceScore}%
                  </dd>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-[#1F2633]/60">
                  <dt className="text-slate-400">Max Freshness Window</dt>
                  <dd className="font-mono font-semibold text-slate-100">
                    {rules.maxFreshnessDays} days
                  </dd>
                </div>
                <div className="flex items-center justify-between py-1">
                  <dt className="text-slate-400">Human Lock Protection</dt>
                  <dd className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-400">
                    <Lock className="h-3 w-3" />
                    ACTIVE
                  </dd>
                </div>
              </dl>
            ) : (
              <div className="py-8 text-xs text-slate-500">
                Loading policy snapshot...
              </div>
            )}
          </div>

          <div className="mt-5 rounded-lg border border-[#1F2633] bg-[#0B0D12] p-3 text-xs text-slate-400">
            <span className="font-medium text-slate-200">
              Zero-overwrite guarantee:
            </span>{" "}
            Human-verified fields and non-blank values cannot be clobbered by
            downstream enrichment runs.
          </div>
        </div>
      </section>

      {/* Live Recent Governance Activity & Audit Feed */}
      <section className="mt-6 rounded-xl border border-[#1F2633] bg-[#12161F]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2633] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Activity className="h-4 w-4 text-indigo-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Recent Governance Activity &amp; Audit Feed
              </h2>
              <p className="text-xs text-slate-400">
                Append-only log of blocked overwrites, gate evaluations, and CRM promotions
              </p>
            </div>
          </div>
          <Link
            href="/audit"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F2633] bg-[#0B0D12] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white"
          >
            Full Audit Ledger
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="divide-y divide-[#1F2633]">
          {loading ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              Loading recent audit events...
            </div>
          ) : !data?.recentAudit?.length ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              No audit events recorded yet.
            </div>
          ) : (
            data.recentAudit.slice(0, 10).map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col gap-2 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between hover:bg-[#171C28]/60 transition"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <AuditActionPill action={entry.action} />
                    <span className="font-mono text-xs text-slate-400">
                      {entry.actor}
                    </span>
                    {entry.leadEmail ? (
                      <Link
                        href={`/leads?q=${encodeURIComponent(entry.leadEmail)}`}
                        className="font-mono text-xs text-indigo-300 hover:text-indigo-200 hover:underline"
                      >
                        {entry.leadEmail}
                      </Link>
                    ) : null}
                  </div>
                  <p className="text-sm text-slate-200">{entry.summary}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {entry.diff && Object.keys(entry.diff).length > 0 ? (
                    <span className="rounded border border-[#1F2633] bg-[#0B0D12] px-2 py-0.5 font-mono text-[11px] text-slate-400">
                      {Object.keys(entry.diff).length} field diff
                      {Object.keys(entry.diff).length === 1 ? "" : "s"}
                    </span>
                  ) : null}
                  <span
                    className="font-mono text-xs text-slate-500"
                    title={entry.createdAt}
                  >
                    {formatRelativeTime(entry.createdAt)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </AppShell>
  );
}
