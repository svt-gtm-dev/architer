"use client";

import type { IngestResult } from "@/types/architer";
import {
  EmailStatusBadge,
  LeadStatusBadge,
  PhoneScoreMeter,
} from "@/components/layout/Badges";
import {
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";

export interface IngestSummary {
  total: number;
  created: number;
  updated: number;
  dedupedNoop: number;
  suppressed: number;
  overwritesBlocked: number;
}

interface IngestResultViewerProps {
  results: IngestResult[];
  summary: IngestSummary | null;
  title?: string;
}

const ACTION_BADGES: Record<
  IngestResult["action"],
  { label: string; classes: string }
> = {
  created: {
    label: "CREATED",
    classes: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
  },
  updated: {
    label: "UPDATED",
    classes: "border-indigo-500/35 bg-indigo-500/10 text-indigo-300",
  },
  deduped_noop: {
    label: "DEDUPED NO-OP",
    classes: "border-slate-500/35 bg-slate-500/10 text-slate-300",
  },
  suppressed: {
    label: "SUPPRESSED",
    classes: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  },
};

export function IngestResultViewer({
  results,
  summary,
  title = "Ingestion & Governance Decision Log",
}: IngestResultViewerProps) {
  if (results.length === 0 && !summary) {
    return null;
  }

  return (
    <div className="space-y-4">
      {summary ? (
        <div className="rounded-xl border border-[#1F2633] bg-[#12161F] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
            <span className="font-mono text-xs text-slate-400">
              {summary.total} {summary.total === 1 ? "record" : "records"} processed
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
            <SummaryCell label="Total" value={summary.total} color="text-slate-100" />
            <SummaryCell label="Created" value={summary.created} color="text-emerald-400" />
            <SummaryCell label="Updated" value={summary.updated} color="text-indigo-400" />
            <SummaryCell label="Deduped" value={summary.dedupedNoop} color="text-slate-300" />
            <SummaryCell label="Suppressed" value={summary.suppressed} color="text-rose-400" />
            <SummaryCell
              label="Overwrites Blocked"
              value={summary.overwritesBlocked}
              color="text-amber-400"
            />
          </div>
        </div>
      ) : null}

      <div className="space-y-3">
        {results.map((res, index) => {
          const actionMeta = ACTION_BADGES[res.action];
          const { lead } = res;
          return (
            <div
              key={`${lead.id}-${index}`}
              className="rounded-xl border border-[#1F2633] bg-[#12161F] p-4 space-y-3.5"
            >
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2633] pb-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${actionMeta.classes}`}
                    >
                      {actionMeta.label}
                    </span>
                    <span className="text-sm font-semibold text-slate-100">
                      {lead.fullName}
                    </span>
                    <LeadStatusBadge status={lead.status} size="xs" />
                    <EmailStatusBadge status={lead.emailStatus} size="xs" />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-400">
                    <span>{lead.email ?? "no-email"}</span>
                    <span>•</span>
                    <span>{lead.companyDomain ?? "no-domain"}</span>
                    <span>•</span>
                    <span>
                      {lead.normalizedTitle ?? lead.jobTitle} ({lead.seniority} /{" "}
                      {lead.department})
                    </span>
                  </div>
                </div>
                <PhoneScoreMeter
                  score={lead.phoneScore}
                  locked={Boolean(lead.fieldProvenance?.phone?.lockedByHuman)}
                />
              </div>

              {/* Overwrites Blocked Alert */}
              {res.overwritesBlocked.length > 0 ? (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                    <ShieldCheck className="h-4 w-4 text-amber-400" />
                    Overwrite Protection Triggered ({res.overwritesBlocked.length} blocked)
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {res.overwritesBlocked.map((blk, i) => (
                      <div
                        key={`${blk.field}-${i}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-500/20 bg-[#0B0D12]/80 px-2.5 py-1.5 font-mono text-[11px]"
                      >
                        <span className="text-amber-300">
                          field: <strong>{blk.field}</strong> (from {blk.incomingSource})
                        </span>
                        <span className="text-slate-300">{blk.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Fields Updated & Gate Checklist */}
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-[#1F2633] bg-[#0B0D12]/60 p-3">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Fields Written / Updated
                  </div>
                  {res.fieldsUpdated.length === 0 ? (
                    <p className="mt-1.5 font-mono text-xs text-slate-500">
                      None (no-op or all incoming fields blocked)
                    </p>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {res.fieldsUpdated.map((field) => (
                        <span
                          key={field}
                          className="rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-[11px] text-indigo-300"
                        >
                          {field}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-[#1F2633] bg-[#0B0D12]/60 p-3">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Promotion Gate Checks
                  </div>
                  <div className="mt-2 space-y-1">
                    {lead.gateResults.map((gate) => (
                      <div
                        key={gate.ruleKey}
                        className="flex items-start gap-2 text-xs"
                      >
                        {gate.passed ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : gate.severity === "blocker" ? (
                          <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                        ) : (
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                        )}
                        <div className="min-w-0">
                          <span
                            className={
                              gate.passed ? "text-slate-300" : "font-medium text-rose-200"
                            }
                          >
                            {gate.label}
                          </span>
                          {!gate.passed ? (
                            <span className="ml-1.5 text-[11px] text-slate-400">
                              — {gate.reason}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Audit Entries emitted */}
              {res.auditEntries.length > 0 ? (
                <div className="border-t border-[#1F2633] pt-2.5">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    <ShieldAlert className="h-3 w-3 text-indigo-400" />
                    Emitted Audit Events
                  </div>
                  <div className="space-y-1">
                    {res.auditEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400"
                      >
                        <span className="rounded bg-[#1F2633] px-1.5 py-0.5 text-slate-200">
                          {entry.action}
                        </span>
                        <span className="text-slate-300">{entry.summary}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SummaryCell({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div className="rounded-lg border border-[#1F2633] bg-[#0B0D12]/70 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wider text-slate-400">
        {label}
      </div>
      <div className={`mt-0.5 font-mono text-lg font-semibold ${color}`}>
        {value}
      </div>
    </div>
  );
}
