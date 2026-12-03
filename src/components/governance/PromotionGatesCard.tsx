"use client";

import type { CrmTarget, GovernanceRuleConfig } from "@/types/architer";
import { ShieldCheck, Sliders, Database, Mail, Phone, Clock, Sparkles } from "lucide-react";

interface PromotionGatesCardProps {
  rules: GovernanceRuleConfig;
  onChange: (next: GovernanceRuleConfig) => void;
}

const CRM_OPTIONS: Array<{
  value: CrmTarget;
  label: string;
  subtitle: string;
}> = [
  {
    value: "hubspot",
    label: "HubSpot",
    subtitle: "Contacts & Companies v3",
  },
  {
    value: "salesforce",
    label: "Salesforce",
    subtitle: "Lead / Contact sObject",
  },
  {
    value: "attio",
    label: "Attio",
    subtitle: "People & Workspaces API",
  },
];

interface ToggleConfig {
  key:
    | "requireVerifiedEmail"
    | "blockCatchAllEmails"
    | "blockSuppressedDomains"
    | "requireNormalizedTitle";
  label: string;
  description: string;
  severity: string;
}

const TOGGLES: ToggleConfig[] = [
  {
    key: "requireVerifiedEmail",
    label: "Require Verified Email",
    description:
      "Block leads with unverified or invalid email addresses from passing into crm_ready.",
    severity: "Blocker",
  },
  {
    key: "blockCatchAllEmails",
    label: "Block Catch-All Emails",
    description:
      "Quarantine catch_all domains instead of risking high bounce rates in outbound sequences.",
    severity: "Blocker",
  },
  {
    key: "blockSuppressedDomains",
    label: "Enforce Suppression Firewall",
    description:
      "Immediately suppress leads matching any customer, competitor, opt-out, or hard-bounce rule.",
    severity: "Hard Stop",
  },
  {
    key: "requireNormalizedTitle",
    label: "Require Normalized Title & Persona",
    description:
      "Hold leads without a classified seniority and department function in quarantine.",
    severity: "Blocker",
  },
];

export function PromotionGatesCard({ rules, onChange }: PromotionGatesCardProps) {
  const updateToggle = (
    key: ToggleConfig["key"],
    checked: boolean
  ) => {
    onChange({
      ...rules,
      [key]: checked,
    });
  };

  const updateNumber = (
    key:
      | "minPhoneScore"
      | "minConfidenceScore"
      | "maxFreshnessDays"
      | "agingThresholdDays",
    value: number
  ) => {
    onChange({
      ...rules,
      [key]: Number.isNaN(value) ? 0 : value,
    });
  };

  return (
    <section className="rounded-xl border border-[#1F2633] bg-[#12161F] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1F2633] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
            <ShieldCheck className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              CRM Promotion Gate Controls
            </h2>
            <p className="text-xs text-slate-400">
              Only leads passing every active gate become <code className="font-mono text-emerald-400">crm_ready</code> for SDR outreach and CRM sync.
            </p>
          </div>
        </div>
      </div>

      {/* Boolean Gate Toggles */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {TOGGLES.map((toggle) => {
          const active = rules[toggle.key];
          return (
            <button
              key={toggle.key}
              type="button"
              role="switch"
              aria-checked={active}
              onClick={() => updateToggle(toggle.key, !active)}
              className={`flex items-start justify-between gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                active
                  ? "border-indigo-500/40 bg-[#171C28]"
                  : "border-[#1F2633] bg-[#0B0D12]/60 hover:border-[#2C3547]"
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-slate-100">
                    {toggle.label}
                  </span>
                  <span className="rounded bg-[#1F2633] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-slate-300">
                    {toggle.severity}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-400">
                  {toggle.description}
                </p>
              </div>
              <span
                className={`mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  active ? "bg-indigo-500" : "bg-slate-700"
                }`}
              >
                <span
                  className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    active ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </span>
            </button>
          );
        })}
      </div>

      {/* Threshold Sliders & Numeric Inputs */}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <ThresholdSlider
          icon={<Phone className="h-4 w-4 text-emerald-400" />}
          label="Minimum Phone Carrier Score"
          unit="/ 100"
          min={0}
          max={100}
          step={1}
          value={rules.minPhoneScore}
          hint="Blocks low-confidence dials before SDRs waste call blocks."
          onChange={(val) => updateNumber("minPhoneScore", val)}
        />
        <ThresholdSlider
          icon={<Sparkles className="h-4 w-4 text-indigo-400" />}
          label="Minimum Composite Confidence"
          unit="/ 100"
          min={0}
          max={100}
          step={1}
          value={rules.minConfidenceScore}
          hint="Weighted score across email, phone, domain, and title provenance."
          onChange={(val) => updateNumber("minConfidenceScore", val)}
        />
        <ThresholdSlider
          icon={<Clock className="h-4 w-4 text-amber-400" />}
          label="Aging Warning Threshold"
          unit="days"
          min={7}
          max={180}
          step={1}
          value={rules.agingThresholdDays}
          hint="Marks verified leads as aging before full decay."
          onChange={(val) => updateNumber("agingThresholdDays", val)}
        />
        <ThresholdSlider
          icon={<Sliders className="h-4 w-4 text-rose-400" />}
          label="Max Freshness TTL (Decay to Stale)"
          unit="days"
          min={14}
          max={365}
          step={1}
          value={rules.maxFreshnessDays}
          hint="Leads older than this TTL automatically decay to stale."
          onChange={(val) => updateNumber("maxFreshnessDays", val)}
        />
      </div>

      {/* Target CRM Selector */}
      <div className="mt-6 border-t border-[#1F2633] pt-5">
        <div className="mb-3 flex items-center gap-2">
          <Database className="h-4 w-4 text-indigo-400" />
          <h3 className="text-sm font-medium text-slate-200">
            Destination CRM Target
          </h3>
          <span className="ml-auto flex items-center gap-1 text-xs text-slate-400">
            <Mail className="h-3.5 w-3.5" />
            Controls schema mapping on promotion
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {CRM_OPTIONS.map((crm) => {
            const selected = rules.targetCrm === crm.value;
            return (
              <button
                key={crm.value}
                type="button"
                onClick={() =>
                  onChange({
                    ...rules,
                    targetCrm: crm.value,
                  })
                }
                className={`rounded-lg border px-4 py-3 text-left transition-all ${
                  selected
                    ? "border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500/40"
                    : "border-[#1F2633] bg-[#0B0D12]/60 hover:border-[#2C3547]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-100">
                    {crm.label}
                  </span>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      selected ? "bg-indigo-400" : "bg-slate-700"
                    }`}
                  />
                </div>
                <p className="mt-1 font-mono text-[11px] text-slate-400">
                  {crm.subtitle}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

interface ThresholdSliderProps {
  icon: React.ReactNode;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  value: number;
  hint: string;
  onChange: (value: number) => void;
}

function ThresholdSlider({
  icon,
  label,
  unit,
  min,
  max,
  step,
  value,
  hint,
  onChange,
}: ThresholdSliderProps) {
  return (
    <div className="rounded-lg border border-[#1F2633] bg-[#0B0D12]/60 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
          {icon}
          <span>{label}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              const clamped = Math.max(min, Math.min(max, parsed));
              onChange(clamped);
            }}
            aria-label={label}
            className="w-16 rounded border border-[#2C3547] bg-[#12161F] px-2 py-1 text-right font-mono text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
          <span className="font-mono text-xs text-slate-400">{unit}</span>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#1F2633] accent-indigo-500"
      />
      <p className="mt-2 text-xs text-slate-400">{hint}</p>
    </div>
  );
}
