"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Lock,
  LockOpen,
  Rocket,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import type {
  AuditLogEntry,
  CrmSyncBundle,
  CrmTarget,
  EnrichmentAttemptOutcome,
  GateCheckResult,
  SdrFeedback,
  StagedLead,
} from "@/types/architer";
import {
  ConfidenceBar,
  CRM_LABELS,
  CrmTargetBadge,
  EmailStatusBadge,
  formatPlatformLabel,
  FreshnessBadge,
  LeadStatusBadge,
  PhoneScoreMeter,
} from "@/components/layout/Badges";

interface LeadDetailResponse {
  lead: StagedLead;
  auditLogs: AuditLogEntry[];
  feedback: SdrFeedback[];
  targetCrm: CrmTarget;
  crmBundle?: CrmSyncBundle;
}

interface PromoteSuccessResponse {
  lead: StagedLead;
  crmPayload: Record<string, unknown>;
  crmBundle?: CrmSyncBundle;
  targetCrm: CrmTarget;
  auditEntry: AuditLogEntry;
}

interface PromoteErrorResponse {
  error: string;
  gateResults?: GateCheckResult[];
}

type DrawerTab = "perfil" | "senales" | "crm";

interface LeadDrawerProps {
  leadId: string | null;
  initialLead?: StagedLead | null;
  onClose: () => void;
  onLeadUpdated?: (lead: StagedLead) => void;
}

const CRM_OPTIONS: CrmTarget[] = [
  "hubspot",
  "salesforce",
  "pipedrive",
  "attio",
  "zoho",
];

const FIELD_LABELS_ES: Record<string, string> = {
  firstName: "Nombre",
  lastName: "Apellido",
  fullName: "Nombre completo",
  email: "Email",
  phone: "Teléfono",
  jobTitle: "Cargo",
  normalizedTitle: "Cargo normalizado",
  companyName: "Empresa",
  companyDomain: "Dominio",
  linkedinUrl: "LinkedIn",
};

function AttemptOutcomePill({ outcome }: { outcome: EnrichmentAttemptOutcome }) {
  const map: Record<
    EnrichmentAttemptOutcome,
    { label: string; dot: string; text: string }
  > = {
    found: {
      label: "Encontrado",
      dot: "bg-emerald-400",
      text: "text-emerald-300",
    },
    not_found: {
      label: "Sin resultado",
      dot: "bg-amber-400",
      text: "text-amber-300",
    },
    skipped_cached: {
      label: "Omitido (caché)",
      dot: "bg-[#6366F1]",
      text: "text-indigo-300",
    },
    error: {
      label: "Error",
      dot: "bg-rose-400",
      text: "text-rose-300",
    },
  };
  const cfg = map[outcome] ?? map.not_found;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs ${cfg.text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      <span>{cfg.label}</span>
    </span>
  );
}

