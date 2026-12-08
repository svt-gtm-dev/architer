import fs from "node:fs";
import path from "node:path";
import type {
  CrmTarget,
  SdrFlagType,
  SuppressionMatchType,
  SuppressionReason,
} from "../types/architer.js";
import { ArchiterEngine } from "../engine/architer-engine.js";
import { parseIngestBody } from "../governance/schemas.js";

type ParsedArgs = {
  positional: string[];
  flags: Record<string, string | boolean>;
};

function parseArgs(argv: string[]): ParsedArgs {
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "-h") {
      flags.help = true;
      continue;
    }
    if (token.startsWith("--")) {
      const stripped = token.slice(2);
      const eqIdx = stripped.indexOf("=");
      if (eqIdx !== -1) {
        flags[stripped.slice(0, eqIdx)] = stripped.slice(eqIdx + 1);
      } else {
        const next = argv[i + 1];
        if (next && !next.startsWith("-")) {
          flags[stripped] = next;
          i += 1;
        } else {
          flags[stripped] = true;
        }
      }
    } else {
      positional.push(token);
    }
  }

  return { positional, flags };
}

function strFlag(
  flags: Record<string, string | boolean>,
  key: string
): string | undefined {
  const v = flags[key];
  return typeof v === "string" ? v : undefined;
}

function boolFlag(
  flags: Record<string, string | boolean>,
  key: string
): boolean {
  return flags[key] === true || flags[key] === "true";
}

function readStdin(): string {
  return fs.readFileSync(0, "utf8");
}

function parseCsvRows(csvText: string): Array<Record<string, unknown>> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        out.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = splitLine(lines[0]);
  const rows: Array<Record<string, unknown>> = [];
  for (let i = 1; i < lines.length; i++) {
    const values = splitLine(lines[i]);
    const record: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      const val = values[c] ?? "";
      if (!key || val === "") continue;
      if (key === "phone_score" || key === "phoneScore" || key === "intent_score") {
        const num = Number(val);
        record[key] = Number.isNaN(num) ? val : num;
      } else {
        record[key] = val;
      }
    }
    if (Object.keys(record).length > 0) {
      rows.push(record);
    }
  }
  return rows;
}

function printHelp(): void {
  process.stdout.write(`Architer — Open-Source AI-Native Lead Staging & Governance CLI

Usage:
  architer <command> [options]

Global Flags:
  --vault <path>    Path to local vault JSON (default: .architer/vault.json or ARCHITER_VAULT_PATH)
  --json            Emit deterministic machine-readable JSON output
  --help, -h        Show help

Commands:
  init [--seed] [--force]                   Initialize local lead vault (optionally with demo data)
  status                                    Show KPIs, pipeline funnel, active CRM, and vault path
  sources                                   List all 14 supported prospecting platform adapters
  manifest                                  Print AI-agent capability & safety-tier manifest
  schema show                               Show active CRM schema contract & note config
  schema set --crm <crm>                    Switch CRM contract (hubspot|salesforce|pipedrive|attio|zoho)
  leads list [--status ...] [--q ...]       List leads in local staging vault
  leads get <id> [--crm <crm>]              Inspect full lineage, AI signals, and CRM Contact+Note bundle
  leads lock <id> --field <f> [--value ...] Lock or update a human-verified field (--unlock to unlock)
  leads feedback <id> --type <flag>         Record SDR feedback (left_company|dead_number|wrong_icp|existing_customer|verified_direct_dial)
  ingest --source <platform> (--file <p> | --stdin) [--dry-run]
                                            Normalize, dedupe, preserve AI signals, and stage leads (JSON or CSV)
  suppression list                          List Suppression Firewall entries
  suppression add --type <domain|email> --value <v> --reason <r>
                                            Add suppression guard (existing_customer|opt_out|competitor|hard_bounce)
  suppression remove <id>                   Remove a suppression entry
  gates eval                                Re-evaluate all staged leads against active rules & CRM schema
  promote <id> [--crm <crm>] [--dry-run]    Validate gates & generate official CRM Contact + Note API bundle
  audit [--action ...] [--q ...] [--limit]  Read append-only audit log
  agent-setup --target <claude-code|codex|antigravity|cursor>
                                            Print agent instructions for LLM coding tools
`);
}

