"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Copy,
  RefreshCw,
  Terminal,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { CrmTargetBadge } from "@/components/layout/Badges";
import type {
  AuditLogAction,
  AuditLogEntry,
  CrmTarget,
  GovernanceRuleConfig,
} from "@/types/architer";

interface OverviewResponse {
  storageMode: "supabase" | "demo";
  targetCrm: CrmTarget;
  kpis: {
    totalStaged: number;
    crmReady: number;
    promoted: number;
    quarantined: number;
    stale: number;
    suppressed: number;
    crmBloatPrevented: number;
    estMonthlySavingsUsd: number;
    creditsSaved: number;
  };
  funnel: {
    totalIngested: number;
    passedNormalization: number;
    passedGates: number;
    promotedToCrm: number;
    quarantined: number;
    suppressed: number;
  };
  recentAudit: AuditLogEntry[];
  rules: GovernanceRuleConfig;
}

interface EvaluateResponse {
  evaluated: number;
  transitions:
    | Array<{
        leadId: string;
        fullName?: string;
        email?: string | null;
        from: string;
        to: string;
      }>
    | number;
  summary: string | Record<string, unknown>;
}

const AUDIT_ACTION_LABELS: Record<
  AuditLogAction,
  { label: string; dot: string; text: string }
> = {
  promoted_crm: {
    label: "Promovido CRM",
    dot: "bg-[#6366F1]",
    text: "text-indigo-300",
  },
  overwrite_blocked: {
    label: "Sobrescritura bloqueada",
    dot: "bg-amber-400",
    text: "text-amber-300",
  },
  suppressed: {
    label: "Suprimido",
    dot: "bg-rose-400",
    text: "text-rose-300",
  },
  quarantined: {
    label: "Cuarentena",
    dot: "bg-amber-400",
    text: "text-amber-300",
  },
  sdr_flagged: {
    label: "Reporte SDR",
    dot: "bg-rose-400",
    text: "text-rose-300",
  },
  field_locked: {
    label: "Campo bloqueado",
    dot: "bg-emerald-400",
    text: "text-emerald-300",
  },
  field_updated: {
    label: "Campo actualizado",
    dot: "bg-sky-400",
    text: "text-sky-300",
  },
  ingested: {
    label: "Ingestado",
    dot: "bg-slate-400",
    text: "text-slate-300",
  },
  gate_evaluated: {
    label: "Reglas evaluadas",
    dot: "bg-[#6366F1]",
    text: "text-indigo-200",
  },
  rule_updated: {
    label: "Regla actualizada",
    dot: "bg-purple-400",
    text: "text-purple-300",
  },
};