function formatDateEs(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-ES", {
    day: "2-digit",
    month: "short",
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
  const [activeTab, setActiveTab] = useState<DrawerTab>("perfil");
  const [detail, setDetail] = useState<LeadDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedCrm, setSelectedCrm] = useState<CrmTarget>("hubspot");
  const [promoting, setPromoting] = useState(false);
  const [promoteError, setPromoteError] = useState<PromoteErrorResponse | null>(
    null
  );
  const [promotedResult, setPromotedResult] =
    useState<PromoteSuccessResponse | null>(null);
  const [lockingField, setLockingField] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fetchDetail = useCallback(async (id: string, crm?: CrmTarget) => {
    setLoading(true);
    setError(null);
    try {
      const qs = crm ? `?crm=${encodeURIComponent(crm)}` : "";
      const res = await fetch(`/api/v1/leads/${encodeURIComponent(id)}${qs}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`Error al cargar detalle (${res.status})`);
      }
      const json: LeadDetailResponse = await res.json();
      setDetail(json);
      if (!crm) {
        setSelectedCrm(json.lead.crmTarget ?? json.targetCrm ?? "hubspot");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo cargar el lead"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!leadId) {
      setDetail(null);
      setPromoteError(null);
      setPromotedResult(null);
      setActionNotice(null);
      setActiveTab("perfil");
      return;
    }
    setPromoteError(null);
    setPromotedResult(null);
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
  const crmBundle = promotedResult?.crmBundle ?? detail?.crmBundle ?? null;

  const provenanceRows = useMemo(() => {
    if (!lead) return [];
    return Object.values(lead.fieldProvenance ?? {});
  }, [lead]);

  const skippedCredits = useMemo(() => {
    if (!lead) return 0;
    return lead.attempts
      .filter((a) => a.outcome === "skipped_cached")
      .reduce((acc, a) => acc + (a.creditsCost || 1), 0);
  }, [lead]);

  if (!leadId) return null;

  async function handleCrmChange(nextCrm: CrmTarget) {
    setSelectedCrm(nextCrm);
    setPromoteError(null);
    if (leadId) {
      await fetchDetail(leadId, nextCrm);
    }
  }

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
          error: data.error ?? `Promoción bloqueada (${res.status})`,
          gateResults: data.gateResults,
        });
        return;
      }
      const success = data as PromoteSuccessResponse;
      setPromotedResult(success);
      setActionNotice(
        `Lead promovido a ${CRM_LABELS[success.targetCrm]?.label ?? success.targetCrm}.`
      );
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              lead: success.lead,
              crmBundle: success.crmBundle ?? prev.crmBundle,
              auditLogs: [success.auditEntry, ...prev.auditLogs],
            }
          : null
      );
      onLeadUpdated?.(success.lead);
    } catch (err) {
      setPromoteError({
        error:
          err instanceof Error
            ? err.message
            : "Error al promover el lead al CRM",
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
            lockedBy: "revisor_gtm",
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "No se pudo actualizar el bloqueo");
      }
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              lead: data.lead,
              auditLogs: data.auditEntry
                ? [data.auditEntry, ...prev.auditLogs]
                : prev.auditLogs,
            }
          : null
      );
      setActionNotice(
        !currentLocked
          ? `Campo "${FIELD_LABELS_ES[field] ?? field}" protegido contra sobrescrituras.`
          : `Bloqueo removido de "${FIELD_LABELS_ES[field] ?? field}".`
      );
      onLeadUpdated?.(data.lead);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al cambiar bloqueo"
      );
    } finally {
      setLockingField(null);
    }
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Ignorar si falla clipboard
    }
  }

  const ai = lead?.aiContext;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
        onClick={onClose}
      />

      <aside
        role="dialog"
        aria-label={lead ? `Detalle de ${lead.fullName}` : "Detalle de lead"}
        className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[#1C212E] bg-[#090B10]"
      >
        {/* Cabecera */}
        <div className="border-b border-[#1C212E] px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-lg font-semibold text-slate-100 truncate">
                  {lead?.fullName ?? "Cargando..."}
                </h2>
                {lead ? <LeadStatusBadge status={lead.status} /> : null}
              </div>
              {lead ? (
                <p className="mt-1 text-xs text-slate-400">
                  {lead.normalizedTitle ?? lead.jobTitle} · {lead.companyName}
                  {lead.companyDomain ? (
                    <span className="font-mono text-slate-500">
                      {" "}
                      ({lead.companyDomain})
                    </span>
                  ) : null}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#1C212E] bg-[#11141C] p-1.5 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Cerrar panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {lead ? (
            <div className="mt-4 flex flex-wrap items-center gap-4 text-xs">
              <EmailStatusBadge status={lead.emailStatus} />
              <FreshnessBadge
                state={lead.freshnessState}
                lastVerifiedAt={lead.lastVerifiedAt}
              />
              <span className="text-slate-500">
                Origen:{" "}
                <span className="font-mono text-slate-300">
                  {formatPlatformLabel(lead.sourcePlatform)}
                </span>
              </span>
              <span className="text-slate-500">
                Confianza:{" "}
                <span className="font-mono text-slate-200">
                  {lead.confidenceScore}%
                </span>
              </span>
            </div>
          ) : null}

          {/* Pestañas del Drawer */}
          <div className="mt-5 flex items-center gap-1 rounded-lg border border-[#1C212E] bg-[#11141C] p-1">
            {[
              { id: "perfil" as const, label: "Perfil y Linaje" },
              { id: "senales" as const, label: "Señales y Nota IA" },
              { id: "crm" as const, label: "Payload CRM" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-[#6366F1] text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Cuerpo */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {error ? (
            <div className="rounded-xl border border-rose-500/35 bg-[#11141C] p-3.5 text-xs text-rose-300">
              {error}
            </div>
          ) : null}

          {actionNotice ? (
            <div className="rounded-xl border border-emerald-500/35 bg-[#11141C] p-3.5 text-xs text-emerald-300">
              {actionNotice}
            </div>
          ) : null}

          {promoteError ? (
            <div className="rounded-xl border border-rose-500/35 bg-[#11141C] p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-rose-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{promoteError.error}</span>
              </div>
              {promoteError.gateResults?.length ? (
                <ul className="space-y-1 pl-6 text-xs text-slate-400">
                  {promoteError.gateResults
                    .filter((g) => !g.passed)
                    .map((g) => (
                      <li key={g.ruleKey}>
                        <span className="text-slate-200">{g.label}:</span>{" "}
                        {g.reason}
                      </li>
                    ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {loading && !detail ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Cargando detalles del lead...
            </div>
          ) : null}

          {lead && activeTab === "perfil" ? (
            <div className="space-y-6">
              {/* Métricas clave */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#1C212E] bg-[#11141C] p-3.5">
                  <div className="text-[11px] text-slate-400">Email</div>
                  <div className="mt-1 font-mono text-xs text-slate-100 truncate">
                    {lead.email ?? "Sin email"}
                  </div>
                </div>
                <div className="rounded-xl border border-[#1C212E] bg-[#11141C] p-3.5">
                  <div className="text-[11px] text-slate-400">
                    Score teléfono
                  </div>
                  <div className="mt-1.5">
                    <PhoneScoreMeter
                      score={lead.phoneScore}
                      locked={Boolean(lead.fieldProvenance?.phone?.lockedByHuman)}
                    />
                  </div>
                </div>
                <div className="rounded-xl border border-[#1C212E] bg-[#11141C] p-3.5">
                  <div className="text-[11px] text-slate-400">
                    Confianza global
                  </div>
                  <div className="mt-1.5">
                    <ConfidenceBar score={lead.confidenceScore} />
                  </div>
                </div>
              </div>

              {/* Linaje por campo + Bloqueo humano */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Linaje por campo
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    Protege campos verificados contra sobrescrituras
                  </span>
                </div>

                <div className="overflow-hidden rounded-xl border border-[#1C212E] bg-[#11141C]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#1C212E] text-[11px] text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Campo</th>
                        <th className="px-4 py-2.5 font-medium">Valor</th>
                        <th className="px-4 py-2.5 font-medium">Fuente</th>
                        <th className="px-4 py-2.5 font-medium text-right">
                          Protección
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1C212E]">
                      {provenanceRows.map((prov) => (
                        <tr key={prov.field}>
                          <td className="px-4 py-2.5 font-medium text-slate-300">
                            {FIELD_LABELS_ES[prov.field] ?? prov.field}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-200 max-w-[180px] truncate">
                            {prov.value ?? "—"}
                          </td>
                          <td className="px-4 py-2.5 text-slate-400">
                            <span className="font-mono text-[11px]">
                              {prov.source}
                            </span>
                            <span className="ml-1.5 text-[11px] text-slate-500">
                              ({prov.confidence}%)
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              disabled={lockingField === prov.field}
                              onClick={() =>
                                handleToggleLock(prov.field, prov.lockedByHuman)
                              }
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition cursor-pointer disabled:opacity-50 ${
                                prov.lockedByHuman
                                  ? "border-[#6366F1]/45 bg-[#6366F1]/15 text-indigo-200"
                                  : "border-[#1C212E] bg-[#090B10] text-slate-400 hover:text-slate-200"
                              }`}
                            >
                              {prov.lockedByHuman ? (
                                <>
                                  <Lock className="h-3 w-3" />
                                  Desbloquear
                                </>
                              ) : (
                                <>
                                  <LockOpen className="h-3 w-3" />
                                  Bloquear
                                </>
                              )}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Checklist de compuertas */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Compuertas de validación
                </h3>
                <div className="divide-y divide-[#1C212E] rounded-xl border border-[#1C212E] bg-[#11141C]">
                  {lead.gateResults.map((gate) => (
                    <div
                      key={gate.ruleKey}
                      className="flex items-start justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div className="flex items-start gap-2.5">
                        {gate.passed ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : (
                          <XCircle
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                              gate.severity === "blocker"
                                ? "text-rose-400"
                                : "text-amber-400"
                            }`}
                          />
                        )}
                        <div>
                          <div className="font-medium text-slate-200">
                            {gate.label}
                          </div>
                          <div className="mt-0.5 text-slate-400">
                            {gate.reason}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`font-mono text-[11px] shrink-0 ${
                          gate.passed ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {gate.passed ? "OK" : "Bloqueo"}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              {/* Memoria negativa de intentos */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Memoria negativa de enriquecimiento
                  </h3>
                  {skippedCredits > 0 ? (
                    <span className="font-mono text-[11px] text-indigo-300">
                      {skippedCredits} créditos ahorrados
                    </span>
                  ) : null}
                </div>

                {lead.attempts.length === 0 ? (
                  <div className="rounded-xl border border-[#1C212E] bg-[#11141C] p-4 text-xs text-slate-500">
                    Sin intentos previos registrados.
                  </div>
                ) : (
                  <div className="divide-y divide-[#1C212E] rounded-xl border border-[#1C212E] bg-[#11141C]">
                    {lead.attempts.map((attempt) => (
                      <div
                        key={attempt.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono font-medium text-slate-200">
                              {attempt.provider}
                            </span>
                            <span className="text-slate-500">→</span>
                            <span className="font-mono text-slate-400">
                              {attempt.fieldTarget}
                            </span>
                            <AttemptOutcomePill outcome={attempt.outcome} />
                          </div>
                          <p className="mt-0.5 text-slate-400 truncate">
                            {attempt.note}
                          </p>
                        </div>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0">
                          {formatDateEs(attempt.attemptedAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Feedback SDR & Historial breve */}
              {feedback.length > 0 || auditLogs.length > 0 ? (
                <section className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Actividad reciente del registro
                  </h3>
                  <div className="divide-y divide-[#1C212E] rounded-xl border border-[#1C212E] bg-[#11141C]">
                    {auditLogs.slice(0, 5).map((log) => (
                      <div
                        key={log.id}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] text-indigo-300">
                            {log.action}
                          </span>
                          <p className="mt-0.5 text-slate-300 truncate">
                            {log.summary}
                          </p>
                        </div>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0">
                          {formatDateEs(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}

          {lead && activeTab === "senales" ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between rounded-xl border border-[#1C212E] bg-[#11141C] px-4 py-3 text-xs">
                <span className="text-slate-400">Plataforma origen</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-slate-200">
                  <Sparkles className="h-3.5 w-3.5 text-[#6366F1]" />
                  {formatPlatformLabel(ai?.sourcePlatform ?? lead.sourcePlatform)}
                  {typeof ai?.intentScore === "number" ? (
                    <span className="ml-2 text-emerald-300">
                      · Intención {ai.intentScore}/100
                    </span>
                  ) : null}
                </span>
              </div>

              {ai?.aiResearchSummary ? (
                <div className="rounded-xl border border-[#1C212E] bg-[#11141C] p-4 space-y-1.5">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Resumen de investigación IA
                  </div>
                  <p className="text-sm leading-relaxed text-slate-200">
                    {ai.aiResearchSummary}
                  </p>
                </div>
              ) : null}

              {ai?.aiIcebreaker ? (
                <div className="rounded-xl border border-[#6366F1]/30 bg-[#11141C] p-4 space-y-1.5">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-indigo-300">
                    Icebreaker sugerido
                  </div>
                  <p className="text-sm leading-relaxed text-slate-100">
                    “{ai.aiIcebreaker}”
                  </p>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#1C212E] bg-[#11141C] p-4 space-y-2">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Señales de compra
                  </div>
                  {ai?.buyingSignals?.length ? (
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {ai.buyingSignals.map((sig, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                          <span>{sig}</span>
                        </li>
                      ))}
                    </ul>
                  ) : lead.signalReason ? (
                    <p className="text-xs text-slate-300">{lead.signalReason}</p>
                  ) : (
                    <p className="text-xs text-slate-500">Sin señales detectadas.</p>
                  )}
                </div>

                <div className="rounded-xl border border-[#1C212E] bg-[#11141C] p-4 space-y-2">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Puntos de dolor
                  </div>
                  {ai?.painPoints?.length ? (
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {ai.painPoints.map((pain, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0" />
                          <span>{pain}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-500">No especificados.</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#1C212E] bg-[#11141C] p-4 space-y-2">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Stack tecnológico
                  </div>
                  {ai?.techStack?.length ? (
                    <div className="flex flex-wrap gap-2">
                      {ai.techStack.map((tech) => (
                        <span
                          key={tech}
                          className="rounded-md border border-[#1C212E] bg-[#090B10] px-2.5 py-1 font-mono text-[11px] text-slate-300"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">Sin stack registrado.</p>
                  )}
                </div>

                <div className="rounded-xl border border-[#1C212E] bg-[#11141C] p-4 space-y-2">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Ángulo recomendado
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {ai?.recommendedAngle ?? "Contacto directo con enfoque consultivo."}
                  </p>
                </div>
              </div>

              {/* Nota compilada en vivo para el CRM */}
              <div className="rounded-xl border border-[#1C212E] bg-[#11141C] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      Nota para el CRM
                    </span>
                    <CrmTargetBadge target={selectedCrm} />
                  </div>
                  {crmBundle?.noteBody ? (
                    <button
                      type="button"
                      onClick={() => copyText("note", crmBundle.noteBody)}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                    >
                      {copiedKey === "note" ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copiar nota
                        </>
                      )}
                    </button>
                  ) : null}
                </div>
                {crmBundle ? (
                  <pre className="max-h-60 overflow-auto rounded-lg border border-[#1C212E] bg-[#090B10] p-3.5 font-mono text-[11px] leading-relaxed text-slate-300 whitespace-pre-wrap">
                    {crmBundle.noteBody}
                  </pre>
                ) : (
                  <p className="text-xs text-slate-500">
                    Generando vista previa de nota para el CRM...
                  </p>
                )}
              </div>
            </div>
          ) : null}

          {lead && activeTab === "crm" ? (
            <div className="space-y-5">
              {/* Selector CRM + Botón Promover */}
              <div className="flex flex-col gap-3 rounded-xl border border-[#1C212E] bg-[#11141C] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="text-xs font-medium text-slate-300">
                    Destino CRM
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CRM_OPTIONS.map((crm) => (
                      <button
                        key={crm}
                        type="button"
                        onClick={() => handleCrmChange(crm)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                          selectedCrm === crm
                            ? "border-[#6366F1] bg-[#6366F1]/15 text-indigo-200"
                            : "border-[#1C212E] bg-[#090B10] text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {CRM_LABELS[crm].label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handlePromote}
                  disabled={promoting}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#6366F1] px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Rocket className="h-3.5 w-3.5" />
                  {promoting ? "Promoviendo..." : "Promover al CRM"}
                </button>
              </div>

              {crmBundle?.schemaWarnings?.length ? (
                <div className="rounded-xl border border-amber-500/35 bg-[#11141C] p-3.5 space-y-1 text-xs text-amber-300">
                  <div className="font-medium">Advertencias del esquema CRM:</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-amber-200/90">
                    {crmBundle.schemaWarnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {/* Propiedades mapeadas */}
              <div className="rounded-xl border border-[#1C212E] bg-[#11141C] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Propiedades mapeadas ({CRM_LABELS[selectedCrm].label})
                  </h3>
                  {crmBundle ? (
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          "mapped",
                          JSON.stringify(crmBundle.mappedFields, null, 2)
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                    >
                      {copiedKey === "mapped" ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copiar JSON
                        </>
                      )}
                    </button>
                  ) : null}
                </div>
                <pre className="max-h-56 overflow-auto rounded-lg border border-[#1C212E] bg-[#090B10] p-3.5 font-mono text-[11px] text-slate-300">
                  {crmBundle
                    ? JSON.stringify(crmBundle.mappedFields, null, 2)
                    : "Cargando propiedades..."}
                </pre>
              </div>

              {/* Peticiones multi-paso Contacto + Nota */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Secuencia API Contacto + Nota IA
                </h3>
                {crmBundle?.requests?.length ? (
                  crmBundle.requests.map((req) => (
                    <div
                      key={req.step}
                      className="rounded-xl border border-[#1C212E] bg-[#11141C] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono text-[#6366F1]">
                            Paso {req.step}
                          </span>
                          <span className="font-medium text-slate-200">
                            {req.label}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(
                              `step-${req.step}`,
                              JSON.stringify(req, null, 2)
                            )
                          }
                          className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                        >
                          {copiedKey === `step-${req.step}` ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copiar
                            </>
                          )}
                        </button>
                      </div>
                      <div className="rounded-md border border-[#1C212E] bg-[#090B10] px-3 py-1.5 font-mono text-[11px] text-slate-300">
                        <span className="text-emerald-400">{req.method}</span>{" "}
                        {req.endpoint}
                      </div>
                      <pre className="max-h-52 overflow-auto rounded-lg border border-[#1C212E] bg-[#090B10] p-3 font-mono text-[11px] text-slate-300">
                        {JSON.stringify(req.body, null, 2)}
                      </pre>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-[#1C212E] bg-[#11141C] p-4 text-xs text-slate-500">
                    Sin secuencia de peticiones disponible.
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
