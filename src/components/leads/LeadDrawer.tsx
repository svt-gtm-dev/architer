"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  ExternalLink,
  History,
  Lock,
  LockOpen,
  Rocket,
  ShieldAlert,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import type {
  AuditLogEntry,
  CrmTarget,
  EnrichmentAttemptOutcome,
  GateCheckResult,
  SdrFeedback,
  StagedLead,
} from "@/types/architer";
import {
  ConfidenceBar,
  CrmTargetBadge,
  EmailStatusBadge,
  FreshnessBadge,
  LeadStatusBadge,
  PhoneScoreMeter,
} from "@/components/layout/Badges";

interface LeadDetailResponse {
  lead: StagedLead;
  auditLogs: AuditLogEntry[];
  feedback: SdrFeedback[];
  targetCrm: CrmTarget;
}

interface PromoteSuccessResponse {
  lead: StagedLead;
  crmPayload: Record<string, unknown>;
  targetCrm: CrmTarget;
  auditEntry: AuditLogEntry;
}

interface PromoteErrorResponse {
  error: string;
  gateResults?: GateCheckResult[];
}

interface LeadDrawerProps {
  leadId: string | null;
  initialLead?: StagedLead | null;
  onClose: () => void;
  onLeadUpdated?: (lead: StagedLead) => void;
}

