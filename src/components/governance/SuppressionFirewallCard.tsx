"use client";

import { useState } from "react";
import type {
  SuppressionEntry,
  SuppressionMatchType,
  SuppressionReason,
} from "@/types/architer";
import { Flame, Plus, Trash2, Search, ShieldAlert } from "lucide-react";

interface SuppressionFirewallCardProps {
  entries: SuppressionEntry[];
  onAdd: (input: {
    matchType: SuppressionMatchType;
    matchValue: string;
    reason: SuppressionReason;
    source: string;
  }) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}

const REASON_META: Record<
  SuppressionReason,
  { label: string; badgeClass: string }
> = {
  existing_customer: {
    label: "Existing Customer",
    badgeClass: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  },
  opt_out: {
    label: "Opt-Out / DNC",
    badgeClass: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  },
  competitor: {
    label: "Competitor",
    badgeClass: "border-indigo-500/30 bg-indigo-500/10 text-indigo-300",
  },
  hard_bounce: {
    label: "Hard Bounce",
    badgeClass: "border-slate-500/30 bg-slate-500/10 text-slate-300",
  },
};

export function SuppressionFirewallCard({
  entries,
  onAdd,
  onRemove,
}: SuppressionFirewallCardProps) {
  const [matchType, setMatchType] = useState<SuppressionMatchType>("domain");
  const [matchValue, setMatchValue] = useState("");
  const [reason, setReason] = useState<SuppressionReason>("existing_customer");
  const [source, setSource] = useState("manual_firewall");
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const filteredEntries = entries.filter((entry) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      entry.matchValue.toLowerCase().includes(q) ||
      entry.reason.toLowerCase().includes(q) ||
      entry.source.toLowerCase().includes(q)
    );
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleaned = matchValue.trim().toLowerCase();
    if (!cleaned) {
      setFormError(
        matchType === "domain"
          ? "Enter a domain like acme-customer.io"
          : "Enter an email like alex@company.com"
      );
      return;
    }
    if (matchType === "email" && !cleaned.includes("@")) {
      setFormError("Email suppression rule must include '@'.");
      return;
    }

    setSubmitting(true);
    try {
      await onAdd({
        matchType,
        matchValue: cleaned,
        reason,
        source: source.trim() || "manual_firewall",
      });
      setMatchValue("");
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to add suppression rule"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setRemovingId(id);
    try {
      await onRemove(id);
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <section className="rounded-xl border border-[#1F2633] bg-[#12161F] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1F2633] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-400">
            <Flame className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Suppression & Customer Firewall
            </h2>
            <p className="text-xs text-slate-400">
              Prevents existing customers, opt-outs, competitors, and hard bounces from ever reaching CRM or AI SDRs.
            </p>
          </div>
        </div>
        <span className="rounded-full border border-[#2C3547] bg-[#0B0D12] px-2.5 py-1 font-mono text-xs text-slate-300">
          {entries.length} active {entries.length === 1 ? "rule" : "rules"}
        </span>
      </div>

      {/* Add Rule Form */}
      <form
        onSubmit={handleSubmit}
        className="mt-4 grid gap-3 rounded-lg border border-[#1F2633] bg-[#0B0D12]/70 p-3.5 md:grid-cols-12"
      >
        <div className="md:col-span-2">
          <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Match Type
          </label>
          <select
            value={matchType}
            onChange={(e) =>
              setMatchType(e.target.value as SuppressionMatchType)
            }
            className="w-full rounded-lg border border-[#2C3547] bg-[#12161F] px-2.5 py-2 font-mono text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
          >
            <option value="domain">domain</option>
            <option value="email">email</option>
          </select>
        </div>

        <div className="md:col-span-4">
          <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-400">
            {matchType === "domain" ? "Company Domain" : "Email Address"}
          </label>
          <input
            type="text"
            value={matchValue}
            onChange={(e) => setMatchValue(e.target.value)}
            placeholder={
              matchType === "domain" ? "acme-customer.io" : "vip@customer.io"
            }
            className="w-full rounded-lg border border-[#2C3547] bg-[#12161F] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="md:col-span-3">
          <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Reason
          </label>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value as SuppressionReason)}
            className="w-full rounded-lg border border-[#2C3547] bg-[#12161F] px-2.5 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
          >
            <option value="existing_customer">Existing Customer</option>
            <option value="opt_out">Opt-Out / DNC</option>
            <option value="competitor">Competitor</option>
            <option value="hard_bounce">Hard Bounce</option>
          </select>
        </div>

        <div className="md:col-span-3 flex items-end gap-2">
          <div className="flex-1">
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Source
            </label>
            <input
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full rounded-lg border border-[#2C3547] bg-[#12161F] px-2.5 py-2 font-mono text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-rose-500 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {submitting ? "Adding..." : "Block"}
          </button>
        </div>

        {formError && (
          <div className="md:col-span-12 flex items-center gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            {formError}
          </div>
        )}
      </form>

      {/* Filter */}
      <div className="mt-4 flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter blocked domains or emails..."
            className="w-full rounded-lg border border-[#1F2633] bg-[#0B0D12] py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Rules Table */}
      <div className="mt-3 overflow-x-auto">
        {filteredEntries.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#2C3547] py-8 text-center text-xs text-slate-400">
            No suppression rules match your filter.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#1F2633] text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-3 font-medium">Type</th>
                <th className="py-2 pr-3 font-medium">Pattern</th>
                <th className="py-2 pr-3 font-medium">Reason</th>
                <th className="py-2 pr-3 font-medium">Source</th>
                <th className="py-2 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2633]">
              {filteredEntries.map((entry) => {
                const meta = REASON_META[entry.reason];
                return (
                  <tr key={entry.id} className="hover:bg-[#171C28]/50">
                    <td className="py-2.5 pr-3">
                      <span className="rounded border border-[#2C3547] bg-[#0B0D12] px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-300">
                        {entry.matchType}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-100">
                      {entry.matchValue}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-400">
                      {entry.source}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(entry.id)}
                        disabled={removingId === entry.id}
                        className="inline-flex items-center gap-1 rounded border border-[#2C3547] bg-[#0B0D12] px-2 py-1 text-[11px] text-slate-300 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        {removingId === entry.id ? "Removing..." : "Remove"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
