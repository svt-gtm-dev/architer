"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CRM_LABELS } from "@/components/layout/Badges";
import type {
  AuditLogAction,
  AuditLogEntry,
  CrmFieldMapping,
  CrmNoteConfig,
  CrmSchemaContract,
  CrmTarget,
  GovernanceRuleConfig,
  OverwritePolicy,
  SuppressionEntry,
  SuppressionMatchType,
  SuppressionReason,
} from "@/types/architer";

type GobernanzaTab = "esquema" | "reglas" | "auditoria";
type ActionFilter = "all" | AuditLogAction;

const CRM_LIST: CrmTarget[] = [
  "hubspot",
  "salesforce",
  "pipedrive",
  "attio",
  "zoho",
];

const ARCHITER_FIELD_OPTIONS: Array<{ key: string; label: string }> = [
  { key: "email", label: "Email (email)" },
  { key: "firstName", label: "Nombre (firstName)" },
  { key: "lastName", label: "Apellido (lastName)" },
  { key: "fullName", label: "Nombre completo (fullName)" },
  { key: "phone", label: "Teléfono (phone)" },
  { key: "normalizedTitle", label: "Cargo normalizado (normalizedTitle)" },
  { key: "jobTitle", label: "Cargo original (jobTitle)" },
  { key: "companyName", label: "Empresa (companyName)" },
  { key: "companyDomain", label: "Dominio (companyDomain)" },
  { key: "linkedinUrl", label: "LinkedIn (linkedinUrl)" },
  { key: "seniority", label: "Seniority (seniority)" },
  { key: "department", label: "Departamento (department)" },
  { key: "confidenceScore", label: "Confianza (confidenceScore)" },
  { key: "sourcePlatform", label: "Plataforma origen (sourcePlatform)" },
];

const OVERWRITE_POLICIES: Array<{ value: OverwritePolicy; label: string }> = [
  { value: "protect_human_verified", label: "Proteger humano" },
  { value: "never_overwrite_blank", label: "Nunca sobrescribir vacío" },
  { value: "highest_confidence", label: "Mayor confianza" },
  { value: "source_priority", label: "Prioridad de fuente" },
];

const POLICY_FIELDS: Array<{ key: string; label: string }> = [
  { key: "email", label: "Email" },
  { key: "phone", label: "Teléfono directo" },
  { key: "jobTitle", label: "Cargo" },
  { key: "linkedinUrl", label: "LinkedIn" },
  { key: "companyDomain", label: "Dominio empresa" },
];

const REASON_LABELS: Record<SuppressionReason, string> = {
  existing_customer: "Cliente existente",
  opt_out: "Opt-out / Baja",
  competitor: "Competidor",
  hard_bounce: "Rebote duro",
};

const AUDIT_ACTIONS: Array<{ key: ActionFilter; label: string }> = [
  { key: "all", label: "Todos" },
  { key: "overwrite_blocked", label: "Sobrescritura bloqueada" },
  { key: "promoted_crm", label: "Promovido CRM" },
  { key: "suppressed", label: "Suprimido" },
  { key: "sdr_flagged", label: "Reporte SDR" },
  { key: "ingested", label: "Ingestado" },
  { key: "field_updated", label: "Campo actualizado" },
  { key: "field_locked", label: "Campo bloqueado" },
  { key: "rule_updated", label: "Regla actualizada" },
];

const NOTE_TOGGLES: Array<{ key: keyof CrmNoteConfig; label: string }> = [
  { key: "includeAiSummary", label: "Resumen de investigación IA" },
  { key: "includeIcebreaker", label: "Icebreaker y ángulo recomendado" },
  { key: "includeSignals", label: "Señales de compra y dolores" },
  { key: "includeTechStack", label: "Stack tecnológico" },
  { key: "includeProvenance", label: "Linaje y confianza de datos" },
  { key: "includeRawExtraFields", label: "Campos extra sin mapear" },
];

function formatAuditTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-ES", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function GobernanzaContent() {
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get("tab");
  const initialTab: GobernanzaTab =
    initialTabParam === "auditoria"
      ? "auditoria"
      : initialTabParam === "reglas"
        ? "reglas"
        : "esquema";

  const [activeTab, setActiveTab] = useState<GobernanzaTab>(initialTab);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Estado Esquema CRM
  const [contract, setContract] = useState<CrmSchemaContract | null>(null);
  const [loadingSchema, setLoadingSchema] = useState(true);
  const [savingSchema, setSavingSchema] = useState(false);

  // Estado Reglas y Firewall
  const [rules, setRules] = useState<GovernanceRuleConfig | null>(null);
  const [suppressionEntries, setSuppressionEntries] = useState<
    SuppressionEntry[]
  >([]);
  const [loadingRules, setLoadingRules] = useState(true);
  const [savingRules, setSavingRules] = useState(false);

  const [newMatchType, setNewMatchType] =
    useState<SuppressionMatchType>("domain");
  const [newMatchValue, setNewMatchValue] = useState("");
  const [newReason, setNewReason] =
    useState<SuppressionReason>("existing_customer");
  const [addingSuppression, setAddingSuppression] = useState(false);

  // Estado Auditoría
  const [actionFilter, setActionFilter] = useState<ActionFilter>("all");
  const [auditQuery, setAuditQuery] = useState("");
  const [debouncedAuditQuery, setDebouncedAuditQuery] = useState("");
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(true);
  const [expandedAudit, setExpandedAudit] = useState<Record<string, boolean>>(
    {}
  );

  useEffect(() => {
    const t = setTimeout(() => setDebouncedAuditQuery(auditQuery.trim()), 180);
    return () => clearTimeout(t);
  }, [auditQuery]);

  const loadSchema = useCallback(async () => {
    setLoadingSchema(true);
    try {
      const res = await fetch("/api/v1/crm-schema", { cache: "no-store" });
      if (!res.ok) throw new Error("No se pudo cargar el esquema CRM");
      const data = await res.json();
      setContract(data.contract ?? null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error cargando esquema CRM"
      );
    } finally {
      setLoadingSchema(false);
    }
  }, []);

  const loadRulesAndSuppression = useCallback(async () => {
    setLoadingRules(true);
    try {
      const [rulesRes, supRes] = await Promise.all([
        fetch("/api/v1/governance/rules", { cache: "no-store" }),
        fetch("/api/v1/suppression", { cache: "no-store" }),
      ]);
      if (rulesRes.ok) {
        const rJson = await rulesRes.json();
        setRules(rJson.rules ?? null);
      }
      if (supRes.ok) {
        const sJson = await supRes.json();
        setSuppressionEntries(sJson.entries ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error cargando reglas");
    } finally {
      setLoadingRules(false);
    }
  }, []);

  const loadAudit = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const params = new URLSearchParams();
      if (actionFilter !== "all") params.set("action", actionFilter);
      if (debouncedAuditQuery) params.set("q", debouncedAuditQuery);
      const res = await fetch(`/api/v1/audit?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("No se pudo cargar auditoría");
      const json = await res.json();
      setLogs(json.logs ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error cargando auditoría");
    } finally {
      setLoadingAudit(false);
    }
  }, [actionFilter, debouncedAuditQuery]);

  useEffect(() => {
    loadSchema();
    loadRulesAndSuppression();
  }, [loadSchema, loadRulesAndSuppression]);

  useEffect(() => {
    loadAudit();
  }, [loadAudit]);

  async function handleSelectPresetCrm(crm: CrmTarget) {
    setSavingSchema(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/crm-schema", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ presetCrm: crm }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "No se pudo cambiar el CRM activo");
      }
      setContract(data.contract);
      setNotice(
        `Preset de ${CRM_LABELS[crm].label} cargado como esquema CRM activo.`
      );
      await loadRulesAndSuppression();
      await loadAudit();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar preset");
    } finally {
      setSavingSchema(false);
    }
  }

  function updateMapping(
    index: number,
    patch: Partial<CrmFieldMapping>
  ) {
    setContract((prev) => {
      if (!prev) return prev;
      const next = [...prev.fieldMappings];
      next[index] = { ...next[index], ...patch };
      return { ...prev, fieldMappings: next };
    });
  }

  function addMappingRow() {
    setContract((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        fieldMappings: [
          ...prev.fieldMappings,
          {
            architerField: "jobTitle",
            crmProperty: "custom_property",
            required: false,
            defaultValue: "",
          },
        ],
      };
    });
  }

  function removeMappingRow(index: number) {
    setContract((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        fieldMappings: prev.fieldMappings.filter((_, idx) => idx !== index),
      };
    });
  }

  async function handleSaveSchemaAndEvaluate() {
    if (!contract) return;
    setSavingSchema(true);
    setError(null);
    setNotice(null);
    try {
      const patchRes = await fetch("/api/v1/crm-schema", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contract }),
      });
      const patchData = await patchRes.json();
      if (!patchRes.ok) {
        throw new Error(patchData.error ?? "Error al guardar esquema CRM");
      }
      setContract(patchData.contract);

      const evalRes = await fetch("/api/v1/governance/evaluate", {
        method: "POST",
      });
      const evalData = await evalRes.json();
      setNotice(
        `Esquema de ${CRM_LABELS[contract.crm].label} guardado. ${evalData.evaluated ?? 0} leads re-evaluados.`
      );
      await loadAudit();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al guardar esquema CRM"
      );
    } finally {
      setSavingSchema(false);
    }
  }

  async function handleSaveRulesAndEvaluate() {
    if (!rules) return;
    setSavingRules(true);
    setError(null);
    setNotice(null);
    try {
      const patchRes = await fetch("/api/v1/governance/rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rules),
      });
      const patchData = await patchRes.json();
      if (!patchRes.ok) {
        throw new Error(patchData.error ?? "Error al guardar reglas");
      }
      setRules(patchData.rules);

      const evalRes = await fetch("/api/v1/governance/evaluate", {
        method: "POST",
      });
      const evalData = await evalRes.json();
      const transitions = Array.isArray(evalData.transitions)
        ? evalData.transitions.length
        : 0;
      setNotice(
        `Reglas guardadas. Evaluados ${evalData.evaluated ?? 0} leads (${transitions} cambios de estado).`
      );
      await loadAudit();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar reglas");
    } finally {
      setSavingRules(false);
    }
  }

  async function handleAddSuppression(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = newMatchValue.trim().toLowerCase();
    if (!cleaned) return;
    setAddingSuppression(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/suppression", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchType: newMatchType,
          matchValue: cleaned,
          reason: newReason,
          source: "gobernanza_ui",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "No se pudo añadir la regla al firewall");
      }
      setNewMatchValue("");
      setNotice(
        `Añadido "${cleaned}" al Firewall de Supresión (${data.suppressedLeadsCount ?? 0} leads bloqueados).`
      );
      await loadRulesAndSuppression();
      await loadAudit();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error en firewall de supresión"
      );
    } finally {
      setAddingSuppression(false);
    }
  }

  async function handleDeleteSuppression(id: string) {
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/suppression?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("No se pudo eliminar la entrada");
      await loadRulesAndSuppression();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al eliminar");
    }
  }

  return (
    <AppShell
      targetCrm={contract?.crm ?? rules?.targetCrm}
      title="Gobernanza y CRM"
      subtitle="Define el contrato de propiedades de tu CRM, las compuertas de calidad y consulta el registro de auditoría."
      actions={
        <div className="inline-flex rounded-lg border border-[#1C212E] bg-[#11141C] p-1">
          {[
            { id: "esquema" as const, label: "Esquema CRM y Notas IA" },
            { id: "reglas" as const, label: "Reglas y Firewall" },
            { id: "auditoria" as const, label: "Auditoría" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                activeTab === tab.id
                  ? "bg-[#6366F1] text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      }
    >
      {notice ? (
        <div className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-emerald-500/35 bg-[#11141C] px-4 py-3 text-xs text-emerald-300">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="mb-6 rounded-xl border border-rose-500/35 bg-[#11141C] p-4 text-xs text-rose-300">
          {error}
        </div>
      ) : null}

      {/* TAB 1: Esquema CRM y Notas IA */}
      {activeTab === "esquema" ? (
        <div className="space-y-6">
          {/* Selector CRM */}
          <section className="rounded-xl border border-[#1C212E] bg-[#11141C] p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                CRM destino y contrato de esquema
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Selecciona tu CRM para cargar su preset oficial y personalizar el mapeo de campos.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {CRM_LIST.map((crm) => (
                <button
                  key={crm}
                  type="button"
                  disabled={savingSchema}
                  onClick={() => handleSelectPresetCrm(crm)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-50 ${
                    contract?.crm === crm
                      ? "border-[#6366F1] bg-[#6366F1]/15 text-indigo-200"
                      : "border-[#1C212E] bg-[#090B10] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {CRM_LABELS[crm].label}
                </button>
              ))}
            </div>
          </section>

          {loadingSchema || !contract ? (
            <div className="rounded-xl border border-[#1C212E] bg-[#11141C] py-12 text-center text-xs text-slate-500">
              Cargando contrato de esquema...
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              {/* Tabla de mapeo de campos */}
              <div className="xl:col-span-2 rounded-xl border border-[#1C212E] bg-[#11141C] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Mapeo de propiedades ({CRM_LABELS[contract.crm].label})
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Objeto destino:{" "}
                      <span className="font-mono text-slate-200">
                        {contract.objectType}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addMappingRow}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C212E] bg-[#090B10] px-2.5 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Añadir campo
                  </button>
                </div>

                <div className="overflow-x-auto rounded-lg border border-[#1C212E]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#1C212E] bg-[#090B10] text-[11px] text-slate-400">
                      <tr>
                        <th className="px-3 py-2.5 font-medium">
                          Campo Architer
                        </th>
                        <th className="px-3 py-2.5 font-medium">
                          Propiedad CRM
                        </th>
                        <th className="px-3 py-2.5 font-medium">Obligatorio</th>
                        <th className="px-3 py-2.5 font-medium">
                          Valor por defecto
                        </th>
                        <th className="px-3 py-2.5 font-medium text-right">
                          Acción
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1C212E]">
                      {contract.fieldMappings.map((mapping, idx) => (
                        <tr key={`${mapping.architerField}-${idx}`}>
                          <td className="px-3 py-2">
                            <select
                              value={mapping.architerField}
                              onChange={(e) =>
                                updateMapping(idx, {
                                  architerField: e.target.value,
                                })
                              }
                              className="w-full rounded-md border border-[#1C212E] bg-[#090B10] px-2 py-1.5 font-mono text-[11px] text-slate-200 focus:border-[#6366F1] focus:outline-none"
                            >
                              {ARCHITER_FIELD_OPTIONS.map((opt) => (
                                <option key={opt.key} value={opt.key}>
                                  {opt.label}
                                </option>
                              ))}
                              {!ARCHITER_FIELD_OPTIONS.some(
                                (o) => o.key === mapping.architerField
                              ) ? (
                                <option value={mapping.architerField}>
                                  {mapping.architerField}
                                </option>
                              ) : null}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={mapping.crmProperty}
                              onChange={(e) =>
                                updateMapping(idx, {
                                  crmProperty: e.target.value,
                                })
                              }
                              className="w-full rounded-md border border-[#1C212E] bg-[#090B10] px-2.5 py-1.5 font-mono text-[11px] text-slate-100 focus:border-[#6366F1] focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="checkbox"
                              checked={mapping.required}
                              onChange={(e) =>
                                updateMapping(idx, {
                                  required: e.target.checked,
                                })
                              }
                              className="h-3.5 w-3.5 rounded accent-[#6366F1] cursor-pointer"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={mapping.defaultValue ?? ""}
                              onChange={(e) =>
                                updateMapping(idx, {
                                  defaultValue: e.target.value,
                                })
                              }
                              placeholder="—"
                              className="w-full rounded-md border border-[#1C212E] bg-[#090B10] px-2.5 py-1.5 font-mono text-[11px] text-slate-200 placeholder:text-slate-600 focus:border-[#6366F1] focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => removeMappingRow(idx)}
                              className="rounded p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                              aria-label="Eliminar fila"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Configuración de Notas IA */}
              <div className="rounded-xl border border-[#1C212E] bg-[#11141C] p-5 flex flex-col justify-between space-y-5">
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Contexto en Nota del CRM
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Evita propiedades basura enviando la investigación IA como nota asociada.
                    </p>
                  </div>

                  <label className="flex items-center justify-between rounded-lg border border-[#1C212E] bg-[#090B10] px-3.5 py-2.5 text-xs cursor-pointer">
                    <span className="font-medium text-slate-200">
                      Adjuntar Nota IA al promover
                    </span>
                    <input
                      type="checkbox"
                      checked={contract.noteConfig.enabled}
                      onChange={(e) =>
                        setContract({
                          ...contract,
                          noteConfig: {
                            ...contract.noteConfig,
                            enabled: e.target.checked,
                          },
                        })
                      }
                      className="h-3.5 w-3.5 accent-[#6366F1]"
                    />
                  </label>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] text-slate-400">
                      Plantilla de título
                    </label>
                    <input
                      type="text"
                      value={contract.noteConfig.titleTemplate}
                      onChange={(e) =>
                        setContract({
                          ...contract,
                          noteConfig: {
                            ...contract.noteConfig,
                            titleTemplate: e.target.value,
                          },
                        })
                      }
                      className="w-full rounded-lg border border-[#1C212E] bg-[#090B10] px-3 py-2 font-mono text-xs text-slate-200 focus:border-[#6366F1] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2 pt-1">
                    {NOTE_TOGGLES.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center justify-between text-xs text-slate-300 cursor-pointer py-1"
                      >
                        <span>{item.label}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(contract.noteConfig[item.key])}
                          onChange={(e) =>
                            setContract({
                              ...contract,
                              noteConfig: {
                                ...contract.noteConfig,
                                [item.key]: e.target.checked,
                              },
                            })
                          }
                          className="h-3.5 w-3.5 accent-[#6366F1]"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSaveSchemaAndEvaluate}
                  disabled={savingSchema}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#6366F1] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingSchema
                    ? "Guardando..."
                    : "Guardar esquema y re-evaluar"}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* TAB 2: Reglas y Firewall */}
      {activeTab === "reglas" ? (
        <div className="space-y-6">
          {loadingRules || !rules ? (
            <div className="rounded-xl border border-[#1C212E] bg-[#11141C] py-12 text-center text-xs text-slate-500">
              Cargando reglas de gobernanza...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Compuertas de promoción */}
                <section className="rounded-xl border border-[#1C212E] bg-[#11141C] p-5 space-y-4">
                  <h2 className="text-sm font-semibold text-slate-100">
                    Compuertas de promoción al CRM
                  </h2>

                  <div className="space-y-3">
                    {[
                      {
                        key: "requireVerifiedEmail" as const,
                        label: "Email verificado obligatorio",
                      },
                      {
                        key: "blockCatchAllEmails" as const,
                        label: "Bloquear dominios catch-all",
                      },
                      {
                        key: "blockSuppressedDomains" as const,
                        label: "Aplicar Firewall de Supresión",
                      },
                      {
                        key: "requireNormalizedTitle" as const,
                        label: "Exigir cargo y dominio normalizados",
                      },
                    ].map((toggle) => (
                      <label
                        key={toggle.key}
                        className="flex items-center justify-between rounded-lg border border-[#1C212E] bg-[#090B10] px-3.5 py-2.5 text-xs text-slate-200 cursor-pointer"
                      >
                        <span>{toggle.label}</span>
                        <input
                          type="checkbox"
                          checked={rules[toggle.key]}
                          onChange={(e) =>
                            setRules({
                              ...rules,
                              [toggle.key]: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 accent-[#6366F1]"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-2">
                    <div className="space-y-1.5">
                      <label className="block text-[11px] text-slate-400">
                        Score mínimo teléfono
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={rules.minPhoneScore}
                        onChange={(e) =>
                          setRules({
                            ...rules,
                            minPhoneScore: Number(e.target.value) || 0,
                          })
                        }
                        className="w-full rounded-lg border border-[#1C212E] bg-[#090B10] px-3 py-2 font-mono text-xs text-slate-100 focus:border-[#6366F1] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[11px] text-slate-400">
                        Confianza mínima (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={rules.minConfidenceScore}
                        onChange={(e) =>
                          setRules({
                            ...rules,
                            minConfidenceScore: Number(e.target.value) || 0,
                          })
                        }
                        className="w-full rounded-lg border border-[#1C212E] bg-[#090B10] px-3 py-2 font-mono text-xs text-slate-100 focus:border-[#6366F1] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[11px] text-slate-400">
                        Caducidad (días)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={rules.maxFreshnessDays}
                        onChange={(e) =>
                          setRules({
                            ...rules,
                            maxFreshnessDays: Number(e.target.value) || 90,
                          })
                        }
                        className="w-full rounded-lg border border-[#1C212E] bg-[#090B10] px-3 py-2 font-mono text-xs text-slate-100 focus:border-[#6366F1] focus:outline-none"
                      />
                    </div>
                  </div>
                </section>

                {/* Matriz de políticas de sobrescritura */}
                <section className="rounded-xl border border-[#1C212E] bg-[#11141C] p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-4">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-100">
                        Política de sobrescritura por campo
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Controla qué fuente gana cuando llegan múltiples enriquecimientos.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      {POLICY_FIELDS.map((field) => (
                        <div
                          key={field.key}
                          className="flex items-center justify-between gap-3 rounded-lg border border-[#1C212E] bg-[#090B10] px-3.5 py-2.5"
                        >
                          <span className="text-xs font-medium text-slate-200">
                            {field.label}
                          </span>
                          <select
                            value={
                              rules.fieldPolicies?.[field.key] ??
                              "protect_human_verified"
                            }
                            onChange={(e) =>
                              setRules({
                                ...rules,
                                fieldPolicies: {
                                  ...rules.fieldPolicies,
                                  [field.key]: e.target.value as OverwritePolicy,
                                },
                              })
                            }
                            className="rounded-md border border-[#1C212E] bg-[#11141C] px-2.5 py-1 text-xs text-slate-200 focus:border-[#6366F1] focus:outline-none"
                          >
                            {OVERWRITE_POLICIES.map((pol) => (
                              <option key={pol.value} value={pol.value}>
                                {pol.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveRulesAndEvaluate}
                    disabled={savingRules}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#6366F1] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${savingRules ? "animate-spin" : ""}`}
                    />
                    {savingRules
                      ? "Guardando y evaluando..."
                      : "Guardar reglas y re-evaluar"}
                  </button>
                </section>
              </div>

              {/* Firewall de Supresión */}
              <section className="rounded-xl border border-[#1C212E] bg-[#11141C] p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    Firewall de Supresión
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Bloquea dominios o emails de clientes activos, opt-out y competidores antes de entrar al CRM o salir en secuencias.
                  </p>
                </div>

                <form
                  onSubmit={handleAddSuppression}
                  className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
                >
                  <select
                    value={newMatchType}
                    onChange={(e) =>
                      setNewMatchType(e.target.value as SuppressionMatchType)
                    }
                    className="rounded-lg border border-[#1C212E] bg-[#090B10] px-3 py-2 text-xs text-slate-200 focus:border-[#6366F1] focus:outline-none"
                  >
                    <option value="domain">Dominio</option>
                    <option value="email">Email</option>
                  </select>

                  <input
                    type="text"
                    value={newMatchValue}
                    onChange={(e) => setNewMatchValue(e.target.value)}
                    placeholder={
                      newMatchType === "domain"
                        ? "ejemplo-cliente.io"
                        : "persona@empresa.com"
                    }
                    className="flex-1 rounded-lg border border-[#1C212E] bg-[#090B10] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#6366F1] focus:outline-none"
                  />

                  <select
                    value={newReason}
                    onChange={(e) =>
                      setNewReason(e.target.value as SuppressionReason)
                    }
                    className="rounded-lg border border-[#1C212E] bg-[#090B10] px-3 py-2 text-xs text-slate-200 focus:border-[#6366F1] focus:outline-none"
                  >
                    <option value="existing_customer">Cliente existente</option>
                    <option value="opt_out">Opt-out / Baja</option>
                    <option value="competitor">Competidor</option>
                    <option value="hard_bounce">Rebote duro</option>
                  </select>

                  <button
                    type="submit"
                    disabled={addingSuppression || !newMatchValue.trim()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#6366F1] px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Añadir regla
                  </button>
                </form>

                <div className="divide-y divide-[#1C212E] rounded-xl border border-[#1C212E] bg-[#090B10]">
                  {suppressionEntries.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-slate-500">
                      Sin entradas en el firewall.
                    </div>
                  ) : (
                    suppressionEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-mono text-slate-200">
                            {entry.matchValue}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            ({entry.matchType === "domain" ? "Dominio" : "Email"})
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-rose-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                            {REASON_LABELS[entry.reason] ?? entry.reason}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSuppression(entry.id)}
                          className="rounded p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                          aria-label={`Eliminar ${entry.matchValue}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      ) : null}

      {/* TAB 3: Auditoría */}
      {activeTab === "auditoria" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {AUDIT_ACTIONS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setActionFilter(item.key)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  actionFilter === item.key
                    ? "border-[#6366F1]/60 bg-[#6366F1]/15 text-indigo-200"
                    : "border-[#1C212E] bg-[#11141C] text-slate-400 hover:text-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={auditQuery}
              onChange={(e) => setAuditQuery(e.target.value)}
              placeholder="Buscar por email, actor o resumen..."
              className="w-full rounded-lg border border-[#1C212E] bg-[#11141C] py-2 pl-9 pr-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#6366F1] focus:outline-none"
            />
            {auditQuery ? (
              <button
                type="button"
                onClick={() => setAuditQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="divide-y divide-[#1C212E] rounded-xl border border-[#1C212E] bg-[#11141C]">
            {loadingAudit ? (
              <div className="px-5 py-10 text-center text-xs text-slate-500">
                Cargando historial de auditoría...
              </div>
            ) : logs.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-slate-500">
                No hay eventos de auditoría para este filtro.
              </div>
            ) : (
              logs.map((entry) => {
                const hasDiff =
                  entry.diff && Object.keys(entry.diff).length > 0;
                const expanded = Boolean(expandedAudit[entry.id]);
                return (
                  <div key={entry.id} className="px-5 py-3.5 space-y-2">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5 text-xs">
                          <span className="font-mono text-[11px] text-indigo-300">
                            {entry.action}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {entry.actor}
                          </span>
                          {entry.leadEmail ? (
                            <Link
                              href={`/leads?q=${encodeURIComponent(entry.leadEmail)}`}
                              className="font-mono text-[11px] text-slate-200 hover:text-indigo-300"
                            >
                              {entry.leadEmail}
                            </Link>
                          ) : null}
                        </div>
                        <p className="text-xs text-slate-300">{entry.summary}</p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {hasDiff ? (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedAudit((prev) => ({
                                ...prev,
                                [entry.id]: !prev[entry.id],
                              }))
                            }
                            className="inline-flex items-center gap-1 rounded border border-[#1C212E] bg-[#090B10] px-2 py-0.5 font-mono text-[11px] text-slate-300 hover:text-white cursor-pointer"
                          >
                            {expanded ? (
                              <ChevronDown className="h-3 w-3" />
                            ) : (
                              <ChevronRight className="h-3 w-3" />
                            )}
                            Ver diff
                          </button>
                        ) : null}
                        <span className="font-mono text-[11px] text-slate-500">
                          {formatAuditTime(entry.createdAt)}
                        </span>
                      </div>
                    </div>

                    {hasDiff && expanded ? (
                      <pre className="overflow-auto rounded-lg border border-[#1C212E] bg-[#090B10] p-3 font-mono text-[11px] text-slate-300">
                        {JSON.stringify(entry.diff, null, 2)}
                      </pre>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}

export default function GobernanzaPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Gobernanza y CRM">
          <div className="py-16 text-center text-xs text-slate-500">
            Cargando gobernanza...
          </div>
        </AppShell>
      }
    >
      <GobernanzaContent />
    </Suspense>
  );
}