function AttemptOutcomeBadge({ outcome }: { outcome: EnrichmentAttemptOutcome }) {
  const map: Record<
    EnrichmentAttemptOutcome,
    { label: string; classes: string }
  > = {
    found: {
      label: "found",
      classes: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    },
    not_found: {
      label: "not_found",
      classes: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    },
    skipped_cached: {
      label: "skipped_cached",
      classes: "border-indigo-500/35 bg-indigo-500/15 text-indigo-300",
    },
    error: {
      label: "error",
      classes: "border-rose-500/35 bg-rose-500/10 text-rose-300",
    },
  };
  const cfg = map[outcome] ?? map.not_found;
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function LeadDrawer({
  leadId,
  initialLead,
  onClose,
  onLeadUpdated,
}: LeadDrawerProps) {
  const [detail, setDetail] = useState<LeadDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedCrm, setSelectedCrm] = useState<CrmTarget>("hubspot");
  const [promoting, setPromoting] = useState(false);
  const [promoteError, setPromoteError] = useState<PromoteErrorResponse | null>(
    null
  );
  const [crmPayloadPreview, setCrmPayloadPreview] = useState<{
    targetCrm: CrmTarget;
    payload: Record<string, unknown>;
  } | null>(null);
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [lockingField, setLockingField] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const fetchDetail = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/leads/${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch lead detail (${res.status})`);
      }
      const json: LeadDetailResponse = await res.json();
      setDetail(json);
      setSelectedCrm(json.lead.crmTarget ?? json.targetCrm ?? "hubspot");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load lead");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!leadId) {
      setDetail(null);
      setPromoteError(null);
      setCrmPayloadPreview(null);
      setActionNotice(null);
      return;
    }
    setPromoteError(null);
    setCrmPayloadPreview(null);
    setActionNotice(null);
    fetchDetail(leadId);
  }, [leadId, fetchDetail]);

  useEffect(() => {
    if (!leadId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [leadId, onClose]);

  const lead = detail?.lead ?? initialLead ?? null;
  const auditLogs = detail?.auditLogs ?? [];
  const feedback = detail?.feedback ?? [];

  const provenanceRows = useMemo(() => {
    if (!lead) return [];
    return Object.values(lead.fieldProvenance ?? {});
  }, [lead]);

  const skippedCount = useMemo(() => {
    if (!lead) return 0;
    return lead.attempts.filter((a) => a.outcome === "skipped_cached").length;
  }, [lead]);

  const notFoundCount = useMemo(() => {
    if (!lead) return 0;
    return lead.attempts.filter((a) => a.outcome === "not_found").length;
  }, [lead]);

  if (!leadId) return null;

  async function handlePromote() {
    if (!lead) return;
    setPromoting(true);
    setPromoteError(null);
    setActionNotice(null);
    try {
      const res = await fetch(
        `/api/v1/leads/${encodeURIComponent(lead.id)}/promote`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetCrm: selectedCrm }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setPromoteError({
          error: data.error ?? `Promotion blocked (${res.status})`,
          gateResults: data.gateResults,
        });
        return;
      }
      const success = data as PromoteSuccessResponse;
      setCrmPayloadPreview({
        targetCrm: success.targetCrm,
        payload: success.crmPayload,
      });
      setActionNotice(
        `Promoted ${success.lead.fullName} to ${success.targetCrm.toUpperCase()} staging payload.`
      );
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              lead: success.lead,
              auditLogs: [success.auditEntry, ...prev.auditLogs],
            }
          : null
      );
      onLeadUpdated?.(success.lead);
    } catch (err) {
      setPromoteError({
        error: err instanceof Error ? err.message : "Promotion request failed",
      });
    } finally {
      setPromoting(false);
    }
  }

  async function handleToggleLock(field: string, currentLocked: boolean) {
    if (!lead) return;
    setLockingField(field);
    setActionNotice(null);
    try {
      const res = await fetch(
        `/api/v1/leads/${encodeURIComponent(lead.id)}/lock-field`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            field,
            locked: !currentLocked,
            lockedBy: "RevOps Operator",
          }),
        }
      );
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error ?? `Failed to update lock (${res.status})`);
      }
      const result: { lead: StagedLead; auditEntry: AuditLogEntry } =
        await res.json();
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              lead: result.lead,
              auditLogs: [result.auditEntry, ...prev.auditLogs],
            }
          : null
      );
      setActionNotice(
        `${field} ${!currentLocked ? "locked (Human Verified)" : "unlocked"}.`
      );
      onLeadUpdated?.(result.lead);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lock toggle failed");
    } finally {
      setLockingField(null);
    }
  }

  async function copyPayload() {
    if (!crmPayloadPreview) return;
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(crmPayloadPreview.payload, null, 2)
      );
      setCopiedPayload(true);
      setTimeout(() => setCopiedPayload(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Lead Governance Inspector"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <div className="relative z-10 flex h-full w-full max-w-3xl flex-col border-l border-[#1F2633] bg-[#0B0D12] shadow-2xl">
        {/* Sticky Drawer Header */}
        <div className="border-b border-[#1F2633] bg-[#12161F] px-6 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              {lead ? (
                <>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-lg font-semibold text-slate-100 truncate">
                      {lead.fullName}
                    </h2>
                    <LeadStatusBadge status={lead.status} />
                    <FreshnessBadge
                      state={lead.freshnessState}
                      lastVerifiedAt={lead.lastVerifiedAt}
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    {lead.normalizedTitle ?? lead.jobTitle}
                    <span className="text-slate-500"> · </span>
                    <span className="font-medium text-slate-200">
                      {lead.companyName}
                    </span>
                    {lead.companyDomain ? (
                      <>
                        <span className="text-slate-500"> · </span>
                        <span className="font-mono text-indigo-300">
                          {lead.companyDomain}
                        </span>
                      </>
                    ) : null}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-mono text-slate-300">
                      {lead.email ?? "no-email"}
                    </span>
                    <EmailStatusBadge status={lead.emailStatus} size="xs" />
                    <span className="font-mono text-slate-400">
                      {lead.phone ?? "no-phone"}
                    </span>
                    <PhoneScoreMeter
                      score={lead.phoneScore}
                      compact
                      locked={Boolean(lead.fieldProvenance?.phone?.lockedByHuman)}
                    />
                  </div>
                </>
              ) : (
                <div className="text-sm text-slate-400">Loading lead...</div>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#1F2633] bg-[#0B0D12] p-2 text-slate-400 hover:border-slate-600 hover:text-slate-100 cursor-pointer"
              aria-label="Close drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Promote Action Bar */}
          {lead ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1F2633] bg-[#0B0D12] px-3.5 py-2.5">
              <div className="flex items-center gap-3">
                <ConfidenceBar score={lead.confidenceScore} />
                <span className="hidden sm:inline text-xs text-slate-500">|</span>
                <span className="font-mono text-[11px] uppercase text-slate-400">
                  {lead.seniority} · {lead.department}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={selectedCrm}
                  onChange={(e) => setSelectedCrm(e.target.value as CrmTarget)}
                  aria-label="Target CRM"
                  className="rounded-md border border-[#1F2633] bg-[#12161F] px-2.5 py-1.5 font-mono text-xs text-slate-200 focus:border-[#6366F1] focus:outline-none"
                >
                  <option value="hubspot">HubSpot</option>
                  <option value="salesforce">Salesforce</option>
                  <option value="attio">Attio</option>
                </select>
                <button
                  type="button"
                  onClick={handlePromote}
                  disabled={promoting}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#6366F1] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                >
                  <Rocket className="h-3.5 w-3.5" />
                  {promoting ? "Promoting..." : "Promote to CRM"}
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {error ? (
            <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
              {error}
            </div>
          ) : null}

          {actionNotice ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>{actionNotice}</span>
            </div>
          ) : null}

          {/* Promotion Blocked (422) Alert */}
          {promoteError ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-rose-300">
                <Ban className="h-4 w-4 text-rose-400" />
                CRM Promotion Blocked by Governance Gate
              </div>
              <p className="text-xs text-rose-200/90">{promoteError.error}</p>
              {promoteError.gateResults?.length ? (
                <ul className="space-y-1 pt-1">
                  {promoteError.gateResults
                    .filter((g) => !g.passed)
                    .map((g) => (
                      <li
                        key={g.ruleKey}
                        className="flex items-start gap-2 font-mono text-[11px] text-rose-200"
                      >
                        <XCircle className="h-3.5 w-3.5 text-rose-400 mt-0.5 shrink-0" />
                        <span>
                          <strong>{g.label}:</strong> {g.reason}
                        </span>
                      </li>
                    ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {/* Live CRM JSON Payload Preview */}
          {crmPayloadPreview ? (
            <section className="rounded-xl border border-indigo-500/40 bg-[#12161F] overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#1F2633] bg-[#171C28] px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Rocket className="h-3.5 w-3.5 text-indigo-400" />
                  <span className="text-xs font-semibold text-slate-100">
                    CRM Promotion Payload Preview
                  </span>
                  <CrmTargetBadge target={crmPayloadPreview.targetCrm} />
                </div>
                <button
                  type="button"
                  onClick={copyPayload}
                  className="inline-flex items-center gap-1 rounded border border-[#1F2633] bg-[#0B0D12] px-2 py-1 font-mono text-[11px] text-slate-300 hover:text-white cursor-pointer"
                >
                  {copiedPayload ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy JSON
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-64 overflow-auto p-4 font-mono text-xs leading-relaxed text-emerald-300">
                {JSON.stringify(crmPayloadPreview.payload, null, 2)}
              </pre>
            </section>
          ) : null}

          {loading && !detail ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Loading full governance lineage...
            </div>
          ) : null}

          {lead ? (
            <>
              {/* Signal Callout */}
              {lead.signalReason ? (
                <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 px-4 py-3 flex items-start gap-2.5">
                  <Sparkles className="h-4 w-4 text-indigo-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                      Buying Signal
                    </div>
                    <p className="mt-0.5 text-xs text-slate-200">
                      {lead.signalReason}
                    </p>
                  </div>
                </div>
              ) : null}

              {/* 1. Field Provenance & Human Lock Table */}
              <section className="rounded-xl border border-[#1F2633] bg-[#12161F] overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#1F2633] px-4 py-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Field Provenance &amp; Overwrite Protection
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Lock human-verified fields to block downstream Apollo/Clay overwrites
                    </p>
                  </div>
                  {lead.linkedinUrl ? (
                    <a
                      href={lead.linkedinUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-indigo-400 hover:text-indigo-300"
                    >
                      LinkedIn <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#1F2633] bg-[#0B0D12]/60 text-[11px] uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Field</th>
                        <th className="px-4 py-2.5 font-medium">Value</th>
                        <th className="px-4 py-2.5 font-medium">Source</th>
                        <th className="px-4 py-2.5 font-medium">Conf.</th>
                        <th className="px-4 py-2.5 font-medium text-right">
                          Human Lock
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1F2633]">
                      {provenanceRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-4 py-4 text-center text-slate-500"
                          >
                            No provenance entries recorded.
                          </td>
                        </tr>
                      ) : (
                        provenanceRows.map((prov) => {
                          const isBusy = lockingField === prov.field;
                          return (
                            <tr
                              key={prov.field}
                              className="hover:bg-[#171C28]/50"
                            >
                              <td className="px-4 py-2.5 font-mono font-medium text-slate-200">
                                {prov.field}
                              </td>
                              <td className="px-4 py-2.5 font-mono text-slate-300 max-w-[200px] truncate">
                                {prov.value ?? (
                                  <span className="text-slate-500">null</span>
                                )}
                              </td>
                              <td className="px-4 py-2.5">
                                <span className="rounded bg-[#0B0D12] border border-[#1F2633] px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
                                  {prov.source}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 font-mono text-slate-300 tabular-nums">
                                {Math.round(prov.confidence)}%
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleToggleLock(
                                      prov.field,
                                      prov.lockedByHuman
                                    )
                                  }
                                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition cursor-pointer disabled:opacity-50 ${
                                    prov.lockedByHuman
                                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                                      : "border-[#1F2633] bg-[#0B0D12] text-slate-400 hover:border-slate-500 hover:text-slate-200"
                                  }`}
                                  title={
                                    prov.lockedByHuman
                                      ? `Locked by ${prov.lockedBy ?? "Human"}`
                                      : "Click to lock as Human Verified"
                                  }
                                >
                                  {prov.lockedByHuman ? (
                                    <>
                                      <Lock className="h-3 w-3 text-emerald-400" />
                                      Locked
                                    </>
                                  ) : (
                                    <>
                                      <LockOpen className="h-3 w-3" />
                                      Lock
                                    </>
                                  )}
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* 2. Promotion Gate Checklist */}
              <section className="rounded-xl border border-[#1F2633] bg-[#12161F] overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#1F2633] px-4 py-3">
                  <h3 className="text-sm font-semibold text-slate-100">
                    Promotion Gate Checklist
                  </h3>
                  <span className="font-mono text-[11px] text-slate-400">
                    {lead.gateResults.filter((g) => g.passed).length}/
                    {lead.gateResults.length} passed
                  </span>
                </div>
                <div className="divide-y divide-[#1F2633]">
                  {lead.gateResults.length === 0 ? (
                    <div className="px-4 py-4 text-xs text-slate-500">
                      No gate checks evaluated yet.
                    </div>
                  ) : (
                    lead.gateResults.map((gate) => (
                      <div
                        key={gate.ruleKey}
                        className="flex items-start justify-between gap-3 px-4 py-3"
                      >
                        <div className="flex items-start gap-2.5">
                          {gate.passed ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400 mt-0.5 shrink-0" />
                          ) : gate.severity === "blocker" ? (
                            <XCircle className="h-4 w-4 text-rose-400 mt-0.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" />
                          )}
                          <div>
                            <div className="text-xs font-medium text-slate-100">
                              {gate.label}
                            </div>
                            <div className="mt-0.5 text-xs text-slate-400">
                              {gate.reason}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase shrink-0 ${
                            gate.passed
                              ? "bg-emerald-500/10 text-emerald-300"
                              : gate.severity === "blocker"
                                ? "bg-rose-500/15 text-rose-300"
                                : "bg-amber-500/15 text-amber-300"
                          }`}
                        >
                          {gate.passed ? "pass" : gate.severity}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* 3. Attempt Lineage / Negative Memory */}
              <section className="rounded-xl border border-[#1F2633] bg-[#12161F] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F2633] px-4 py-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Attempt Lineage &amp; Negative Memory
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Tracks provider misses so waterfalls never burn credits twice
                    </p>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    {notFoundCount > 0 ? (
                      <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-300">
                        {notFoundCount} not_found
                      </span>
                    ) : null}
                    {skippedCount > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded border border-indigo-500/35 bg-indigo-500/15 px-2 py-0.5 text-indigo-300">
                        <Coins className="h-3 w-3" />
                        {skippedCount} cached skip{skippedCount === 1 ? "" : "s"}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="divide-y divide-[#1F2633]">
                  {lead.attempts.length === 0 ? (
                    <div className="px-4 py-4 text-xs text-slate-500">
                      No enrichment attempts logged.
                    </div>
                  ) : (
                    lead.attempts.map((attempt) => (
                      <div
                        key={attempt.id}
                        className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-slate-200">
                              {attempt.provider}
                            </span>
                            <span className="text-slate-500">&rarr;</span>
                            <span className="font-mono text-xs text-slate-300">
                              {attempt.fieldTarget}
                            </span>
                            <AttemptOutcomeBadge outcome={attempt.outcome} />
                          </div>
                          <p className="text-xs text-slate-400">{attempt.note}</p>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400 shrink-0">
                          <span
                            className={
                              attempt.creditsCost === 0
                                ? "text-emerald-400"
                                : "text-slate-300"
                            }
                          >
                            {attempt.creditsCost} cr
                          </span>
                          <span>{formatDateTime(attempt.attemptedAt)}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* 4. SDR Feedback Flags (if any) */}
              {feedback.length > 0 ? (
                <section className="rounded-xl border border-amber-500/30 bg-[#12161F] overflow-hidden">
                  <div className="flex items-center gap-2 border-b border-[#1F2633] px-4 py-3">
                    <ShieldAlert className="h-4 w-4 text-amber-400" />
                    <h3 className="text-sm font-semibold text-slate-100">
                      SDR Field Feedback
                    </h3>
                  </div>
                  <div className="divide-y divide-[#1F2633]">
                    {feedback.map((item) => (
                      <div key={item.id} className="px-4 py-3 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-amber-300">
                            {item.flagType}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">
                            {item.reportedBy} · {formatDateTime(item.createdAt)}
                          </span>
                        </div>
                        <p className="text-slate-300">{item.note}</p>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* 5. Lead Audit History with Monospace Before/After Diffs */}
              <section className="rounded-xl border border-[#1F2633] bg-[#12161F] overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#1F2633] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-indigo-400" />
                    <h3 className="text-sm font-semibold text-slate-100">
                      Lead Audit History
                    </h3>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {auditLogs.length} events
                  </span>
                </div>

                <div className="divide-y divide-[#1F2633]">
                  {auditLogs.length === 0 ? (
                    <div className="px-4 py-4 text-xs text-slate-500">
                      No audit logs found for this record.
                    </div>
                  ) : (
                    auditLogs.map((entry) => (
                      <div key={entry.id} className="px-4 py-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="rounded border border-[#1F2633] bg-[#0B0D12] px-1.5 py-0.5 font-mono text-[10px] font-medium text-indigo-300">
                              {entry.action}
                            </span>
                            <span className="font-mono text-[11px] text-slate-400">
                              {entry.actor}
                            </span>
                          </div>
                          <span className="font-mono text-[11px] text-slate-500">
                            {formatDateTime(entry.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-200">{entry.summary}</p>
                        {entry.diff && Object.keys(entry.diff).length > 0 ? (
                          <pre className="overflow-x-auto rounded-lg border border-[#1F2633] bg-[#0B0D12] p-2.5 font-mono text-[11px] leading-relaxed text-slate-300">
                            {JSON.stringify(entry.diff, null, 2)}
                          </pre>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
              </section>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
