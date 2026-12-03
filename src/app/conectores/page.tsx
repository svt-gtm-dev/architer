"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Play,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  Upload,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  EmailStatusBadge,
  LeadStatusBadge,
  PhoneScoreMeter,
} from "@/components/layout/Badges";
import type {
  EmailStatus,
  IngestLeadInput,
  IngestResult,
  ProspectingCategory,
  ProspectingPlatformInfo,
  StagedLead,
} from "@/types/architer";

type AgentTarget = "claude-code" | "codex" | "antigravity";
type CategoryFilter = "all" | ProspectingCategory;
type IngestTab = "webhook" | "csv";

interface IngestSummary {
  total: number;
  created: number;
  updated: number;
  dedupedNoop: number;
  suppressed: number;
  overwritesBlocked: number;
}

const AGENT_TABS: Array<{
  id: AgentTarget;
  label: string;
  configFile: string;
  setupCmd: string;
  promptSnippet: string;
}> = [
  {
    id: "claude-code",
    label: "Claude Code",
    configFile: "CLAUDE.md",
    setupCmd: "npx architer agent-setup --target claude-code",
    promptSnippet: `Usa Architer como puerta previa al CRM. Antes de sincronizar cualquier lead:
1. Ejecuta \`npx architer leads list --status crm_ready --json\`
2. Revisa \`npx architer crm preview <id> --json\` y valida que \`schemaWarnings\` esté vacío.
3. Nunca sobrescribas campos con \`lockedByHuman: true\`.`,
  },
  {
    id: "codex",
    label: "Codex",
    configFile: "AGENTS.md",
    setupCmd: "npx architer agent-setup --target codex",
    promptSnippet: `Reglas de gobernanza GTM (Architer):
- Ingiere payloads crudos con \`npx architer ingest --source <plataforma> --file leads.json --dry-run\`.
- Verifica compuertas de calidad y listas de supresión antes de promover al CRM.
- Mantén el contexto IA dentro de la Nota del CRM para evitar crear propiedades basura.`,
  },
  {
    id: "antigravity",
    label: "Antigravity",
    configFile: "SKILL.md / Workflow",
    setupCmd: "npx architer agent-setup --target antigravity",
    promptSnippet: `Flujo autónomo en Architer:
- Consulta inventario: \`npx architer status --json\`
- Inspecciona leads en cuarentena: \`npx architer leads list --status quarantined --json\`
- Promueve solo leads aprobados usando el contrato CRM activo.`,
  },
];

const CORE_CLI_COMMANDS = [
  "npx architer status --json",
  "npx architer leads list --json",
  "npx architer ingest --source clay --file leads.json --dry-run",
];

const CATEGORY_FILTERS: Array<{ key: CategoryFilter; label: string }> = [
  { key: "all", label: "Todas" },
  { key: "enrichment_ai", label: "Enriquecimiento IA" },
  { key: "b2b_database", label: "Bases B2B" },
  { key: "outbound_ai", label: "Outbound IA" },
  { key: "buying_signals", label: "Señales" },
];

const CATEGORY_LABELS: Record<ProspectingCategory, string> = {
  enrichment_ai: "Enriquecimiento IA",
  b2b_database: "Base B2B",
  outbound_ai: "Outbound IA",
  buying_signals: "Señales",
};

const SAMPLE_CSV = `first_name,last_name,email,phone,job_title,company_name,company_domain,linkedin_url,email_status,phone_score
Lucía,Mendoza,lucia.mendoza@nubefin.io,+34-612-890-112,VP DE REVENUE OPERATIONS,NubeFin,https://www.nubefin.io/es,https://linkedin.com/in/luciamendoza,verified,90
Mateo,Ríos,mateo.rios@acme-customer.io,+1-650-555-0190,Head of Sales,Acme Customer,acme-customer.io,https://linkedin.com/in/mateorios,verified,91
Sofía,Navarro,sofia.navarro@catchall-demo.co,+1-312-555-0122,Account Executive,CatchAll Demo,catchall-demo.co,,catch_all,42`;

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function normalizeEmailStatus(raw?: string): EmailStatus {
  const v = (raw ?? "").trim().toLowerCase();
  if (
    v === "verified" ||
    v === "catch_all" ||
    v === "invalid" ||
    v === "unverified"
  ) {
    return v;
  }
  return "unverified";
}