function buildAgentSetupTemplate(target: string): string {
  const normalized = target.trim().toLowerCase();
  const baseRules = `## Architer Lead Governance Protocol
- **Local-First Vault:** All commands operate against \`.architer/vault.json\` (override with \`--vault <path>\` or \`ARCHITER_VAULT_PATH\`).
- **Always use \`--json\`** when reading or mutating leads so outputs parse deterministically.
- **Read-Only Discovery First:** Inspect state with \`architer status --json\`, \`architer schema show --json\`, and \`architer leads list --json\`.
- **Dry-Run Before Writes:** Always test \`architer ingest --source <platform> --file <path> --dry-run --json\` and \`architer promote <id> --dry-run --json\` before mutating state.
- **Human Lock Respect:** Never overwrite \`lockedByHuman: true\` fields (SDR direct dials/titles).
- **Suppression Firewall:** Never bypass \`suppressed\` leads (existing customers, opt-outs, competitors, hard bounces).
- **Preserve AI Context as CRM Notes:** Pass Clay/Enigma/Lemlist/Common Room research, icebreakers, and buying signals during \`ingest\`; \`architer promote <id> --json\` compiles official Contact + Note API payloads for HubSpot, Salesforce, Pipedrive, Attio, and Zoho.`;

  if (normalized === "claude-code") {
    return `# CLAUDE.md — Architer AI-Native Lead Governance\n\n${baseRules}\n\n## Quick Commands for Claude Code\n\`\`\`bash\narchiter init --seed --json\narchiter leads list --status crm_ready --json\narchiter ingest --source clay --file examples/clay-lead.json --dry-run --json\narchiter promote <lead-id> --crm hubspot --dry-run --json\n\`\`\`\n`;
  }
  if (normalized === "codex") {
    return `# AGENTS.md — Architer Operations for OpenAI Codex\n\n${baseRules}\n\n## Codex Workflow\n1. \`architer manifest --json\`\n2. \`architer schema show --json\`\n3. \`architer ingest --source <platform> --file <input.json> --dry-run --json\`\n4. \`architer promote <lead-id> --json\`\n`;
  }
  if (normalized === "antigravity") {
    return `---\nname: architer-lead-governance\ndescription: Govern B2B leads locally before CRM sync using Architer CLI (--json, dry-run, 14 adapters, 5 CRM Note contracts).\n---\n\n# Antigravity Skill — Architer\n\n${baseRules}\n`;
  }
  if (normalized === "cursor") {
    return `---\ndescription: Architer AI-native lead staging & CRM governance rules\nglobs:\nalwaysApply: false\n---\n\n${baseRules}\n`;
  }
  throw new Error(
    `Unknown --target "${target}". Expected one of: claude-code, codex, antigravity, cursor.`
  );
}

function output(data: unknown, asJson: boolean, humanText?: string): void {
  if (asJson || !humanText) {
    process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
    return;
  }
  process.stdout.write(`${humanText}\n`);
}