function formatRelativeTimeEs(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `hace ${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `hace ${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `hace ${diffHr}h`;
  return `hace ${Math.floor(diffHr / 24)}d`;
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [evalBanner, setEvalBanner] = useState<string | null>(null);
  const [copiedCli, setCopiedCli] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch("/api/v1/overview", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Error al cargar resumen (${res.status})`);
      }
      const json: OverviewResponse = await res.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar resumen");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function handleReEvaluate() {
    setEvaluating(true);
    setEvalBanner(null);
    try {
      const res = await fetch("/api/v1/governance/evaluate", {
        method: "POST",
      });
      if (!res.ok) {
        throw new Error(`Error al re-evaluar (${res.status})`);
      }
      const result: EvaluateResponse = await res.json();
      const transitionCount = Array.isArray(result.transitions)
        ? result.transitions.length
        : typeof result.transitions === "number"
          ? result.transitions
          : 0;
      setEvalBanner(
        `Evaluados ${result.evaluated} registros — ${transitionCount} cambio${transitionCount === 1 ? "" : "s"} de estado.`
      );
      await loadOverview();
    } catch (err) {
      setEvalBanner(
        err instanceof Error ? err.message : "No se pudieron re-evaluar las reglas"
      );
    } finally {
      setEvaluating(false);
    }
  }

  async function handleCopyCli() {
    try {
      await navigator.clipboard.writeText("npx architer leads list --json");
      setCopiedCli(true);
      setTimeout(() => setCopiedCli(false), 1800);
    } catch {
      // Ignorar si el navegador bloquea el portapapeles
    }
  }

  const kpis = data?.kpis;
  const funnel = data?.funnel;
  const blockedTotal = kpis
    ? kpis.crmBloatPrevented ?? kpis.quarantined + kpis.stale + kpis.suppressed
    : 0;

  return (
    <AppShell
      storageMode={data?.storageMode}
      targetCrm={data?.targetCrm}
      title="Resumen"
      subtitle="Capa previa al CRM para validar, proteger y enriquecer leads antes de sincronizarlos."
      actions={
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleReEvaluate}
            disabled={evaluating || loading}
            className="inline-flex items-center gap-2 rounded-lg border border-[#1C212E] bg-[#11141C] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#6366F1] ${evaluating ? "animate-spin" : ""}`}
            />
            {evaluating ? "Evaluando..." : "Re-evaluar reglas"}
          </button>
          <Link
            href="/leads"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-indigo-500"
          >
            Ver leads
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      }
    >
      {evalBanner ? (
        <div className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-[#6366F1]/35 bg-[#11141C] px-4 py-3 text-xs text-indigo-200">
          <span>{evalBanner}</span>
          <button
            type="button"
            onClick={() => setEvalBanner(null)}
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

      {/* 4 KPIs minimalistas */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          href="/leads"
          className="rounded-xl border border-[#1C212E] bg-[#11141C] p-5 transition hover:border-slate-700"
        >
          <div className="text-xs font-medium text-slate-400">En Staging</div>
          <div className="mt-3 font-mono text-3xl font-semibold text-slate-100 tabular-nums">
            {loading ? "—" : kpis?.totalStaged ?? 0}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Registros gobernados antes del CRM
          </p>
        </Link>

        <Link
          href="/leads?status=crm_ready"
          className="rounded-xl border border-[#1C212E] bg-[#11141C] p-5 transition hover:border-emerald-500/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">
              Listos para CRM
            </span>
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
          </div>
          <div className="mt-3 font-mono text-3xl font-semibold text-emerald-400 tabular-nums">
            {loading ? "—" : kpis?.crmReady ?? 0}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Email, teléfono y vigencia aprobados
          </p>
        </Link>

        <Link
          href="/leads?status=quarantined"
          className="rounded-xl border border-[#1C212E] bg-[#11141C] p-5 transition hover:border-amber-500/40"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">
              Bloqueados (CRM limpio)
            </span>
            <span className="h-2 w-2 rounded-full bg-amber-400" />
          </div>
          <div className="mt-3 font-mono text-3xl font-semibold text-amber-300 tabular-nums">
            {loading ? "—" : blockedTotal}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {kpis
              ? `${kpis.quarantined} cuarentena · ${kpis.stale} obsoletos · ${kpis.suppressed} suprimidos`
              : "Retenidos fuera del CRM"}
          </p>
        </Link>

        <Link
          href="/leads?status=promoted"
          className="rounded-xl border border-[#1C212E] bg-[#11141C] p-5 transition hover:border-[#6366F1]/50"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">
              Promovidos
            </span>
            {data?.targetCrm ? (
              <CrmTargetBadge target={data.targetCrm} />
            ) : null}
          </div>
          <div className="mt-3 font-mono text-3xl font-semibold text-indigo-300 tabular-nums">
            {loading ? "—" : kpis?.promoted ?? 0}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Sincronizados con propiedades y notas IA
          </p>
        </Link>
      </section>

      {/* Barra de pipeline en 1 fila */}
      <section className="mt-6 rounded-xl border border-[#1C212E] bg-[#11141C] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-slate-200">
            Flujo del pipeline
          </h2>
          {kpis ? (
            <span className="font-mono text-xs text-slate-400">
              {kpis.creditsSaved} créditos ahorrados por caché negativa
            </span>
          ) : null}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            {
              step: "1. Ingestados",
              value: funnel?.totalIngested ?? 0,
              accent: "text-slate-100",
            },
            {
              step: "2. Normalizados",
              value: funnel?.passedNormalization ?? 0,
              accent: "text-slate-100",
            },
            {
              step: "3. Listos CRM",
              value: (kpis?.crmReady ?? 0) + (kpis?.promoted ?? 0),
              accent: "text-emerald-300",
            },
            {
              step: "4. Promovidos",
              value: funnel?.promotedToCrm ?? kpis?.promoted ?? 0,
              accent: "text-indigo-300",
            },
          ].map((stage, idx) => (
            <div
              key={stage.step}
              className="flex items-center justify-between rounded-lg border border-[#1C212E] bg-[#090B10] px-4 py-3"
            >
              <div>
                <div className="text-[11px] text-slate-400">{stage.step}</div>
                <div
                  className={`mt-1 font-mono text-xl font-semibold tabular-nums ${stage.accent}`}
                >
                  {loading ? "—" : stage.value}
                </div>
              </div>
              {idx < 3 ? (
                <ArrowRight className="h-3.5 w-3.5 text-slate-600 hidden sm:block" />
              ) : null}
            </div>
          ))}
        </div>
      </section>

      {/* Franja compacta: Conecta tu LLM por CLI */}
      <section className="mt-6 flex flex-col gap-4 rounded-xl border border-[#1C212E] bg-[#11141C] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#1C212E] bg-[#090B10]">
            <Terminal className="h-4 w-4 text-[#6366F1]" />
          </div>
          <div>
            <h2 className="text-sm font-medium text-slate-100">
              Conecta tu LLM por CLI
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Opera Architer en JSON desde Claude Code, Codex y Antigravity.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-lg border border-[#1C212E] bg-[#090B10] px-3 py-1.5 font-mono text-xs text-slate-200">
            <span>npx architer leads list --json</span>
            <button
              type="button"
              onClick={handleCopyCli}
              className="text-slate-400 hover:text-white cursor-pointer"
              aria-label="Copiar comando CLI"
            >
              {copiedCli ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
          <Link
            href="/conectores"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C212E] bg-[#090B10] px-3 py-1.5 text-xs font-medium text-indigo-300 transition hover:border-[#6366F1]/50 hover:text-indigo-200"
          >
            Configurar conectores
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </section>

      {/* Actividad reciente minimalista (5 filas) */}
      <section className="mt-6 rounded-xl border border-[#1C212E] bg-[#11141C]">
        <div className="flex items-center justify-between border-b border-[#1C212E] px-5 py-3.5">
          <h2 className="text-sm font-medium text-slate-200">
            Actividad reciente
          </h2>
          <Link
            href="/gobernanza?tab=auditoria"
            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
          >
            Ver auditoría completa
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="divide-y divide-[#1C212E]">
          {loading ? (
            <div className="px-5 py-8 text-center text-xs text-slate-500">
              Cargando actividad...
            </div>
          ) : !data?.recentAudit?.length ? (
            <div className="px-5 py-8 text-center text-xs text-slate-500">
              Sin eventos registrados todavía.
            </div>
          ) : (
            data.recentAudit.slice(0, 5).map((entry) => {
              const meta = AUDIT_ACTION_LABELS[entry.action] ?? {
                label: entry.action,
                dot: "bg-slate-400",
                text: "text-slate-300",
              };
              return (
                <div
                  key={entry.id}
                  className="flex flex-col gap-1.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${meta.text}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                        {meta.label}
                      </span>
                      {entry.leadEmail ? (
                        <Link
                          href={`/leads?q=${encodeURIComponent(entry.leadEmail)}`}
                          className="font-mono text-slate-300 hover:text-indigo-300"
                        >
                          {entry.leadEmail}
                        </Link>
                      ) : null}
                      <span className="font-mono text-[11px] text-slate-500">
                        · {entry.actor}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400 truncate">
                      {entry.summary}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 shrink-0">
                    {formatRelativeTimeEs(entry.createdAt)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </section>
    </AppShell>
  );
}
