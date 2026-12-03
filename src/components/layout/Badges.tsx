"use client";

import React from "react";
import { Lock } from "lucide-react";
import type {
  CrmTarget,
  EmailStatus,
  FreshnessState,
  LeadStatus,
} from "@/types/architer";

function formatDaysAgoEs(isoDate?: string): string | null {
  if (!isoDate) return null;
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return null;
  const diffDays = Math.max(0, Math.floor((Date.now() - ts) / 86_400_000));
  if (diffDays === 0) return "hoy";
  return `hace ${diffDays}d`;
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
    { label: string; dot: string; text: string }
  > = {
    crm_ready: {
      label: "Listo CRM",
      dot: "bg-emerald-400",
      text: "text-emerald-300",
    },
    promoted: {
      label: "Promovido",
      dot: "bg-indigo-400",
      text: "text-indigo-300",
    },
    quarantined: {
      label: "Cuarentena",
      dot: "bg-amber-400",
      text: "text-amber-300",
    },
    stale: {
      label: "Obsoleto",
      dot: "bg-rose-400",
      text: "text-rose-300",
    },
    suppressed: {
      label: "Suprimido",
      dot: "bg-rose-500",
      text: "text-rose-300",
    },
    staged: {
      label: "En Staging",
      dot: "bg-slate-400",
      text: "text-slate-300",
    },
  };

  const cfg = styles[status] ?? styles.staged;
  const textSize = size === "xs" ? "text-[11px]" : "text-xs";

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${textSize} ${cfg.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${cfg.dot}`} />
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
    { label: string; dot: string; text: string }
  > = {
    verified: {
      label: "Verificado",
      dot: "bg-emerald-400",
      text: "text-emerald-300",
    },
    catch_all: {
      label: "Catch-All",
      dot: "bg-amber-400",
      text: "text-amber-300",
    },
    invalid: {
      label: "Inválido",
      dot: "bg-rose-400",
      text: "text-rose-300",
    },
    unverified: {
      label: "Sin verificar",
      dot: "bg-slate-500",
      text: "text-slate-400",
    },
  };

  const cfg = styles[status] ?? styles.unverified;
  const textSize = size === "xs" ? "text-[11px]" : "text-xs";

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${textSize} ${cfg.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${cfg.dot}`} />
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
  const rel = formatDaysAgoEs(lastVerifiedAt);
  const styles: Record<
    FreshnessState,
    { label: string; dot: string; text: string }
  > = {
    fresh: {
      label: "Fresco",
      dot: "bg-emerald-400",
      text: "text-emerald-300",
    },
    aging: {
      label: "Envejeciendo",
      dot: "bg-amber-400",
      text: "text-amber-300",
    },
    stale: {
      label: "Vencido",
      dot: "bg-rose-400",
      text: "text-rose-300",
    },
  };

  const cfg = styles[state] ?? styles.fresh;
  const textSize = size === "xs" ? "text-[11px]" : "text-xs";

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${textSize} ${cfg.text}`}
      title={lastVerifiedAt ? `Última verificación: ${lastVerifiedAt}` : undefined}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${cfg.dot}`} />
      <span>{cfg.label}</span>
      {rel ? (
        <span className="font-mono text-[10px] text-slate-500">{rel}</span>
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
    <div className={`flex items-center gap-2 ${compact ? "w-20" : "w-28"}`}>
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#1C212E]">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      {showLabel ? (
        <span
          className={`inline-flex items-center gap-1 font-mono text-xs font-medium tabular-nums ${textColor}`}
        >
          {clamped}
          {locked ? (
            <Lock
              className="h-3 w-3 text-[#6366F1]"
              aria-label="Bloqueado por humano"
            />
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
      ? "bg-[#6366F1]"
      : clamped >= 50
        ? "bg-amber-500"
        : "bg-rose-500";
  const textColor =
    clamped >= 75
      ? "text-slate-200"
      : clamped >= 50
        ? "text-amber-300"
        : "text-rose-300";

  return (
    <div className="flex flex-col gap-1">
      {label ? (
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>{label}</span>
          <span className={`font-mono font-medium tabular-nums ${textColor}`}>
            {clamped}%
          </span>
        </div>
      ) : null}
      <div className="flex items-center gap-2">
        <div className="h-1 w-16 flex-1 overflow-hidden rounded-full bg-[#1C212E]">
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

export const CRM_LABELS: Record<CrmTarget, { label: string; dot: string; text: string }> = {
  hubspot: {
    label: "HubSpot",
    dot: "bg-orange-400",
    text: "text-orange-300",
  },
  salesforce: {
    label: "Salesforce",
    dot: "bg-sky-400",
    text: "text-sky-300",
  },
  pipedrive: {
    label: "Pipedrive",
    dot: "bg-emerald-400",
    text: "text-emerald-300",
  },
  attio: {
    label: "Attio",
    dot: "bg-indigo-400",
    text: "text-indigo-300",
  },
  zoho: {
    label: "Zoho",
    dot: "bg-rose-400",
    text: "text-rose-300",
  },
};

export function CrmTargetBadge({ target }: { target: CrmTarget }) {
  const cfg = CRM_LABELS[target] ?? CRM_LABELS.hubspot;
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium whitespace-nowrap ${cfg.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      <span>{cfg.label}</span>
    </span>
  );
}

const PLATFORM_NAMES: Record<string, string> = {
  clay: "Clay",
  enigma: "Enigma",
  cargo: "Cargo",
  persana: "Persana AI",
  apollo: "Apollo",
  lusha: "Lusha",
  lemlist: "Lemlist",
  instantly: "Instantly",
  smartlead: "Smartlead",
  amplemarket: "Amplemarket",
  heyreach: "HeyReach",
  common_room: "Common Room",
  trigify: "Trigify",
  rb2b: "RB2B",
};

export function formatPlatformLabel(platform?: string | null): string {
  if (!platform) return "Webhook";
  const key = platform.toLowerCase();
  return PLATFORM_NAMES[key] ?? platform;
}