export async function runCli(argv: string[]): Promise<number> {
  const { positional, flags } = parseArgs(argv);
  const asJson = boolFlag(flags, "json");
  const vaultPath = strFlag(flags, "vault");

  if (positional.length === 0 || boolFlag(flags, "help")) {
    printHelp();
    return 0;
  }

  const [cmd, sub, arg3] = positional;
  const engine = new ArchiterEngine({ vaultPath });

  try {
    if (cmd === "agent-setup") {
      const target = strFlag(flags, "target") ?? sub;
      if (!target) {
        throw new Error(
          "Missing --target <claude-code|codex|antigravity|cursor>"
        );
      }
      const fileByTarget: Record<string, string> = {
        "claude-code": "CLAUDE.md",
        codex: "AGENTS.md",
        antigravity: "agents/antigravity-skill/SKILL.md",
        cursor: "agents/cursor-rule.mdc",
      };
      const template = buildAgentSetupTemplate(target);
      if (asJson) {
        output(
          {
            target: target.trim().toLowerCase(),
            file: fileByTarget[target.trim().toLowerCase()] ?? "AGENTS.md",
            template,
          },
          true
        );
      } else {
        process.stdout.write(template);
      }
      return 0;
    }

    if (cmd === "sources") {
      const platforms = engine.listSources();
      output(
        { platforms },
        asJson,
        platforms
          .map((p) => `- ${p.id} (${p.category}): ${p.name} — ${p.tagline}`)
          .join("\n")
      );
      return 0;
    }

    if (cmd === "manifest") {
      const manifest = engine.getAgentManifest();
      output(manifest, true);
      return 0;
    }

    if (cmd === "init") {
      const seed = boolFlag(flags, "seed");
      const force = boolFlag(flags, "force");
      const res = engine.init({ seed, force });
      output(
        res,
        asJson,
        `Vault initialized at ${res.vaultPath} (${res.totalLeads} leads, CRM=${res.targetCrm})`
      );
      return 0;
    }

    if (cmd === "status") {
      const ov = engine.getOverview();
      output(
        ov,
        asJson,
        `Architer Vault: ${ov.vaultPath}\nTarget CRM: ${ov.targetCrm}\nTotal Staged: ${ov.kpis.totalStaged} | CRM-Ready: ${ov.kpis.crmReady} | Promoted: ${ov.kpis.promoted} | Quarantined: ${ov.kpis.quarantined} | Stale: ${ov.kpis.stale} | Suppressed: ${ov.kpis.suppressed}`
      );
      return 0;
    }

    if (cmd === "schema") {
      if (sub === "show" || !sub) {
        const schema = engine.getCrmSchema();
        output(
          schema,
          asJson,
          `Active CRM: ${schema.contract.crm} (${schema.contract.objectType}) — ${schema.contract.fieldMappings.length} mapped fields`
        );
        return 0;
      }
      if (sub === "set") {
        const crm = strFlag(flags, "crm") as CrmTarget | undefined;
        if (!crm) {
          throw new Error(
            "Missing --crm <hubspot|salesforce|pipedrive|attio|zoho>"
          );
        }
        const res = engine.updateCrmSchema({ presetCrm: crm });
        output(
          res,
          asJson,
          `Active CRM schema switched to ${res.contract.crm} (${res.contract.objectType})`
        );
        return 0;
      }
      throw new Error(`Unknown schema subcommand "${sub}". Use show | set.`);
    }

    if (cmd === "leads") {
      if (sub === "list" || !sub) {
        const res = engine.listLeads({
          status: strFlag(flags, "status"),
          q: strFlag(flags, "q"),
          freshness: strFlag(flags, "freshness"),
          emailStatus: strFlag(flags, "email-status"),
          sourcePlatform: strFlag(flags, "platform"),
        });
        output(
          res,
          asJson,
          res.leads
            .map(
              (l) =>
                `${l.id} | ${l.status.padEnd(11)} | ${l.fullName} <${l.email ?? "no-email"}> | ${l.companyName} (${l.sourcePlatform ?? "manual"})`
            )
            .join("\n") || "No leads matched."
        );
        return 0;
      }

      if (sub === "get") {
        const id = arg3 ?? strFlag(flags, "id");
        if (!id) throw new Error("Missing lead ID: architer leads get <id>");
        const previewCrm = strFlag(flags, "crm") as CrmTarget | undefined;
        const detail = engine.getLeadDetail(id, previewCrm);
        if (!detail) throw new Error(`Lead "${id}" not found.`);
        output(
          detail,
          asJson,
          `${detail.lead.fullName} <${detail.lead.email ?? "-"}> [${detail.lead.status}] | CRM Preview: ${detail.targetCrm} (${detail.crmBundle.requests.length} API steps)`
        );
        return 0;
      }

      if (sub === "lock") {
        const id = arg3 ?? strFlag(flags, "id");
        const field = strFlag(flags, "field");
        if (!id || !field) {
          throw new Error(
            "Usage: architer leads lock <id> --field <field> [--value <v>] [--unlock]"
          );
        }
        const locked = !boolFlag(flags, "unlock");
        const res = engine.lockLeadField(id, {
          field,
          locked,
          value: strFlag(flags, "value"),
          lockedBy: strFlag(flags, "by"),
        });
        if (!res) throw new Error(`Lead "${id}" not found.`);
        output(res, asJson, res.auditEntry.summary);
        return 0;
      }

      if (sub === "feedback") {
        const id = arg3 ?? strFlag(flags, "id");
        const flagType = strFlag(flags, "type") as SdrFlagType | undefined;
        if (!id || !flagType) {
          throw new Error(
            "Usage: architer leads feedback <id> --type <flagType> [--note <text>] [--phone <dial>]"
          );
        }
        const res = engine.submitSdrFeedback(id, {
          flagType,
          note: strFlag(flags, "note") ?? "",
          reportedBy: strFlag(flags, "by"),
          newPhone: strFlag(flags, "phone"),
        });
        if (!res) throw new Error(`Lead "${id}" not found.`);
        output(res, asJson, res.auditEntry.summary);
        return 0;
      }

      throw new Error(
        `Unknown leads subcommand "${sub}". Use list | get | lock | feedback.`
      );
    }

    if (cmd === "ingest") {
      const sourcePlatform = strFlag(flags, "source") ?? strFlag(flags, "platform");
      const filePath = strFlag(flags, "file");
      const useStdin = boolFlag(flags, "stdin");
      const dryRun = boolFlag(flags, "dry-run");

      if (!filePath && !useStdin) {
        throw new Error(
          "Provide --file <path> or --stdin for architer ingest."
        );
      }

      const rawText = filePath
        ? fs.readFileSync(path.resolve(filePath), "utf8")
        : readStdin();

      let parsedBody: unknown;
      if (filePath && filePath.toLowerCase().endsWith(".csv")) {
        const rows = parseCsvRows(rawText);
        if (rows.length === 0) {
          throw new Error("CSV file has no data rows.");
        }
        parsedBody = {
          source: sourcePlatform ?? "csv_import",
          platform: sourcePlatform,
          leads: rows,
        };
      } else {
        parsedBody = JSON.parse(rawText) as unknown;
      }

      const validated = parseIngestBody(parsedBody, sourcePlatform);
      if (!validated.success) {
        throw new Error(`Invalid ingest payload: ${validated.error}`);
      }

      const res = engine.ingest(validated.data, {
        platform: sourcePlatform,
        dryRun,
      });
      output(
        res,
        asJson,
        `${res.dryRun ? "[DRY-RUN] " : ""}Ingested ${res.summary.total} lead(s): created=${res.summary.created}, updated=${res.summary.updated}, deduped=${res.summary.dedupedNoop}, suppressed=${res.summary.suppressed}, overwritesBlocked=${res.summary.overwritesBlocked}`
      );
      return 0;
    }

    if (cmd === "suppression") {
      if (sub === "list" || !sub) {
        const entries = engine.listSuppression();
        output(
          { entries },
          asJson,
          entries
            .map(
              (e) =>
                `${e.id} | ${e.matchType}: ${e.matchValue} (${e.reason} — ${e.source})`
            )
            .join("\n") || "No suppression entries."
        );
        return 0;
      }
      if (sub === "add") {
        const matchType = strFlag(flags, "type") as
          | SuppressionMatchType
          | undefined;
        const matchValue = strFlag(flags, "value");
        const reason = strFlag(flags, "reason") as SuppressionReason | undefined;
        if (!matchType || !matchValue || !reason) {
          throw new Error(
            "Usage: architer suppression add --type <domain|email> --value <v> --reason <existing_customer|opt_out|competitor|hard_bounce>"
          );
        }
        const res = engine.addSuppression({
          matchType,
          matchValue,
          reason,
          source: strFlag(flags, "source"),
        });
        output(
          res,
          asJson,
          `Added suppression ${res.entry.matchType}=${res.entry.matchValue} (${res.suppressedLeadsCount} existing leads suppressed)`
        );
        return 0;
      }
      if (sub === "remove") {
        const id = arg3 ?? strFlag(flags, "id");
        if (!id) throw new Error("Usage: architer suppression remove <id>");
        const deleted = engine.removeSuppression(id);
        output({ deleted, id }, asJson, deleted ? `Removed ${id}` : `Not found: ${id}`);
        return 0;
      }
      throw new Error(
        `Unknown suppression subcommand "${sub}". Use list | add | remove.`
      );
    }

    if (cmd === "gates") {
      if (sub === "eval" || !sub) {
        const res = engine.evaluateAllGates();
        output(
          res,
          asJson,
          `Evaluated ${res.evaluated} leads (${res.summary.transitionsCount} status transitions)`
        );
        return 0;
      }
      throw new Error(`Unknown gates subcommand "${sub}". Use eval.`);
    }

    if (cmd === "promote") {
      const id = sub ?? strFlag(flags, "id");
      if (!id) {
        throw new Error(
          "Usage: architer promote <id> [--crm <hubspot|salesforce|pipedrive|attio|zoho>] [--dry-run]"
        );
      }
      const res = engine.promoteLead(id, {
        targetCrm: strFlag(flags, "crm") as CrmTarget | undefined,
        actor: strFlag(flags, "actor"),
        dryRun: boolFlag(flags, "dry-run"),
      });
      if (!res.ok) {
        output(res, true);
        return 2;
      }
      output(
        res,
        asJson,
        `${res.dryRun ? "[DRY-RUN] " : ""}Prepared ${res.targetCrm} bundle (${res.crmBundle.requests.length} steps: Contact + AI Context Note) for ${res.lead.fullName}`
      );
      return 0;
    }

    if (cmd === "audit") {
      const limitStr = strFlag(flags, "limit");
      const logs = engine.listAuditLogs({
        action: strFlag(flags, "action"),
        q: strFlag(flags, "q"),
        limit: limitStr ? Number(limitStr) : 25,
      });
      output(
        { logs },
        asJson,
        logs
          .map(
            (a) => `[${a.createdAt}] ${a.action} (${a.actor}): ${a.summary}`
          )
          .join("\n") || "No audit entries."
      );
      return 0;
    }

    throw new Error(`Unknown command "${cmd}". Run "architer --help".`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (asJson) {
      process.stderr.write(`${JSON.stringify({ error: message })}\n`);
    } else {
      process.stderr.write(`Error: ${message}\n`);
    }
    return 1;
  }
}
