"use client";

import { useState } from "react";
import type { SdrFlagType, StagedLead } from "@/types/architer";
import {
  ConfidenceBar,
  EmailStatusBadge,
  FreshnessBadge,
  LeadStatusBadge,
  PhoneScoreMeter,
} from "@/components/layout/Badges";
import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  Flame,
  Lock,
  Mail,
  Phone,
  PhoneOff,
  Sparkles,
  UserMinus,
  UserX,
  Loader2,
} from "lucide-react";

export interface FeedbackSubmission {
  leadId: string;
  flagType: SdrFlagType;
  note: string;
  newPhone?: string;
}

interface SdrLeadCardProps {
  lead: StagedLead;
  onSubmitFeedback: (input: FeedbackSubmission) => Promise<void>;
  submittingFlag: SdrFlagType | null;
}

const SENIORITY_LABELS: Record<StagedLead["seniority"], string> = {
  c_level: "C-Level",
  vp: "VP",
  director: "Director / Head",
  manager: "Manager",
  ic: "IC",
  unknown: "Unclassified",
};

const DEPARTMENT_LABELS: Record<StagedLead["department"], string> = {
  revenue_gtm: "Revenue / GTM",
  engineering: "Engineering",
  product: "Product",
  marketing: "Marketing",
  operations: "Operations",
  finance: "Finance",
  executive: "Executive",
  other: "Other",
};

function getDaysAgoText(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "Verified recently";
  const days = Math.max(0, Math.floor((Date.now() - ts) / 86_400_000));
  if (days === 0) return "Verified 0d ago (Today)";
  return `Verified ${days}d ago`;
}

