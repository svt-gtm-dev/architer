#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const SUPPORTED_CRMS = ["hubspot", "salesforce", "pipedrive", "attio", "zoho"];
const SUPPORTED_AGENT_TARGETS = ["claude-code", "codex", "antigravity"];

function printHelp() {
  const helpText = `Architer CLI — Gobernanza GTM AI-Native y Contratos CRM

Uso:
  architer <comando> [subcomando/args] [opciones]

Comandos:
  status                                          Resumen de estado y métricas del workspace
  sources                                         Lista las 14 plataformas de prospección soportadas
  schema show                                     Muestra el contrato CRM activo y mapeo de campos
  schema set --crm <crm>                          Cambia el CRM activo (${SUPPORTED_CRMS.join("|")})
  leads list [--status <st>] [--q <query>]        Lista leads en staging con filtros
  leads get <id> [--crm <crm>]                    Inspecciona lead, linaje, contexto IA y CrmSyncBundle
  ingest --source <platform> (--file <p> | --stdin) [--dry-run]
                                                  Ingesta/normaliza payload de plataforma (soporta dry-run)
  gates eval                                      Re-evalúa todos los gates de gobernanza
  promote <id> [--crm <crm>] [--actor <a>] [--dry-run]
                                                  Promueve un lead crm_ready al CRM destino
  agent-setup --target <claude-code|codex|antigravity>
                                                  Genera instrucciones de integración para agentes IA

Opciones globales:
  --url <url>        Override de ARCHITER_API_URL (default: http://localhost:3000)
  --json             Salida JSON estructurada legible por máquina
  --help, -h         Muestra esta ayuda

Variables de entorno:
  ARCHITER_API_URL       URL base de Architer (ej. https://architer-architer.vercel.app)
  ARCHITER_API_KEY       Clave opcional enviada en header x-architer-key
  VERCEL_BYPASS_TOKEN    Token opcional enviado en header x-vercel-protection-bypass
`;
  process.stdout.write(helpText);
}

function parseArgs(argv) {
  const positionals = [];
  const flags = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--help" || token === "-h") {
      flags.help = true;
      continue;
    }
    if (token.startsWith("--")) {
      const eqIdx = token.indexOf("=");
      if (eqIdx !== -1) {
        const key = token.slice(2, eqIdx);
        const val = token.slice(eqIdx + 1);
        flags[key] = val;
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("--")) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positionals.push(token);
    }
  }

  return { positionals, flags };
}