function parseCsvToLeads(csvText: string): IngestLeadInput[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const rows: IngestLeadInput[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const rowMap: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rowMap[h] = cols[idx] ?? "";
    });

    const phoneScoreNum = Number(rowMap.phone_score);
    const hasPhone = Boolean(rowMap.phone);

    rows.push({
      firstName: rowMap.first_name || undefined,
      lastName: rowMap.last_name || undefined,
      email: rowMap.email || undefined,
      phone: rowMap.phone || undefined,
      jobTitle: rowMap.job_title || undefined,
      companyName: rowMap.company_name || undefined,
      companyDomain: rowMap.company_domain || undefined,
      linkedinUrl: rowMap.linkedin_url || undefined,
      emailStatus: normalizeEmailStatus(rowMap.email_status),
      phoneScore: Number.isFinite(phoneScoreNum)
        ? Math.max(0, Math.min(100, phoneScoreNum))
        : hasPhone
          ? 72
          : 0,
      source: "csv_import",
      platform: "csv_import",
    });
  }

  return rows;
}

const ACTION_ES: Record<
  IngestResult["action"],
  { label: string; dot: string; text: string }
> = {
  created: { label: "Creado", dot: "bg-emerald-400", text: "text-emerald-300" },
  updated: { label: "Actualizado", dot: "bg-[#6366F1]", text: "text-indigo-300" },
  deduped_noop: {
    label: "Sin cambios (dedupe)",
    dot: "bg-slate-400",
    text: "text-slate-300",
  },
  suppressed: {
    label: "Suprimido",
    dot: "bg-rose-400",
    text: "text-rose-300",
  },
};

