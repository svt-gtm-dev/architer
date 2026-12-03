"use client";

import React from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  HelpCircle,
  Lock,
  Rocket,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import type {
  CrmTarget,
  EmailStatus,
  FreshnessState,
  LeadStatus,
} from "@/types/architer";

function formatDaysAgo(isoDate?: string): string | null {
  if (!isoDate) return null;
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return null;
  const diffDays = Math.max(0, Math.floor((Date.now() - ts) / 86_400_000));
  if (diffDays === 0) return "today";
  return `${diffDays}d ago`;
}

export function LeadStatusBadge({
  status,
  size = "sm",
}: {
  status: LeadStatus;
  size?: "xs" | "sm";
}) {
  const styles: Record<
    LeadStatus,
    { label: string; classes: string; icon: React.ReactNode }
  > = {
    crm_ready: {
      label: "CRM Ready",
      classes:
        "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
      icon: <CheckCircle2 className="h-3 w-3 text-emerald-400" />,
    },
    promoted: {
      label: "Promoted",
      classes: "border-indigo-500/35 bg-indigo-500/15 text-indigo-300",
      icon: <Rocket className="h-3 w-3 text-indigo-400" />,
    },
    quarantined: {
      label: "Quarantined",
      classes: "border-amber-500/35 bg-amber-500/10 text-amber-300",
      icon: <ShieldAlert className="h-3 w-3 text-amber-400" />,
    },
    stale: {
      label: "Stale / Decay",
      classes: "border-rose-500/30 bg-rose-500/10 text-rose-300",
      icon: <Clock className="h-3 w-3 text-rose-400" />,
    },
    suppressed: {
      label: "Suppressed",
      classes: "border-rose-500/40 bg-rose-950/50 text-rose-300",
      icon: <Ban className="h-3 w-3 text-rose-400" />,
    },
    staged: {
      label: "Staged",
      classes: "border-slate-600/50 bg-slate-800/70 text-slate-300",
      icon: <Sparkles className="h-3 w-3 text-slate-400" />,
    },
  };

  const cfg = styles[status] ?? styles.staged;
  const pad = size === "xs" ? "px-1.5 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${pad} ${cfg.classes}`}
    >
      {cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
}

export function EmailStatusBadge({
  status,
  size = "sm",
}: {
  status: EmailStatus;
  size?: "xs" | "sm";
}) {
  const styles: Record<
    EmailStatus,
    { label: string; classes: string; icon: React.ReactNode }
  > = {
    verified: {
      label: "Verified",
      classes: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
      icon: <CheckCircle2 className="h-3 w-3 text-emerald-400" />,
    },
    catch_all: {
      label: "Catch-All",
      classes: "border-amber-500/30 bg-amber-500/10 text-amber-300",
      icon: <AlertTriangle className="h-3 w-3 text-amber-400" />,
    },
    invalid: {
      label: "Invalid",
      classes: "border-rose-500/35 bg-rose-500/10 text-rose-300",
      icon: <XCircle className="h-3 w-3 text-rose-400" />,
    },
    unverified: {
      label: "Unverified",
      classes: "border-slate-600/50 bg-slate-800/70 text-slate-300",
      icon: <HelpCircle className="h-3 w-3 text-slate-400" />,
    },
  };

  const cfg = styles[status] ?? styles.unverified;
  const pad = size === "xs" ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-0.5 text-xs";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border font-medium whitespace-nowrap ${pad} ${cfg.classes}`}
    >
      {cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
}

export function FreshnessBadge({
  state,
  lastVerifiedAt,
  size = "sm",
}: {
  state: FreshnessState;
  lastVerifiedAt?: string;
  size?: "xs" | "sm";
}) {
  const rel = formatDaysAgo(lastVerifiedAt);
  const styles: Record<
    FreshnessState,
    { label: string; classes: string; dot: string }
  > = {
    fresh: {
      label: "Fresh",
      classes: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
      dot: "bg-emerald-400",
    },
    aging: {
      label: "Aging",
      classes: "border-amber-500/30 bg-amber-500/10 text-amber-300",
      dot: "bg-amber-400",
    },
    stale: {
      label: "Stale",
      classes: "border-rose-500/30 bg-rose-500/10 text-rose-300",
      dot: "bg-rose-400",
    },
  };

  const cfg = styles[state] ?? styles.fresh;
  const pad = size === "xs" ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-0.5 text-xs";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-medium whitespace-nowrap ${pad} ${cfg.classes}`}
      title={lastVerifiedAt ? `Last verified: ${lastVerifiedAt}` : undefined}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      <span>{cfg.label}</span>
      {rel ? (
        <span className="font-mono text-[10px] opacity-80">{rel}</span>
      ) : null}
    </span>
  );
}

export function PhoneScoreMeter({
  score,
  showLabel = true,
  compact = false,
  locked = false,
}: {
  score: number;
  showLabel?: boolean;
  compact?: boolean;
  locked?: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const barColor =
    clamped >= 75
      ? "bg-emerald-500"
      : clamped >= 50
        ? "bg-amber-500"
        : "bg-rose-500";
  const textColor =
    clamped >= 75
      ? "text-emerald-300"
      : clamped >= 50
        ? "text-amber-300"
        : "text-rose-300";

  return (
    <div className={`flex items-center gap-2 ${compact ? "w-24" : "w-32"}`}>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#1F2633]">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      {showLabel ? (
        <span
          className={`inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums ${textColor}`}
        >
          {clamped}
          {locked ? (
            <Lock className="h-3 w-3 text-indigo-400" aria-label="Human locked" />
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

export function ConfidenceBar({
  score,
  showLabel = true,
  label,
}: {
  score: number;
  showLabel?: boolean;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const barColor =
    clamped >= 75
      ? "bg-indigo-500"
      : clamped >= 50
        ? "bg-amber-500"
        : "bg-rose-500";
  const textColor =
    clamped >= 75
      ? "text-slate-100"
      : clamped >= 50
        ? "text-amber-300"
        : "text-rose-300";

  return (
    <div className="flex flex-col gap-1">
      {label ? (
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>{label}</span>
          <span className={`font-mono font-semibold tabular-nums ${textColor}`}>
            {clamped}%
          </span>
        </div>
      ) : null}
      <div className="flex items-center gap-2">
        <div className="h-1.5 w-20 flex-1 overflow-hidden rounded-full bg-[#1F2633]">
          <div
            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
            style={{ width: `${clamped}%` }}
          />
        </div>
        {showLabel && !label ? (
          <span className={`font-mono text-xs font-medium tabular-nums ${textColor}`}>
            {clamped}%
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function CrmTargetBadge({ target }: { target: CrmTarget }) {
  const map: Record<CrmTarget, { label: string; accent: string }> = {
    hubspot: {
      label: "HubSpot",
      accent: "border-orange-500/30 bg-orange-500/10 text-orange-300",
    },
    salesforce: {
      label: "Salesforce",
      accent: "border-sky-500/30 bg-sky-500/10 text-sky-300",
    },
    attio: {
      label: "Attio",
      accent: "border-indigo-500/35 bg-indigo-500/10 text-indigo-300",
    },
  };
  const cfg = map[target] ?? map.hubspot;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${cfg.accent}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {cfg.label}
    </span>
  );
}