export function SdrLeadCard({
  lead,
  onSubmitFeedback,
  submittingFlag,
}: SdrLeadCardProps) {
  const [copiedField, setCopiedField] = useState<"email" | "phone" | null>(null);
  const [lockOpen, setLockOpen] = useState(false);
  const [newPhone, setNewPhone] = useState(lead.phone ?? "");
  const [lockNote, setLockNote] = useState(
    "Verified direct dial connected on live SDR call"
  );

  const phoneLocked = Boolean(lead.fieldProvenance?.phone?.lockedByHuman);
  const phoneSource = lead.fieldProvenance?.phone?.source ?? "enrichment";
  const emailSource = lead.fieldProvenance?.email?.source ?? "enrichment";
  const verifiedAgoText = getDaysAgoText(lead.lastVerifiedAt);
  const isBusy = submittingFlag !== null;

  const copyValue = async (val: string | null, field: "email" | "phone") => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1500);
    } catch {
      // Clipboard might be restricted in headless contexts
    }
  };

  const handleQuickFlag = (flagType: Exclude<SdrFlagType, "verified_direct_dial">, defaultNote: string) => {
    void onSubmitFeedback({
      leadId: lead.id,
      flagType,
      note: defaultNote,
    });
  };

  const handleLockConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    void onSubmitFeedback({
      leadId: lead.id,
      flagType: "verified_direct_dial",
      note: lockNote.trim() || "Human-verified direct dial locked by SDR",
      newPhone: newPhone.trim() || undefined,
    }).then(() => {
      setLockOpen(false);
    });
  };

  return (
    <article className="rounded-xl border border-[#1F2633] bg-[#12161F] p-5 transition-colors hover:border-[#2C3547]">
      {/* Top Identity & Status Row */}
      <div className="flex flex-col gap-3 border-b border-[#1F2633] pb-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-base font-semibold text-slate-100">
              {lead.fullName}
            </h3>
            <LeadStatusBadge status={lead.status} />
            <FreshnessBadge
              state={lead.freshnessState}
              lastVerifiedAt={lead.lastVerifiedAt}
            />
            <span className="rounded-md border border-[#2C3547] bg-[#0B0D12] px-2 py-0.5 font-mono text-[11px] text-slate-300">
              {verifiedAgoText}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
            <span className="font-medium text-slate-100">
              {lead.normalizedTitle ?? lead.jobTitle}
            </span>
            {lead.normalizedTitle && lead.normalizedTitle !== lead.jobTitle ? (
              <span className="font-mono text-[11px] text-slate-500">
                (raw: {lead.jobTitle})
              </span>
            ) : null}
            <span className="text-slate-600">•</span>
            <span className="inline-flex items-center gap-1 rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-300">
              {SENIORITY_LABELS[lead.seniority]}
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-[#2C3547] bg-[#171C28] px-2 py-0.5 text-[11px] font-medium text-slate-300">
              {DEPARTMENT_LABELS[lead.department]}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 text-slate-200">
              <Building2 className="h-3.5 w-3.5 text-slate-400" />
              {lead.companyName}
            </span>
            {lead.companyDomain ? (
              <span className="font-mono text-slate-400">
                {lead.companyDomain}
              </span>
            ) : null}
            {lead.linkedinUrl ? (
              <a
                href={lead.linkedinUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300"
              >
                LinkedIn
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
          </div>
        </div>

        <div className="w-full max-w-[180px] shrink-0">
          <ConfidenceBar
            score={lead.confidenceScore}
            label="Lead Readiness Score"
          />
        </div>
      </div>

      {/* Contact Channels & Pre-Dial Readiness */}
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {/* Email Block */}
        <div className="rounded-lg border border-[#1F2633] bg-[#0B0D12]/70 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              <Mail className="h-3.5 w-3.5 text-indigo-400" />
              Email Deliverability
            </span>
            <EmailStatusBadge status={lead.emailStatus} size="xs" />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="truncate font-mono text-sm text-slate-100">
              {lead.email ?? "No email on record"}
            </span>
            {lead.email ? (
              <button
                type="button"
                onClick={() => copyValue(lead.email, "email")}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-[#2C3547] bg-[#12161F] px-2 py-1 text-[11px] text-slate-300 hover:text-white"
              >
                {copiedField === "email" ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>
            ) : null}
          </div>
          <div className="mt-1.5 font-mono text-[11px] text-slate-500">
            Source: {emailSource}
          </div>
        </div>

        {/* Phone Block */}
        <div className="rounded-lg border border-[#1F2633] bg-[#0B0D12]/70 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              <Phone className="h-3.5 w-3.5 text-emerald-400" />
              Dial Confidence Before Calling
            </span>
            <PhoneScoreMeter
              score={lead.phoneScore}
              locked={phoneLocked}
              compact
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="truncate font-mono text-sm text-slate-100">
                {lead.phone ?? "No direct dial"}
              </span>
              {phoneLocked ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-indigo-500/35 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                  <Lock className="h-2.5 w-2.5" />
                  Human-Locked
                </span>
              ) : null}
            </div>
            {lead.phone ? (
              <button
                type="button"
                onClick={() => copyValue(lead.phone, "phone")}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-[#2C3547] bg-[#12161F] px-2 py-1 text-[11px] text-slate-300 hover:text-white"
              >
                {copiedField === "phone" ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>
            ) : null}
          </div>
          <div className="mt-1.5 font-mono text-[11px] text-slate-500">
            Source: {phoneSource}
            {phoneLocked && lead.fieldProvenance?.phone?.lockedBy
              ? ` • Locked by ${lead.fieldProvenance.phone.lockedBy}`
              : ""}
          </div>
        </div>
      </div>

      {/* Signal / Why Reach Out Now Callout */}
      {lead.signalReason ? (
        <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-indigo-500/25 bg-indigo-500/10 px-3.5 py-2.5">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
          <div className="text-xs leading-relaxed text-indigo-100">
            <span className="font-semibold uppercase tracking-wider text-indigo-300">
              Why Reach Out Now:{" "}
            </span>
            {lead.signalReason}
          </div>
        </div>
      ) : null}

      {/* 1-Click SDR Feedback Loop */}
      <div className="mt-4 border-t border-[#1F2633] pt-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            1-Click SDR Feedback Loop
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <FeedbackButton
              icon={<UserMinus className="h-3.5 w-3.5 text-amber-400" />}
              label="Left Company"
              loading={submittingFlag === "left_company"}
              disabled={isBusy}
              onClick={() =>
                handleQuickFlag(
                  "left_company",
                  "SDR verified prospect left company — trigger re-enrichment"
                )
              }
            />
            <FeedbackButton
              icon={<PhoneOff className="h-3.5 w-3.5 text-rose-400" />}
              label="Dead Number"
              loading={submittingFlag === "dead_number"}
              disabled={isBusy}
              onClick={() =>
                handleQuickFlag(
                  "dead_number",
                  "Disconnected or wrong direct dial reported on call"
                )
              }
            />
            <FeedbackButton
              icon={<Flame className="h-3.5 w-3.5 text-rose-400" />}
              label="Existing Customer"
              loading={submittingFlag === "existing_customer"}
              disabled={isBusy}
              onClick={() =>
                handleQuickFlag(
                  "existing_customer",
                  "Prospect is already an active customer — add domain to Suppression Firewall"
                )
              }
            />
            <FeedbackButton
              icon={<UserX className="h-3.5 w-3.5 text-amber-400" />}
              label="Wrong ICP"
              loading={submittingFlag === "wrong_icp"}
              disabled={isBusy}
              onClick={() =>
                handleQuickFlag(
                  "wrong_icp",
                  "Outside target ICP buying committee"
                )
              }
            />
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setNewPhone(lead.phone ?? "");
                setLockOpen((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                lockOpen
                  ? "border-emerald-500 bg-emerald-500/20 text-emerald-200"
                  : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              Lock Direct Dial
            </button>
          </div>
        </div>

        {/* Inline Lock Direct Dial Form */}
        {lockOpen ? (
          <form
            onSubmit={handleLockConfirm}
            className="mt-3 grid gap-2.5 rounded-lg border border-emerald-500/30 bg-[#0B0D12] p-3 sm:grid-cols-12"
          >
            <div className="sm:col-span-4">
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Verified Direct Dial
              </label>
              <input
                type="text"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="+1-415-555-0142"
                className="w-full rounded-md border border-[#2C3547] bg-[#12161F] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Verification Note
              </label>
              <input
                type="text"
                value={lockNote}
                onChange={(e) => setLockNote(e.target.value)}
                className="w-full rounded-md border border-[#2C3547] bg-[#12161F] px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3 flex items-end gap-2">
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex h-[30px] flex-1 items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {submittingFlag === "verified_direct_dial" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                Save & Lock
              </button>
              <button
                type="button"
                onClick={() => setLockOpen(false)}
                className="h-[30px] rounded-md border border-[#2C3547] px-2.5 text-xs text-slate-400 hover:text-slate-200"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </article>
  );
}

function FeedbackButton({
  icon,
  label,
  loading,
  disabled,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  loading: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3547] bg-[#0B0D12] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-[#171C28] disabled:opacity-50"
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : icon}
      <span>{label}</span>
    </button>
  );
}