export default function ConectoresPage() {
  const [activeAgent, setActiveAgent] = useState<AgentTarget>("claude-code");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [platforms, setPlatforms] = useState<ProspectingPlatformInfo[]>([]);
  const [loadingPlatforms, setLoadingPlatforms] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");

  const [ingestTab, setIngestTab] = useState<IngestTab>("webhook");
  const [lockedLead, setLockedLead] = useState<{
    email: string;
    firstName: string;
    lastName: string;
    companyName: string;
    companyDomain: string;
  }>({
    email: "elena.rostova@lattice.com",
    firstName: "Elena",
    lastName: "Rostova",
    companyName: "Lattice",
    companyDomain: "lattice.com",
  });
  const [suppressedDomain, setSuppressedDomain] = useState("acme-customer.io");

  const [jsonText, setJsonText] = useState("");
  const [dryRun, setDryRun] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [ingestError, setIngestError] = useState<string | null>(null);
  const [lastDryRun, setLastDryRun] = useState(false);
  const [results, setResults] = useState<IngestResult[]>([]);
  const [summary, setSummary] = useState<IngestSummary | null>(null);

  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const testerRef = useRef<HTMLDivElement | null>(null);

  const buildPresets = useCallback(() => {
    return [
      {
        id: "clay_ai",
        label: "Lead Clay + Señales IA",
        payload: {
          source: "clay",
          platform: "clay",
          firstName: "CARLA",
          lastName: "VEGA",
          email: "carla.vega@fintrack-demo.io",
          emailStatus: "verified",
          phone: "+34-688-310-445",
          phoneScore: 91,
          jobTitle: "VP OF REVENUE OPERATIONS",
          companyName: "FinTrack Demo",
          companyDomain: "https://www.fintrack-demo.io/es/pricing?utm=clay",
          linkedinUrl: "https://linkedin.com/in/carlavega",
          confidenceScore: 93,
          aiContext: {
            sourcePlatform: "clay",
            aiResearchSummary:
              "FinTrack amplió su equipo de ventas Enterprise en un 35% este trimestre y está migrando su flujo de enriquecimiento hacia HubSpot.",
            aiIcebreaker:
              "Vi que acaban de abrir 4 vacantes de RevOps en Madrid mientras consolidan su CRM.",
            buyingSignals: [
              "Contratando SDRs y RevOps",
              "Migración activa de pipeline B2B",
            ],
            painPoints: ["Sobrescritura de teléfonos verificados en CRM"],
            techStack: ["HubSpot", "Clay", "Snowflake"],
            intentScore: 89,
            recommendedAngle:
              "Mostrar cómo Architer frena registros catch-all y protege teléfonos humanos antes de sincronizar.",
          },
        },
      },
      {
        id: "overwrite_attack",
        label: "Ataque de sobrescritura",
        payload: {
          source: "apollo_waterfall",
          platform: "apollo",
          firstName: lockedLead.firstName,
          lastName: lockedLead.lastName,
          email: lockedLead.email,
          emailStatus: "verified",
          phone: "+1-555-000-0000",
          phoneScore: 68,
          jobTitle: "VP of Sales",
          companyName: lockedLead.companyName,
          companyDomain: lockedLead.companyDomain,
          confidenceScore: 76,
          signalReason: "Intento automático de sobrescritura desde waterfall",
        },
      },
      {
        id: "existing_customer",
        label: "Cliente existente",
        payload: {
          source: "lemlist",
          platform: "lemlist",
          firstName: "Daniel",
          lastName: "Torres",
          email: `director@${suppressedDomain}`,
          emailStatus: "verified",
          phone: "+1-415-555-0192",
          phoneScore: 88,
          jobTitle: "Head of Growth",
          companyName: "Acme Customer",
          companyDomain: suppressedDomain,
          confidenceScore: 90,
        },
      },
      {
        id: "quarantine",
        label: "Lead en Cuarentena",
        payload: {
          source: "instantly",
          platform: "instantly",
          firstName: "Tomás",
          lastName: "Herrera",
          email: "tomas@catchall-startup.co",
          emailStatus: "catch_all",
          phone: "+1-312-555-0148",
          phoneScore: 41,
          jobTitle: "Account Executive",
          companyName: "CatchAll Startup",
          companyDomain: "catchall-startup.co",
          confidenceScore: 54,
        },
      },
    ];
  }, [lockedLead, suppressedDomain]);

  useEffect(() => {
    fetch("/api/v1/sources", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.platforms) setPlatforms(data.platforms);
      })
      .catch(() => {})
      .finally(() => setLoadingPlatforms(false));

    fetch("/api/v1/leads", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const list: StagedLead[] = data?.leads ?? [];
        const withLock = list.find(
          (l) => l.email && l.fieldProvenance?.phone?.lockedByHuman
        );
        if (withLock && withLock.email) {
          setLockedLead({
            email: withLock.email,
            firstName: withLock.firstName,
            lastName: withLock.lastName,
            companyName: withLock.companyName,
            companyDomain: withLock.companyDomain ?? "lattice.com",
          });
        }
      })
      .catch(() => {});

    fetch("/api/v1/suppression", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const entries = data?.entries ?? [];
        const domainEntry = entries.find(
          (e: { matchType: string; matchValue: string }) =>
            e.matchType === "domain"
        );
        if (domainEntry?.matchValue) {
          setSuppressedDomain(domainEntry.matchValue);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!jsonText) {
      const firstPreset = buildPresets()[0];
      setJsonText(JSON.stringify(firstPreset.payload, null, 2));
    }
  }, [buildPresets, jsonText]);

  const filteredPlatforms = useMemo(() => {
    if (categoryFilter === "all") return platforms;
    return platforms.filter((p) => p.category === categoryFilter);
  }, [platforms, categoryFilter]);

  const parsedCsvLeads = useMemo(() => parseCsvToLeads(csvText), [csvText]);

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Ignorar errores de portapapeles
    }
  }

  function handleLoadPlatformPayload(platform: ProspectingPlatformInfo) {
    const payload = {
      source: platform.id,
      platform: platform.id,
      ...platform.samplePayload,
    };
    setIngestTab("webhook");
    setJsonText(JSON.stringify(payload, null, 2));
    setIngestError(null);
    testerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function submitIngest(payloadBody: unknown) {
    setSubmitting(true);
    setIngestError(null);
    try {
      const url = dryRun ? "/api/v1/ingest?dryRun=true" : "/api/v1/ingest";
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? `Error en /api/v1/ingest (${res.status})`);
      }
      setLastDryRun(Boolean(data.dryRun ?? dryRun));
      setResults(data.results ?? []);
      setSummary(data.summary ?? null);
    } catch (err) {
      setIngestError(
        err instanceof Error ? err.message : "Error al enviar ingesta"
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRunWebhook() {
    try {
      const parsed = JSON.parse(jsonText);
      await submitIngest(parsed);
    } catch (err) {
      setIngestError(
        err instanceof Error
          ? `JSON inválido: ${err.message}`
          : "El JSON ingresado no es válido"
      );
    }
  }

  async function handleRunCsv() {
    if (parsedCsvLeads.length === 0) {
      setIngestError("Pega un CSV con cabecera y al menos una fila de lead.");
      return;
    }
    await submitIngest({ source: "csv_import", leads: parsedCsvLeads });
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
  }

  const activeAgentInfo =
    AGENT_TABS.find((t) => t.id === activeAgent) ?? AGENT_TABS[0];
  const presets = buildPresets();

  return (
    <AppShell
      title="Conectores y CLI"
      subtitle="Conecta agentes LLM por terminal, explora los 14 conectores de prospección y prueba ingestas en vivo."
    >
      <div className="space-y-8">
        {/* 1. CLI AI-Native */}
        <section className="rounded-xl border border-[#1C212E] bg-[#11141C] p-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <Terminal className="h-4 w-4 text-[#6366F1]" />
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  CLI AI-Native
                </h2>
                <p className="text-xs text-slate-400">
                  Salidas deterministas en JSON para Claude Code, Codex y Antigravity.
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-lg border border-[#1C212E] bg-[#090B10] p-1">
              {AGENT_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveAgent(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                    activeAgent === tab.id
                      ? "bg-[#6366F1] text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Comandos rápidos */}
            <div className="space-y-2.5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Comandos principales
              </div>
              <div className="space-y-2">
                {CORE_CLI_COMMANDS.map((cmd, idx) => (
                  <div
                    key={cmd}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#1C212E] bg-[#090B10] px-3.5 py-2.5 font-mono text-xs text-slate-200"
                  >
                    <span className="truncate">{cmd}</span>
                    <button
                      type="button"
                      onClick={() => copyText(`cli-${idx}`, cmd)}
                      className="text-slate-400 hover:text-white shrink-0 cursor-pointer"
                      aria-label={`Copiar ${cmd}`}
                    >
                      {copiedKey === `cli-${idx}` ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Setup para el agente seleccionado */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Configuración ({activeAgentInfo.configFile})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      "agent-setup",
                      `${activeAgentInfo.setupCmd}\n\n${activeAgentInfo.promptSnippet}`
                    )
                  }
                  className="inline-flex items-center gap-1 text-[11px] text-indigo-300 hover:text-indigo-200 cursor-pointer"
                >
                  {copiedKey === "agent-setup" ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copiar setup
                    </>
                  )}
                </button>
              </div>
              <div className="rounded-lg border border-[#1C212E] bg-[#090B10] px-3.5 py-2 font-mono text-xs text-indigo-300">
                {activeAgentInfo.setupCmd}
              </div>
              <pre className="rounded-lg border border-[#1C212E] bg-[#090B10] p-3.5 font-mono text-[11px] leading-relaxed text-slate-300 whitespace-pre-wrap">
                {activeAgentInfo.promptSnippet}
              </pre>
            </div>
          </div>
        </section>

        {/* 2. Plataformas de Prospección (14 conectores) */}
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Plataformas de Prospección ({platforms.length || 14} conectores)
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Normalización automática y preservación de contexto IA en la Nota del CRM.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORY_FILTERS.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setCategoryFilter(cat.key)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    categoryFilter === cat.key
                      ? "border-[#6366F1]/60 bg-[#6366F1]/15 text-indigo-200"
                      : "border-[#1C212E] bg-[#11141C] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {loadingPlatforms ? (
            <div className="rounded-xl border border-[#1C212E] bg-[#11141C] py-10 text-center text-xs text-slate-500">
              Cargando catálogo de conectores...
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredPlatforms.map((platform) => (
                <div
                  key={platform.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#1C212E] bg-[#11141C] p-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-100">
                        {platform.name}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {CATEGORY_LABELS[platform.category] ?? platform.category}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-400">
                      {platform.tagline}
                    </p>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {platform.aiFields.slice(0, 3).map((field) => (
                        <span
                          key={field}
                          className="rounded border border-[#1C212E] bg-[#090B10] px-1.5 py-0.5 font-mono text-[10px] text-slate-400"
                        >
                          {field}
                        </span>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleLoadPlatformPayload(platform)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#1C212E] bg-[#090B10] px-3 py-1.5 text-xs font-medium text-indigo-300 transition hover:border-[#6366F1]/50 hover:text-indigo-200 cursor-pointer"
                  >
                    <Play className="h-3 w-3" />
                    Probar payload
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 3. Prueba de Ingesta (Webhook & CSV) */}
        <section
          ref={testerRef}
          className="rounded-xl border border-[#1C212E] bg-[#11141C] p-6 space-y-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#1C212E] pb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Prueba de Ingesta (Webhook y CSV)
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Simula o ejecuta `POST /api/v1/ingest` con protección contra sobrescrituras y compuertas.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={dryRun}
                  onChange={(e) => setDryRun(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-[#1C212E] bg-[#090B10] accent-[#6366F1]"
                />
                Dry-Run (solo validar)
              </label>

              <div className="inline-flex rounded-lg border border-[#1C212E] bg-[#090B10] p-1">
                <button
                  type="button"
                  onClick={() => setIngestTab("webhook")}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    ingestTab === "webhook"
                      ? "bg-[#6366F1] text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Webhook JSON
                </button>
                <button
                  type="button"
                  onClick={() => setIngestTab("csv")}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    ingestTab === "csv"
                      ? "bg-[#6366F1] text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  CSV Masivo
                </button>
              </div>
            </div>
          </div>

          {ingestTab === "webhook" ? (
            <div className="space-y-4">
              {/* 4 botones rápidos en español */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-400 mr-1">
                  Escenarios rápidos:
                </span>
                {presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setJsonText(JSON.stringify(preset.payload, null, 2));
                      setIngestError(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C212E] bg-[#090B10] px-3 py-1.5 text-xs text-slate-200 hover:border-[#6366F1]/50 cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3 text-[#6366F1]" />
                    {preset.label}
                  </button>
                ))}
              </div>

              <textarea
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                rows={12}
                spellCheck={false}
                aria-label="Editor JSON de ingesta"
                className="w-full rounded-xl border border-[#1C212E] bg-[#090B10] p-4 font-mono text-xs leading-relaxed text-slate-200 focus:border-[#6366F1] focus:outline-none"
              />

              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[11px] text-slate-500">
                  Endpoint: POST /api/v1/ingest{dryRun ? "?dryRun=true" : ""}
                </span>
                <button
                  type="button"
                  onClick={handleRunWebhook}
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#6366F1] px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  {submitting ? "Enviando..." : "Enviar a /api/v1/ingest"}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <FileSpreadsheet className="h-4 w-4 text-[#6366F1]" />
                  <span>
                    {parsedCsvLeads.length} lead
                    {parsedCsvLeads.length === 1 ? "" : "s"} detectados
                  </span>
                </div>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C212E] bg-[#090B10] px-3 py-1.5 text-xs text-slate-200 hover:border-slate-600 cursor-pointer">
                  <Upload className="h-3.5 w-3.5 text-[#6366F1]" />
                  Subir archivo .csv
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <textarea
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                rows={7}
                spellCheck={false}
                aria-label="Editor CSV de ingesta masiva"
                className="w-full rounded-xl border border-[#1C212E] bg-[#090B10] p-4 font-mono text-xs leading-relaxed text-slate-200 focus:border-[#6366F1] focus:outline-none"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleRunCsv}
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#6366F1] px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  {submitting
                    ? "Procesando lote..."
                    : "Enviar lote a /api/v1/ingest"}
                </button>
              </div>
            </div>
          )}

          {ingestError ? (
            <div className="rounded-xl border border-rose-500/35 bg-[#090B10] p-3.5 text-xs text-rose-300">
              {ingestError}
            </div>
          ) : null}

          {/* Visor estructurado de resultados */}
          {summary || results.length > 0 ? (
            <div className="space-y-4 border-t border-[#1C212E] pt-5">
              {lastDryRun ? (
                <div className="rounded-lg border border-[#6366F1]/35 bg-[#090B10] px-3.5 py-2 text-xs text-indigo-200">
                  Modo Dry-Run activo: los cambios se validaron sin guardarse en la base.
                </div>
              ) : null}

              {summary ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
                  {[
                    { label: "Total", val: summary.total, cls: "text-slate-100" },
                    {
                      label: "Creados",
                      val: summary.created,
                      cls: "text-emerald-300",
                    },
                    {
                      label: "Actualizados",
                      val: summary.updated,
                      cls: "text-indigo-300",
                    },
                    {
                      label: "Sin cambios",
                      val: summary.dedupedNoop,
                      cls: "text-slate-300",
                    },
                    {
                      label: "Suprimidos",
                      val: summary.suppressed,
                      cls: "text-rose-300",
                    },
                    {
                      label: "Bloqueos",
                      val: summary.overwritesBlocked,
                      cls: "text-amber-300",
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-lg border border-[#1C212E] bg-[#090B10] px-3 py-2.5"
                    >
                      <div className="text-[11px] text-slate-500">
                        {item.label}
                      </div>
                      <div
                        className={`mt-1 font-mono text-lg font-semibold tabular-nums ${item.cls}`}
                      >
                        {item.val}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="space-y-3">
                {results.map((res, idx) => {
                  const actionMeta = ACTION_ES[res.action];
                  const { lead } = res;
                  return (
                    <div
                      key={`${lead.id}-${idx}`}
                      className="rounded-xl border border-[#1C212E] bg-[#090B10] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${actionMeta.text}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${actionMeta.dot}`}
                            />
                            {actionMeta.label}
                          </span>
                          <span className="text-sm font-semibold text-slate-100">
                            {lead.fullName}
                          </span>
                          <LeadStatusBadge status={lead.status} size="xs" />
                          <EmailStatusBadge status={lead.emailStatus} size="xs" />
                        </div>
                        <PhoneScoreMeter
                          score={lead.phoneScore}
                          compact
                          locked={Boolean(
                            lead.fieldProvenance?.phone?.lockedByHuman
                          )}
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-400">
                        <span>{lead.email ?? "sin-email"}</span>
                        <span>·</span>
                        <span>{lead.companyDomain ?? "sin-dominio"}</span>
                        <span>·</span>
                        <span>{lead.normalizedTitle ?? lead.jobTitle}</span>
                      </div>

                      {res.overwritesBlocked.length > 0 ? (
                        <div className="rounded-lg border border-amber-500/35 bg-[#11141C] p-3 text-xs text-amber-200 space-y-1">
                          <div className="flex items-center gap-1.5 font-medium text-amber-300">
                            <ShieldAlert className="h-3.5 w-3.5" />
                            Sobrescrituras bloqueadas ({res.overwritesBlocked.length})
                          </div>
                          {res.overwritesBlocked.map((b, bIdx) => (
                            <div
                              key={bIdx}
                              className="font-mono text-[11px] text-amber-200/90"
                            >
                              {b.field} ← {b.incomingSource}: {b.reason}
                            </div>
                          ))}
                        </div>
                      ) : null}

                      {res.fieldsUpdated.length > 0 ? (
                        <div className="text-[11px] text-slate-400">
                          Campos actualizados:{" "}
                          <span className="font-mono text-slate-200">
                            {res.fieldsUpdated.join(", ")}
                          </span>
                        </div>
                      ) : null}

                      <div className="flex flex-wrap gap-3 pt-1">
                        {lead.gateResults.map((gate) => (
                          <span
                            key={gate.ruleKey}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400"
                            title={gate.reason}
                          >
                            {gate.passed ? (
                              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                            ) : gate.severity === "blocker" ? (
                              <XCircle className="h-3 w-3 text-rose-400" />
                            ) : (
                              <AlertTriangle className="h-3 w-3 text-amber-400" />
                            )}
                            {gate.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </AppShell>
  );
}
