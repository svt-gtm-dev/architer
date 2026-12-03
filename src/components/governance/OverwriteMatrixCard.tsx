"use client";

import type { GovernanceRuleConfig, OverwritePolicy } from "@/types/architer";
import { Lock, GitCompare } from "lucide-react";

interface OverwriteMatrixCardProps {
  rules: GovernanceRuleConfig;
  onChange: (next: GovernanceRuleConfig) => void;
}

const GOVERNED_FIELDS: Array<{
  field: string;
  label: string;
  description: string;
}> = [
  {
    field: "email",
    label: "Work Email",
    description: "Primary deduplication key and outbound deliverability anchor",
  },
  {
    field: "phone",
    label: "Direct Dial / Phone",
    description: "High-value SDR dial field often verified manually on calls",
  },
  {
    field: "jobTitle",
    label: "Job Title",
    description: "Raw and normalized title driving persona routing",
  },
  {
    field: "linkedinUrl",
    label: "LinkedIn URL",
    description: "Canonical profile URL for enrichment waterfall lookups",
  },
  {
    field: "companyDomain",
    label: "Company Domain",
    description: "Normalized root domain matched against Suppression Firewall",
  },
];

const POLICY_OPTIONS: Array<{
  value: OverwritePolicy;
  label: string;
  badgeColor: string;
  summary: string;
}> = [
  {
    value: "protect_human_verified",
    label: "Protect Human-Verified",
    badgeColor: "text-emerald-400",
    summary:
      "Blocks automated waterfall updates whenever a field is human-locked; falls back to confidence + non-blank rules otherwise.",
  },
  {
    value: "never_overwrite_blank",
    label: "Never Overwrite w/ Blank",
    badgeColor: "text-amber-400",
    summary:
      "Preserves existing non-empty values unless incoming enrichment is non-blank and strictly better.",
  },
  {
    value: "highest_confidence",
    label: "Highest Confidence Wins",
    badgeColor: "text-indigo-400",
    summary:
      "Accepts incoming value only when incoming field confidence exceeds existing provenance confidence.",
  },
  {
    value: "source_priority",
    label: "Source Priority Order",
    badgeColor: "text-sky-400",
    summary:
      "Resolves conflicts using deterministic provider authority ranking (SDR manual > Clay > Apollo > CSV).",
  },
];

export function OverwriteMatrixCard({ rules, onChange }: OverwriteMatrixCardProps) {
  const handlePolicyChange = (field: string, policy: OverwritePolicy) => {
    onChange({
      ...rules,
      fieldPolicies: {
        ...rules.fieldPolicies,
        [field]: policy,
      },
    });
  };

  return (
    <section className="rounded-xl border border-[#1F2633] bg-[#12161F] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1F2633] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
            <GitCompare className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Field Overwrite Matrix
            </h2>
            <p className="text-xs text-slate-400">
              Diff-level write governance preventing bad third-party waterfalls from clobbering verified data.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
          <Lock className="h-3.5 w-3.5" />
          Human locks enforced globally
        </span>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[#1F2633] text-xs uppercase tracking-wider text-slate-400">
              <th className="py-2.5 pr-4 font-medium">Field</th>
              <th className="py-2.5 pr-4 font-medium">Purpose</th>
              <th className="py-2.5 font-medium text-right">Overwrite Policy</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1F2633]">
            {GOVERNED_FIELDS.map((item) => {
              const currentPolicy =
                rules.fieldPolicies?.[item.field] ?? "protect_human_verified";
              return (
                <tr key={item.field} className="hover:bg-[#171C28]/50">
                  <td className="py-3 pr-4 align-middle">
                    <div className="font-medium text-slate-100">
                      {item.label}
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">
                      {item.field}
                    </div>
                  </td>
                  <td className="py-3 pr-4 align-middle text-xs text-slate-400">
                    {item.description}
                  </td>
                  <td className="py-3 align-middle text-right">
                    <select
                      aria-label={`Overwrite policy for ${item.field}`}
                      value={currentPolicy}
                      onChange={(e) =>
                        handlePolicyChange(
                          item.field,
                          e.target.value as OverwritePolicy
                        )
                      }
                      className="rounded-lg border border-[#2C3547] bg-[#0B0D12] px-3 py-1.5 font-mono text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                    >
                      {POLICY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Policy Legend */}
      <div className="mt-4 grid gap-2.5 border-t border-[#1F2633] pt-4 sm:grid-cols-2">
        {POLICY_OPTIONS.map((opt) => (
          <div
            key={opt.value}
            className="rounded-lg border border-[#1F2633] bg-[#0B0D12]/60 p-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-semibold ${opt.badgeColor}`}>
                {opt.label}
              </span>
              <code className="font-mono text-[10px] text-slate-500">
                {opt.value}
              </code>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              {opt.summary}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
