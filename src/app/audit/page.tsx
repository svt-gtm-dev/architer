"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  Lock,
  RefreshCw,
  ScrollText,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import type { AuditLogAction, AuditLogEntry } from "@/types/architer";

type ActionFilter = "all" | AuditLogAction;

const ACTION_FILTERS: Array<{ key: ActionFilter; label: string }> = [
  { key: "all", label: "All Events" },
  { key: "overwrite_blocked", label: "Overwrite Blocked" },
  { key: "promoted_crm", label: "Promoted CRM" },
  { key: "suppressed", label: "Suppressed" },
  { key: "sdr_flagged", label: "SDR Flagged" },
  { key: "ingested", label: "Ingested" },
  { key: "field_updated", label: "Field Updated" },
  { key: "field_locked", label: "Field Locked" },
  { key: "rule_updated", label: "Rule Updated" },
];

function ActionBadge({ action }: { action: AuditLogAction }) {
  const styles: Record<AuditLogAction, string> = {
    overwrite_blocked:
      "border-amber-500/40 bg-amber-500/15 text-amber-300",
    promoted_crm:
      "border-indigo-500/40 bg-indigo-500/15 text-indigo-300",
    suppressed:
      "border-rose-500/40 bg-rose-500/15 text-rose-300",
    sdr_flagged:
      "border-rose-500/30 bg-rose-500/10 text-rose-300",
    ingested:
      "border-slate-600/50 bg-slate-800/70 text-slate-300",
    field_updated:
      "border-sky-500/35 bg-sky-500/10 text-sky-300",
    field_locked:
      "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
    rule_updated:
      "border-purple-500/35 bg-purple-500/10 text-purple-300",
    quarantined:
      "border-amber-500/30 bg-amber-500/10 text-amber-300",
    gate_evaluated:
      "border-indigo-500/25 bg-indigo-500/10 text-indigo-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-medium ${
        styles[action] ?? "border-slate-700 bg-slate-800 text-slate-300"
      }`}
    >
      {action}
    </span>
  );
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function AuditLedgerPage() {
  const [actionFilter, setActionFilter] = useState<ActionFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (actionFilter !== "all") params.set("action", actionFilter);
      if (debouncedQuery) params.set("q", debouncedQuery);

      const res = await fetch(`/api/v1/audit?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`Audit API returned ${res.status}`);
      }
      const json: { logs: AuditLogEntry[] } = await res.json();
      setLogs(json.logs ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit ledger");
    } finally {
      setLoading(false);
    }
  }, [actionFilter, debouncedQuery]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  function toggleExpand(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function expandAllWithDiffs() {
    const next: Record<string, boolean> = {};
    for (const log of logs) {
      if (log.diff && Object.keys(log.diff).length > 0) {
        next[log.id] = true;
      }
    }
    setExpandedIds(next);
  }

  function collapseAll() {
    setExpandedIds({});
  }

  const diffLogsCount = logs.filter(
    (l) => l.diff && Object.keys(l.diff).length > 0
  ).length;

  return (
    <AppShell
      title="Immutable Audit Ledger"
      subtitle="Append-only governance log recording blocked overwrites, field locks, rule updates, and CRM promotions."
      actions={
        <>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 font-mono text-xs text-emerald-300">
            <Lock className="h-3.5 w-3.5" />
            Append-Only RLS
          </span>
          <button
            type="button"
            onClick={fetchLogs}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-[#1F2633] bg-[#12161F] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-600 hover:bg-[#171C28] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh Ledger
          </button>
        </>
      }
    >
      {/* Action Filter Pills */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#1F2633] pb-4">
        {ACTION_FILTERS.map((item) => {
          const active = actionFilter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActionFilter(item.key)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                active
                  ? "border-[#6366F1]/50 bg-[#6366F1]/15 text-indigo-200"
                  : "border-[#1F2633] bg-[#12161F] text-slate-400 hover:border-[#2C3547] hover:text-slate-200"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Search & Diff Controls */}
      <div className="mt-4 flex flex-col gap-3 rounded-xl border border-[#1F2633] bg-[#12161F] p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by lead email, actor, summary, or action..."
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

        <div className="flex items-center gap-2 text-xs">
          <span className="font-mono text-[11px] text-slate-400">
            {logs.length} events · {diffLogsCount} with diffs
          </span>
          {diffLogsCount > 0 ? (
            <>
              <button
                type="button"
                onClick={expandAllWithDiffs}
                className="rounded-md border border-[#1F2633] bg-[#0B0D12] px-2.5 py-1.5 text-[11px] text-slate-300 hover:text-white cursor-pointer"
              >
                Expand Diffs
              </button>
              <button
                type="button"
                onClick={collapseAll}
                className="rounded-md border border-[#1F2633] bg-[#0B0D12] px-2.5 py-1.5 text-[11px] text-slate-400 hover:text-white cursor-pointer"
              >
                Collapse
              </button>
            </>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200">
          <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Ledger Entries */}
      <div className="mt-4 rounded-xl border border-[#1F2633] bg-[#12161F] overflow-hidden">
        <div className="flex items-center gap-2 border-b border-[#1F2633] px-5 py-3 text-xs font-medium text-slate-300">
          <ScrollText className="h-4 w-4 text-indigo-400" />
          <span>Governance Event Stream</span>
        </div>

        <div className="divide-y divide-[#1F2633]">
          {loading && logs.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              Loading immutable audit entries...
            </div>
          ) : logs.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              No audit entries match your current filter.
            </div>
          ) : (
            logs.map((entry) => {
              const hasDiff = Boolean(
                entry.diff && Object.keys(entry.diff).length > 0
              );
              const isExpanded = Boolean(expandedIds[entry.id]);

              return (
                <div
                  key={entry.id}
                  className="px-5 py-4 transition hover:bg-[#171C28]/40"
                >
                  <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <ActionBadge action={entry.action} />
                        <span className="rounded bg-[#0B0D12] border border-[#1F2633] px-2 py-0.5 font-mono text-[11px] text-slate-300">
                          actor: {entry.actor}
                        </span>
                        {entry.leadEmail ? (
                          <Link
                            href={`/leads?q=${encodeURIComponent(entry.leadEmail)}`}
                            className="font-mono text-xs text-indigo-300 hover:text-indigo-200 hover:underline"
                          >
                            {entry.leadEmail}
                          </Link>
                        ) : null}
                        {entry.leadId && !entry.leadEmail ? (
                          <Link
                            href={`/leads?q=${encodeURIComponent(entry.leadId)}`}
                            className="font-mono text-xs text-slate-400 hover:text-indigo-300"
                          >
                            lead:{entry.leadId}
                          </Link>
                        ) : null}
                      </div>

                      <p className="text-sm text-slate-200">{entry.summary}</p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {hasDiff ? (
                        <button
                          type="button"
                          onClick={() => toggleExpand(entry.id)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#1F2633] bg-[#0B0D12] px-2.5 py-1 font-mono text-[11px] text-indigo-300 hover:border-indigo-500/40 hover:text-indigo-200 cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                          {Object.keys(entry.diff!).length} diff
                          {Object.keys(entry.diff!).length === 1 ? "" : "s"}
                        </button>
                      ) : (
                        <span className="font-mono text-[11px] text-slate-600">
                          no diff
                        </span>
                      )}

                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {formatTimestamp(entry.createdAt)}
                      </span>
                    </div>
                  </div>

                  {hasDiff && isExpanded ? (
                    <div className="mt-3 rounded-lg border border-[#1F2633] bg-[#0B0D12] overflow-hidden">
                      <div className="border-b border-[#1F2633] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                        Before / After Field Diff
                      </div>
                      <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-slate-200">
                        {JSON.stringify(entry.diff, null, 2)}
                      </pre>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </div>
    </AppShell>
  );
}