function getBaseUrl(flags) {
  const raw =
    (typeof flags.url === "string" && flags.url.trim()) ||
    process.env.ARCHITER_API_URL?.trim() ||
    "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

function buildHeaders(hasBody = false) {
  const headers = {
    Accept: "application/json",
  };
  if (hasBody) {
    headers["Content-Type"] = "application/json";
  }
  const apiKey =
    process.env.ARCHITER_API_KEY?.trim() ||
    process.env.ARCHITER_INGEST_API_KEY?.trim();
  if (apiKey) {
    headers["x-architer-key"] = apiKey;
  }
  const bypassToken = process.env.VERCEL_BYPASS_TOKEN?.trim();
  if (bypassToken) {
    headers["x-vercel-protection-bypass"] = bypassToken;
  }
  return headers;
}

async function apiRequest(baseUrl, apiPath, options = {}) {
  const method = options.method ?? "GET";
  const hasBody = options.body !== undefined;
  const response = await fetch(`${baseUrl}${apiPath}`, {
    method,
    headers: buildHeaders(hasBody),
    ...(hasBody ? { body: JSON.stringify(options.body) } : {}),
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!response.ok) {
    const errMsg =
      (data && typeof data === "object" && (data.error || data.message)) ||
      `HTTP ${response.status} ${response.statusText}`;
    const err = new Error(errMsg);
    err.status = response.status;
    err.payload = data;
    throw err;
  }

  return data;
}

function readStdinSync() {
  return fs.readFileSync(0, "utf8");
}

function buildAgentSetupPayload(target, baseUrl) {
  const normalized = target.trim().toLowerCase();
  if (!SUPPORTED_AGENT_TARGETS.includes(normalized)) {
    throw new Error(
      `Target inválido "${target}". Usa uno de: ${SUPPORTED_AGENT_TARGETS.join(", ")}`
    );
  }

  if (normalized === "claude-code") {
    return {
      target: "claude-code",
      file: "CLAUDE.md",
      apiUrl: baseUrl,
      snippet: `# Architer GTM Governance Rules (Claude Code)

- Nunca envíes JSON crudo de Clay, Enigma, Apollo, Lemlist o Common Room directamente a HubSpot, Salesforce, Pipedrive, Attio o Zoho.
- Configura el entorno:
  export ARCHITER_API_URL="${baseUrl}"
- Antes de sincronizar prospectos, valida y normaliza con:
  npx architer ingest --source clay --file ./payload.json --dry-run --json
- Inspecciona contrato CRM, notas IA y bloqueos humanos:
  npx architer leads get <leadId> --crm hubspot --json
- Promueve únicamente leads en estado \`crm_ready\` sin \`schemaWarnings\`:
  npx architer promote <leadId> --crm hubspot --json
`,
    };
  }

  if (normalized === "codex") {
    return {
      target: "codex",
      file: "AGENTS.md",
      apiUrl: baseUrl,
      snippet: `### Architer GTM Data & CRM Contract (OpenAI Codex)

- Fuente de verdad de tipos: \`src/types/architer.ts\` (\`CrmSchemaContract\`, \`CrmSyncBundle\`, \`AiProspectingContext\`).
- Usa \`ARCHITER_API_URL="${baseUrl}"\` y ejecuta comandos siempre con \`--json\`.
- Flujo obligatorio:
  1. \`npx architer schema show --json\` para leer el contrato CRM activo.
  2. \`npx architer ingest --source <platform> --file <json> --dry-run --json\` para validar sin mutar estado.
  3. \`npx architer leads list --status crm_ready --json\` y \`npx architer promote <id> --dry-run --json\`.
- Todo contexto IA no mapeado a propiedades CRM debe viajar en la Nota IA (\`crmBundle.requests\`).
`,
    };
  }

  return {
    target: "antigravity",
    file: ".agent/skills/architer-gtm/SKILL.md",
    apiUrl: baseUrl,
    snippet: `---
name: architer-gtm
description: Opera Architer via CLI para ingesta multi-plataforma, triaje de cuarentena y promoción segura a CRM.
---

# Flujo Antigravity con Architer

1. Verifica estado y contrato CRM:
   \`npx architer status --json\`
   \`npx architer schema show --json\`
2. Normaliza señales de plataformas (\`clay\`, \`enigma\`, \`lemlist\`, \`apollo\`, \`common_room\`, etc.):
   \`npx architer ingest --source <platform> --file <archivo.json> --json\`
3. Revisa leads en cuarentena y re-evalúa gates:
   \`npx architer leads list --status quarantined --json\`
   \`npx architer gates eval --json\`
4. Genera y verifica el \`CrmSyncBundle\` antes de ejecutar llamadas al CRM destino:
   \`npx architer promote <leadId> --dry-run --json\`
   \`npx architer promote <leadId> --json\`
`,
  };
}

function printOutput(data, asJson, humanFormatter) {
  if (asJson) {
    process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
    return;
  }
  if (humanFormatter) {
    process.stdout.write(`${humanFormatter(data)}\n`);
  } else {
    process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
  }
}

async function run() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  const asJson = Boolean(flags.json);

  if (flags.help || positionals.length === 0) {
    printHelp();
    process.exit(0);
  }

  const baseUrl = getBaseUrl(flags);
  const [cmd, sub, arg3] = positionals;

  if (cmd === "status") {
    const [overview, manifest] = await Promise.all([
      apiRequest(baseUrl, "/api/v1/overview"),
      apiRequest(baseUrl, "/api/v1/agent/manifest"),
    ]);
    printOutput(
      {
        status: "ok",
        apiUrl: baseUrl,
        storageMode: overview.storageMode,
        targetCrm: overview.targetCrm,
        kpis: overview.kpis,
        funnel: overview.funnel,
        supportedPlatformsCount: manifest.supportedPlatforms?.length ?? 14,
      },
      asJson,
      (d) =>
        [
          `Architer Status (${d.apiUrl})`,
          `  Modo almacenamiento : ${d.storageMode}`,
          `  CRM activo          : ${String(d.targetCrm).toUpperCase()}`,
          `  Total en staging    : ${d.kpis.totalStaged}`,
          `  Listos CRM          : ${d.kpis.crmReady}`,
          `  Promovidos          : ${d.kpis.promoted}`,
          `  Cuarentena          : ${d.kpis.quarantined}`,
          `  Obsoletos (stale)   : ${d.kpis.stale}`,
          `  Suprimidos          : ${d.kpis.suppressed}`,
        ].join("\n")
    );
    return;
  }

  if (cmd === "sources") {
    const data = await apiRequest(baseUrl, "/api/v1/sources");
    printOutput(data, asJson, (d) =>
      [
        `Plataformas soportadas (${d.platforms.length}):`,
        ...d.platforms.map(
          (p) => `  - ${p.id.padEnd(13)} [${p.category}] ${p.name} — ${p.tagline}`
        ),
      ].join("\n")
    );
    return;
  }

  if (cmd === "schema") {
    if (sub === "show") {
      const data = await apiRequest(baseUrl, "/api/v1/crm-schema");
      printOutput(data, asJson, (d) =>
        [
          `CRM activo: ${d.contract.crm.toUpperCase()} (${d.contract.objectType})`,
          `Mapeos (${d.contract.fieldMappings.length}):`,
          ...d.contract.fieldMappings.map(
            (m) =>
              `  - ${m.architerField} -> ${m.crmProperty}${m.required ? " [requerido]" : ""}${
                m.defaultValue ? ` (default="${m.defaultValue}")` : ""
              }`
          ),
          `Notas IA habilitadas: ${d.contract.noteConfig.enabled ? "sí" : "no"}`,
        ].join("\n")
      );
      return;
    }

    if (sub === "set") {
      const crm = typeof flags.crm === "string" ? flags.crm.trim().toLowerCase() : "";
      if (!SUPPORTED_CRMS.includes(crm)) {
        throw new Error(
          `Debes indicar --crm válido (${SUPPORTED_CRMS.join("|")}).`
        );
      }
      const data = await apiRequest(baseUrl, "/api/v1/crm-schema", {
        method: "PATCH",
        body: { presetCrm: crm },
      });
      printOutput(
        data,
        asJson,
        (d) =>
          `Contrato CRM actualizado a ${d.contract.crm.toUpperCase()} (${d.contract.objectType}).`
      );
      return;
    }

    throw new Error(`Subcomando schema desconocido "${sub ?? ""}". Usa: schema show | schema set --crm <crm>`);
  }

  if (cmd === "leads") {
    if (sub === "list") {
      const params = new URLSearchParams();
      if (typeof flags.status === "string") params.set("status", flags.status);
      if (typeof flags.q === "string") params.set("q", flags.q);
      const qs = params.toString();
      const data = await apiRequest(
        baseUrl,
        `/api/v1/leads${qs ? `?${qs}` : ""}`
      );
      printOutput(data, asJson, (d) =>
        [
          `Leads (${d.total}):`,
          ...d.leads.map(
            (l) =>
              `  - ${l.id} | ${l.status.padEnd(11)} | ${l.fullName} <${l.email ?? "sin-email"}> | ${l.companyName} (${l.sourcePlatform ?? "manual"})`
          ),
        ].join("\n")
      );
      return;
    }

    if (sub === "get") {
      const id = arg3;
      if (!id) throw new Error("Uso: architer leads get <id> [--crm <crm>]");
      const params = new URLSearchParams();
      if (typeof flags.crm === "string") params.set("crm", flags.crm);
      const qs = params.toString();
      const data = await apiRequest(
        baseUrl,
        `/api/v1/leads/${encodeURIComponent(id)}${qs ? `?${qs}` : ""}`
      );
      printOutput(data, asJson, (d) =>
        [
          `Lead: ${d.lead.fullName} (${d.lead.id})`,
          `  Estado        : ${d.lead.status} | Confianza: ${d.lead.confidenceScore}/100 | Teléfono: ${d.lead.phoneScore}/100`,
          `  Plataforma    : ${d.lead.sourcePlatform ?? "N/A"}`,
          `  CRM Preview   : ${d.crmBundle.crm.toUpperCase()} (${d.crmBundle.requests.length} pasos API)`,
          `  Warnings      : ${d.crmBundle.schemaWarnings.length ? d.crmBundle.schemaWarnings.join("; ") : "Ninguno"}`,
        ].join("\n")
      );
      return;
    }

    throw new Error(`Subcomando leads desconocido "${sub ?? ""}". Usa: leads list | leads get <id>`);
  }

  if (cmd === "ingest") {
    const source =
      (typeof flags.source === "string" && flags.source.trim()) ||
      (typeof flags.platform === "string" && flags.platform.trim()) ||
      undefined;
    const dryRun = Boolean(flags["dry-run"] || flags.dryRun);

    let rawText = "";
    if (typeof flags.file === "string") {
      const resolved = path.resolve(process.cwd(), flags.file);
      rawText = fs.readFileSync(resolved, "utf8");
    } else if (flags.stdin) {
      rawText = readStdinSync();
    } else {
      throw new Error("Debes especificar --file <ruta> o --stdin para ingest.");
    }

    let payload = JSON.parse(rawText);
    if (Array.isArray(payload)) {
      payload = { ...(source ? { source } : {}), leads: payload };
    } else if (payload && typeof payload === "object" && source && !payload.source && !payload.platform) {
      payload = { ...payload, source, platform: source };
    }

    const params = new URLSearchParams();
    if (source) params.set("platform", source);
    if (dryRun) params.set("dryRun", "true");
    const qs = params.toString();

    const data = await apiRequest(
      baseUrl,
      `/api/v1/ingest${qs ? `?${qs}` : ""}`,
      {
        method: "POST",
        body: payload,
      }
    );

    printOutput(data, asJson, (d) =>
      [
        `Ingest ${d.dryRun ? "(DRY-RUN)" : ""} completado:`,
        `  Total: ${d.summary.total} | Creados: ${d.summary.created} | Actualizados: ${d.summary.updated} | No-op: ${d.summary.dedupedNoop} | Suprimidos: ${d.summary.suppressed} | Bloqueos overwrite: ${d.summary.overwritesBlocked}`,
        ...d.results.map(
          (r) =>
            `  - ${r.lead.fullName} -> ${r.action} (${r.lead.status}) [${r.lead.id}]`
        ),
      ].join("\n")
    );
    return;
  }

  if (cmd === "gates") {
    if (sub === "eval") {
      const data = await apiRequest(baseUrl, "/api/v1/governance/evaluate", {
        method: "POST",
        body: {},
      });
      printOutput(data, asJson, (d) =>
        `Evaluados ${d.evaluated} leads. Transiciones de estado: ${d.transitions.length}.`
      );
      return;
    }
    throw new Error(`Subcomando gates desconocido "${sub ?? ""}". Usa: gates eval`);
  }

  if (cmd === "promote") {
    const id = sub;
    if (!id) throw new Error("Uso: architer promote <id> [--crm <crm>] [--dry-run]");
    const crm = typeof flags.crm === "string" ? flags.crm.trim().toLowerCase() : undefined;
    if (crm && !SUPPORTED_CRMS.includes(crm)) {
      throw new Error(`CRM inválido "${crm}". Usa: ${SUPPORTED_CRMS.join("|")}`);
    }
    const dryRun = Boolean(flags["dry-run"] || flags.dryRun);
    const actor =
      typeof flags.actor === "string" ? flags.actor.trim() : "architer-cli";

    if (dryRun) {
      const qs = crm ? `?crm=${encodeURIComponent(crm)}` : "";
      const detail = await apiRequest(
        baseUrl,
        `/api/v1/leads/${encodeURIComponent(id)}${qs}`
      );
      const blockers = detail.lead.gateResults.filter(
        (g) => g.severity === "blocker" && !g.passed
      );
      const preview = {
        dryRun: true,
        leadId: detail.lead.id,
        status: detail.lead.status,
        readyToPromote:
          blockers.length === 0 &&
          detail.lead.status !== "suppressed" &&
          detail.lead.status !== "stale",
        blockers,
        crmBundle: detail.crmBundle,
      };
      printOutput(preview, asJson, (d) =>
        [
          `Dry-Run Promote (${d.crmBundle.crm.toUpperCase()}) — ${detail.lead.fullName}`,
          `  Listo para promover: ${d.readyToPromote ? "sí" : "no"}`,
          `  Bloqueadores       : ${d.blockers.length ? d.blockers.map((b) => b.reason).join("; ") : "ninguno"}`,
          `  Pasos API CRM      : ${d.crmBundle.requests.length}`,
        ].join("\n")
      );
      return;
    }

    const data = await apiRequest(
      baseUrl,
      `/api/v1/leads/${encodeURIComponent(id)}/promote`,
      {
        method: "POST",
        body: {
          ...(crm ? { targetCrm: crm } : {}),
          actor,
        },
      }
    );
    printOutput(data, asJson, (d) =>
      `Lead ${d.lead.fullName} promovido a ${String(d.targetCrm).toUpperCase()} (${d.crmBundle?.requests?.length ?? 1} pasos API).`
    );
    return;
  }

  if (cmd === "agent-setup") {
    const target = typeof flags.target === "string" ? flags.target : "";
    if (!target) {
      throw new Error(
        `Debes especificar --target (${SUPPORTED_AGENT_TARGETS.join("|")}).`
      );
    }
    const setup = buildAgentSetupPayload(target, baseUrl);
    printOutput(setup, asJson, (d) => d.snippet);
    return;
  }

  throw new Error(`Comando desconocido "${cmd}". Ejecuta "architer --help" para ver opciones.`);
}

run().catch((err) => {
  const wantsJson = process.argv.includes("--json");
  if (wantsJson) {
    process.stderr.write(
      `${JSON.stringify(
        {
          error: err instanceof Error ? err.message : String(err),
          ...(err.status ? { status: err.status } : {}),
          ...(err.payload ? { details: err.payload } : {}),
        },
        null,
        2
      )}\n`
    );
  } else {
    process.stderr.write(
      `Error: ${err instanceof Error ? err.message : String(err)}\n`
    );
  }
  process.exit(1);
});
