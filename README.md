# Architer

**Open-source, local-first AI-native lead staging, data governance, and CRM contract CLI/SDK for AI agents.**

[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](./LICENSE)
[![CI](https://github.com/svt-gtm-dev/architer/actions/workflows/ci.yml/badge.svg)](https://github.com/svt-gtm-dev/architer/actions/workflows/ci.yml)

Architer sits **upstream of your CRM** so AI coding and GTM agents (**Claude Code**, **OpenAI Codex**, **Antigravity**, **Cursor**) can ingest, normalize, deduplicate, govern, and parameterize B2B prospecting leads locally before touching production **HubSpot, Salesforce, Pipedrive, Attio, or Zoho CRM**.

---

## Why Architer?

Modern GTM pipelines break when prospecting tools and AI agents write directly to a CRM:
- **CRM bloat & per-contact pricing waste:** Unverified, catch-all, or stale leads pollute CRM tiers.
- **Clobbered human intelligence:** Automated waterfalls overwrite direct dials verified by SDRs.
- **Lost AI prospecting context:** Icebreakers, buying signals, and deep research from Clay, Enigma, Lemlist, or Common Room are dropped during basic CSV/webhook syncs.
- **Customer & opt-out collisions:** AI outbound agents accidentally email active customers or unsubscribed contacts.

Architer gives AI agents a **deterministic, auditable local vault (`.architer/vault.json`)** and TypeScript SDK with strict governance guardrails.

---

## Key Capabilities

1. **AI-Native Local CLI & Programmatic SDK (`--json`, `--dry-run`)**
   - Zero server or external DB required by default; state is stored atomically in `.architer/vault.json`.
   - Built-in safety tiers (`readOnly`, `dryRunPreview`, `mutatingGated`) exposed via `architer manifest --json`.
   - Ready-to-use agent manuals: [`CLAUDE.md`](./CLAUDE.md), [`AGENTS.md`](./AGENTS.md), [`agents/antigravity-skill/SKILL.md`](./agents/antigravity-skill/SKILL.md), and [`agents/cursor-rule.mdc`](./agents/cursor-rule.mdc).

2. **14 Prospecting Platform Adapters**
   - **Enrichment & AI Research:** Clay (Claygent), Enigma, Cargo, Persana AI
   - **B2B Contact Databases:** Apollo.io, Lusha
   - **AI Outbound Sequencers:** Lemlist, Instantly, Smartlead, Amplemarket, HeyReach
   - **Buying & Intent Signals:** Common Room, Trigify, RB2B
   - Automatically normalizes domains, emails, names, and job titles (`seniority` + `department`) while preserving AI summaries, icebreakers, buying signals, tech stack, and extra vendor fields inside `aiContext`.

3. **Overwrite Protection, Negative Memory & Suppression Firewall**
   - **Blank-overwrite guard:** Never replaces populated fields with `null` or `""`.
   - **Human-verified locks:** `lockedByHuman: true` blocks third-party waterfall overwrites and logs rejected attempts.
   - **Suppression Firewall:** Immediately blocks domains/emails matching `existing_customer`, `opt_out`, `competitor`, or `hard_bounce`.
   - **Time-decay freshness & SDR feedback loop:** Tracks verification age (`fresh`, `aging`, `stale`) and routes SDR flags (`dead_number`, `left_company`, `existing_customer`) back into staging.

4. **CRM Schema Contracts & Official Multi-Step Note Payloads (5 CRMs)**
   - Validates required CRM fields and picklists before promotion (`crm_schema_contract` gate).
   - Compiles both the **Contact/Lead payload** and the **official CRM Note API payload** carrying AI research, signals, icebreakers, and field provenance:
     - **HubSpot:** Contact + Note (`POST /crm/v3/objects/notes`, `associationTypeId: 202`)
     - **Salesforce:** Lead + Base64 `ContentNote` + `ContentDocumentLink`
     - **Pipedrive:** Person + Note (`POST /v1/notes`, `pinned_to_person_flag: 1`)
     - **Attio:** Person + Markdown Note (`POST /v2/notes`)
     - **Zoho CRM:** Lead + Note (`POST /crm/v6/Leads/{id}/Notes`)

---

## Quickstart (CLI)

```bash
git clone https://github.com/svt-gtm-dev/architer.git
cd architer
npm install
npm run build

# 1. Initialize local vault with realistic B2B sample leads
node ./bin/architer.mjs init --seed --json

# 2. Inspect agent manifest & active CRM schema contract
node ./bin/architer.mjs manifest --json
node ./bin/architer.mjs schema show --json

# 3. Dry-run ingest from Clay, Enigma, Lemlist, or CSV
node ./bin/architer.mjs ingest --source clay --file examples/clay-lead.json --dry-run --json
node ./bin/architer.mjs ingest --source enigma --file examples/enigma-lead.json --json

# 4. List CRM-ready leads & compile a Salesforce Contact + ContentNote bundle
node ./bin/architer.mjs leads list --status crm_ready --json
node ./bin/architer.mjs promote 44444444-4444-4444-8444-444444444401 --crm salesforce --dry-run --json
```

---

## Programmatic TypeScript SDK

```ts
import { ArchiterEngine } from "architer";

const architer = new ArchiterEngine({ vaultPath: ".architer/vault.json" });
architer.init({ seed: true });

const ingestResult = architer.ingest(
  {
    platform: "clay",
    work_email: "valeria.ortiz@finanzasflow.io",
    email_status: "verified",
    first_name: "Valeria",
    last_name: "Ortiz",
    phone: "+1-415-891-3044",
    phone_score: 91,
    job_title: "VP of Revenue Operations",
    company_name: "FinanzasFlow",
    company_domain: "https://www.finanzasflow.io",
    claygent_summary: "Hiring 3 GTM Operations roles post-Series B.",
    icebreaker: "Saw the 3 GTM Ops openings at FinanzasFlow...",
  },
  { dryRun: false }
);

const leadId = ingestResult.results[0].lead.id;
const promotion = architer.promoteLead(leadId, {
  targetCrm: "hubspot",
  dryRun: true,
});
// promotion.crmBundle.requests -> [Contact POST, Note POST with associationTypeId: 202]
```

---

## Documentation & Reference Schemas

- [docs/architecture.md](./docs/architecture.md) — Engine pipeline & local-first vault architecture
- [docs/cli-and-agents.md](./docs/cli-and-agents.md) — Complete CLI reference for Claude Code, Codex, Antigravity & Cursor
- [docs/crm-notes-api.md](./docs/crm-notes-api.md) — Official API specs for HubSpot, Salesforce, Pipedrive, Attio & Zoho notes
- [docs/linkedin-validation.md](./docs/linkedin-validation.md) — Market validation findings from GTM Engineers & SDRs
- [schema/postgres/](./schema/postgres/) — Optional Postgres + Row-Level Security reference SQL migrations

---

## Verification & License

```bash
npm run typecheck
npm run build
npm test
```

Licensed under the [MIT License](./LICENSE).
