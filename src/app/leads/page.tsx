"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Ban,
  Lock,
  PhoneOff,
  RefreshCw,
  Search,
  Sparkles,
  UserX,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  ConfidenceBar,
  EmailStatusBadge,
  formatPlatformLabel,
  FreshnessBadge,
  LeadStatusBadge,
  PhoneScoreMeter,
} from "@/components/layout/Badges";
import { LeadDrawer } from "@/components/leads/LeadDrawer";
import type {
  EmailStatus,
  FreshnessState,
  LeadStatus,
  SdrFlagType,
  StagedLead,
} from "@/types/architer";

type ViewMode = "gtm" | "sdr";
type StatusTab = "all" | LeadStatus;

interface LeadsResponse {
  leads: StagedLead[];
  total: number;
  counts: Record<string, number>;
}

const STATUS_TABS: Array<{ key: StatusTab; label: string }> = [
  { key: "all", label: "Todos" },
  { key: "crm_ready", label: "Listo CRM" },
  { key: "promoted", label: "Promovidos" },
  { key: "quarantined", label: "Cuarentena" },
  { key: "stale", label: "Obsoletos" },
  { key: "suppressed", label: "Suprimidos" },
];

function LeadsPageContent() {
  const searchParams = useSearchParams();
  const initialVista =
    searchParams.get("vista") === "sdr" ? "sdr" : ("gtm" as ViewMode);
  const initialStatus = (searchParams.get("status") as StatusTab) || "all";
  const initialQuery = searchParams.get("q") || "";

  const [viewMode, setViewMode] = useState<ViewMode>(initialVista);
  const [statusFilter, setStatusFilter] = useState<StatusTab>(
    STATUS_TABS.some((t) => t.key === initialStatus) ? initialStatus : "all"
  );
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [freshnessFilter, setFreshnessFilter] = useState<"" | FreshnessState>(
    ""
  );
  const [emailFilter, setEmailFilter] = useState<"" | EmailStatus>("");

  const [leads, setLeads] = useState<StagedLead[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeLeadId, setActiveLeadId] = useState<string | null>(null);
  const [activeInitialLead, setActiveInitialLead] = useState<StagedLead | null>(
    null
  );

  const [sdrSubmittingId, setSdrSubmittingId] = useState<string | null>(null);
  const [sdrBanner, setSdrBanner] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 180);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (viewMode === "gtm" && statusFilter !== "all") {
        params.set("status", statusFilter);
      }
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (viewMode === "gtm" && freshnessFilter) {
        params.set("freshness", freshnessFilter);
      }
      if (viewMode === "gtm" && emailFilter) {
        params.set("emailStatus", emailFilter);
      }

      const res = await fetch(`/api/v1/leads?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`Error al cargar leads (${res.status})`);
      }
      const json: LeadsResponse = await res.json();
      setLeads(json.leads ?? []);
      setCounts(json.counts ?? {});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar leads");
    } finally {
      setLoading(false);
    }
  }, [viewMode, statusFilter, debouncedQuery, freshnessFilter, emailFilter]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  const visibleLeads = useMemo(() => {
    if (viewMode === "sdr") {
      return leads.filter(
        (l) => l.status === "crm_ready" || l.status === "promoted"
      );
    }
    return leads;
  }, [leads, viewMode]);

  function handleLeadUpdated(updated: StagedLead) {
    setLeads((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setActiveInitialLead(updated);
    fetchLeads();
  }

  async function handleSdrAction(
    lead: StagedLead,
    flagType: SdrFlagType,
    note: string
  ) {
    setSdrSubmittingId(lead.id);
    setSdrBanner(null);
    try {
      const payload: Record<string, unknown> = {
        flagType,
        note,
        reportedBy: "sdr_vista",
      };
      if (flagType === "verified_direct_dial" && lead.phone) {
        payload.newPhone = lead.phone;
      }

      const res = await fetch(
        `/api/v1/leads/${encodeURIComponent(lead.id)}/feedback`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? `Error (${res.status})`);
      }

      const labels: Record<SdrFlagType, string> = {
        left_company: "marcado como Cambió de empresa (pasó a Obsoleto)",
        dead_number: "marcado como Teléfono muerto (pasó a Cuarentena)",
        existing_customer:
          "añadido al Firewall como Cliente existente (Suprimido)",
        verified_direct_dial:
          "teléfono directo bloqueado y protegido contra sobrescritura",
        wrong_icp: "marcado fuera de ICP",
      };
      setSdrBanner(`${lead.fullName}: ${labels[flagType]}.`);
      await fetchLeads();
    } catch (err) {
      setSdrBanner(
        err instanceof Error ? err.message : "No se pudo registrar la acción"
      );
    } finally {
      setSdrSubmittingId(null);
    }
  }

  const totalAll =
    counts.all ??
    Object.entries(counts)
      .filter(([k]) => k !== "all")
      .reduce((acc, [, v]) => acc + (Number(v) || 0), 0);

  return (
    <AppShell
      title="Base de Leads"
      subtitle="Controla calidad, procedencia, señales IA y preparación comercial antes de sincronizar con el CRM."
      actions={
        <div className="flex items-center gap-3">
          {/* Toggle segmentado Vista GTM vs Vista SDR */}
          <div className="inline-flex rounded-lg border border-[#1C212E] bg-[#11141C] p-1">
            <button
              type="button"
              onClick={() => setViewMode("gtm")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                viewMode === "gtm"
                  ? "bg-[#6366F1] text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Vista GTM
            </button>
            <button
              type="button"
              onClick={() => setViewMode("sdr")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                viewMode === "sdr"
                  ? "bg-[#6366F1] text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Vista SDR
            </button>
          </div>

          <button
            type="button"
            onClick={fetchLeads}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C212E] bg-[#11141C] px-3 py-2 text-xs font-medium text-slate-300 hover:border-slate-600 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Actualizar
          </button>
        </div>
      }
    >
      {sdrBanner ? (
        <div className="mb-5 flex items-center justify-between gap-4 rounded-xl border border-[#6366F1]/35 bg-[#11141C] px-4 py-3 text-xs text-indigo-200">
          <span>{sdrBanner}</span>
          <button
            type="button"
            onClick={() => setSdrBanner(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="mb-5 rounded-xl border border-rose-500/35 bg-[#11141C] p-4 text-xs text-rose-300">
          {error}
        </div>
      ) : null}

      {/* Barra de búsqueda y filtros */}
      <div className="space-y-4">
        {viewMode === "gtm" ? (
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.key;
              const count =
                tab.key === "all" ? totalAll : counts[tab.key] ?? 0;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                    active
                      ? "border-[#6366F1]/60 bg-[#6366F1]/15 text-indigo-200"
                      : "border-[#1C212E] bg-[#11141C] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-xl border border-[#1C212E] bg-[#11141C] px-4 py-3 text-xs text-slate-300">
            <span>
              Mostrando únicamente leads aprobados para contacto (
              <strong className="text-emerald-300">Listo CRM</strong> y{" "}
              <strong className="text-indigo-300">Promovido</strong>).
            </span>
            <span className="font-mono text-slate-400">
              {visibleLeads.length} listos
            </span>
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nombre, email, empresa, dominio o cargo..."
              className="w-full rounded-lg border border-[#1C212E] bg-[#11141C] py-2 pl-9 pr-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#6366F1] focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
                aria-label="Limpiar búsqueda"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          {viewMode === "gtm" ? (
            <div className="flex items-center gap-2.5">
              <select
                value={freshnessFilter}
                onChange={(e) =>
                  setFreshnessFilter(e.target.value as "" | FreshnessState)
                }
                aria-label="Filtrar por vigencia"
                className="rounded-lg border border-[#1C212E] bg-[#11141C] px-3 py-2 text-xs text-slate-200 focus:border-[#6366F1] focus:outline-none"
              >
                <option value="">Toda vigencia</option>
                <option value="fresh">Fresco</option>
                <option value="aging">Envejeciendo</option>
                <option value="stale">Vencido</option>
              </select>

              <select
                value={emailFilter}
                onChange={(e) =>
                  setEmailFilter(e.target.value as "" | EmailStatus)
                }
                aria-label="Filtrar por estado de email"
                className="rounded-lg border border-[#1C212E] bg-[#11141C] px-3 py-2 text-xs text-slate-200 focus:border-[#6366F1] focus:outline-none"
              >
                <option value="">Todo email</option>
                <option value="verified">Verificado</option>
                <option value="catch_all">Catch-All</option>
                <option value="unverified">Sin verificar</option>
                <option value="invalid">Inválido</option>
              </select>
            </div>
          ) : null}
        </div>
      </div>

      {/* Contenido según vista */}
      {viewMode === "gtm" ? (
        <div className="mt-5 overflow-hidden rounded-xl border border-[#1C212E] bg-[#11141C]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1C212E] text-[11px] text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Lead</th>
                  <th className="px-4 py-3 font-medium">Empresa</th>
                  <th className="px-4 py-3 font-medium">Origen</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Teléfono</th>
                  <th className="px-4 py-3 font-medium">Vigencia</th>
                  <th className="px-4 py-3 font-medium">Confianza</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C212E]">
                {loading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-12 text-center text-slate-500"
                    >
                      Cargando leads...
                    </td>
                  </tr>
                ) : visibleLeads.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-12 text-center text-slate-500"
                    >
                      No hay leads que coincidan con los filtros actuales.
                    </td>
                  </tr>
                ) : (
                  visibleLeads.map((lead) => {
                    const lockedPhone = Boolean(
                      lead.fieldProvenance?.phone?.lockedByHuman
                    );
                    return (
                      <tr
                        key={lead.id}
                        onClick={() => {
                          setActiveInitialLead(lead);
                          setActiveLeadId(lead.id);
                        }}
                        className="cursor-pointer transition hover:bg-[#161A24]"
                      >
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-slate-100">
                            {lead.fullName}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400 truncate max-w-[220px]">
                            {lead.normalizedTitle ?? lead.jobTitle}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="text-slate-200">
                            {lead.companyName}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                            {lead.companyDomain ?? "sin dominio"}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[11px] text-slate-300">
                          {formatPlatformLabel(lead.sourcePlatform)}
                        </td>
                        <td className="px-4 py-3.5">
                          <LeadStatusBadge status={lead.status} size="xs" />
                        </td>
                        <td className="px-4 py-3.5">
                          <EmailStatusBadge
                            status={lead.emailStatus}
                            size="xs"
                          />
                        </td>
                        <td className="px-4 py-3.5">
                          <PhoneScoreMeter
                            score={lead.phoneScore}
                            compact
                            locked={lockedPhone}
                          />
                        </td>
                        <td className="px-4 py-3.5">
                          <FreshnessBadge
                            state={lead.freshnessState}
                            lastVerifiedAt={lead.lastVerifiedAt}
                            size="xs"
                          />
                        </td>
                        <td className="px-4 py-3.5">
                          <ConfidenceBar score={lead.confidenceScore} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Vista SDR */
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {loading ? (
            <div className="col-span-full rounded-xl border border-[#1C212E] bg-[#11141C] py-12 text-center text-xs text-slate-500">
              Cargando cola SDR...
            </div>
          ) : visibleLeads.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#1C212E] bg-[#11141C] py-12 text-center text-xs text-slate-500">
              No hay leads listos para SDR con este filtro.
            </div>
          ) : (
            visibleLeads.map((lead) => {
              const phoneLocked = Boolean(
                lead.fieldProvenance?.phone?.lockedByHuman
              );
              const busy = sdrSubmittingId === lead.id;
              const signalText =
                lead.aiContext?.aiIcebreaker ??
                lead.aiContext?.buyingSignals?.[0] ??
                lead.aiContext?.aiResearchSummary ??
                lead.signalReason;

              return (
                <div
                  key={lead.id}
                  className="rounded-xl border border-[#1C212E] bg-[#11141C] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveInitialLead(lead);
                          setActiveLeadId(lead.id);
                        }}
                        className="text-left group cursor-pointer"
                      >
                        <div className="text-sm font-semibold text-slate-100 group-hover:text-indigo-300 transition">
                          {lead.fullName}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400">
                          {lead.normalizedTitle ?? lead.jobTitle} ·{" "}
                          {lead.companyName}
                        </div>
                      </button>
                      <LeadStatusBadge status={lead.status} size="xs" />
                    </div>

                    {/* Datos de contacto + Phone Score prominente */}
                    <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#1C212E] bg-[#090B10] p-3.5 sm:grid-cols-2">
                      <div>
                        <div className="text-[11px] text-slate-500">
                          Teléfono directo
                        </div>
                        <div className="mt-1 font-mono text-xs text-slate-100">
                          {lead.phone ?? "Sin teléfono"}
                        </div>
                        <div className="mt-2">
                          <PhoneScoreMeter
                            score={lead.phoneScore}
                            locked={phoneLocked}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Email</div>
                        <div className="mt-1 font-mono text-xs text-slate-200 truncate">
                          {lead.email ?? "Sin email"}
                        </div>
                        <div className="mt-2 flex items-center gap-3">
                          <EmailStatusBadge status={lead.emailStatus} size="xs" />
                          <FreshnessBadge
                            state={lead.freshnessState}
                            lastVerifiedAt={lead.lastVerifiedAt}
                            size="xs"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Señal IA / Icebreaker */}
                    {signalText ? (
                      <div className="rounded-lg border border-[#1C212E] bg-[#090B10] px-3.5 py-2.5 text-xs text-slate-300">
                        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-indigo-300">
                          <Sparkles className="h-3 w-3" />
                          <span>
                            Señal / Icebreaker (
                            {formatPlatformLabel(lead.sourcePlatform)})
                          </span>
                        </div>
                        <p className="leading-relaxed text-slate-300">
                          {signalText}
                        </p>
                      </div>
                    ) : null}
                  </div>

                  {/* Acciones SDR en 1 clic */}
                  <div className="flex flex-wrap items-center gap-2 border-t border-[#1C212E] pt-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleSdrAction(
                          lead,
                          "left_company",
                          "SDR reportó que el contacto cambió de empresa"
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#1C212E] bg-[#090B10] px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-amber-500/40 hover:text-amber-300 cursor-pointer disabled:opacity-50"
                    >
                      <UserX className="h-3 w-3" />
                      Cambió de empresa
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleSdrAction(
                          lead,
                          "dead_number",
                          "SDR reportó número fuera de servicio"
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#1C212E] bg-[#090B10] px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-rose-500/40 hover:text-rose-300 cursor-pointer disabled:opacity-50"
                    >
                      <PhoneOff className="h-3 w-3" />
                      Teléfono muerto
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleSdrAction(
                          lead,
                          "existing_customer",
                          "SDR identificó cuenta como cliente existente"
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#1C212E] bg-[#090B10] px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-rose-500/40 hover:text-rose-300 cursor-pointer disabled:opacity-50"
                    >
                      <Ban className="h-3 w-3" />
                      Cliente existente
                    </button>

                    <button
                      type="button"
                      disabled={busy || phoneLocked}
                      onClick={() =>
                        handleSdrAction(
                          lead,
                          "verified_direct_dial",
                          "SDR verificó y bloqueó teléfono directo"
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#6366F1]/40 bg-[#6366F1]/10 px-2.5 py-1.5 text-[11px] text-indigo-200 hover:bg-[#6366F1]/20 cursor-pointer disabled:opacity-45"
                    >
                      <Lock className="h-3 w-3" />
                      {phoneLocked
                        ? "Teléfono bloqueado"
                        : "Bloquear teléfono directo"}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      <LeadDrawer
        leadId={activeLeadId}
        initialLead={activeInitialLead}
        onClose={() => setActiveLeadId(null)}
        onLeadUpdated={handleLeadUpdated}
      />
    </AppShell>
  );
}

export default function LeadsPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Base de Leads">
          <div className="py-16 text-center text-xs text-slate-500">
            Cargando vista de leads...
          </div>
        </AppShell>
      }
    >
      <LeadsPageContent />
    </Suspense>
  );
}
