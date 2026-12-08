# Architer Architecture — Local-First AI-Agent Lead Governance

Architer is an **upstream lead staging, data governance, and CRM schema contract engine** built as a lightweight TypeScript SDK and local-first CLI (`@architer` / `architer`) so AI agents (**Claude Code**, **Codex**, **Antigravity**, **Cursor**) can govern B2B leads cleanly before touching a production CRM.

## High-Level Data Flow

```text
Prospecting Tools (14 Adapters)
  Clay · Enigma · Lemlist · Apollo · Instantly · Smartlead
  Amplemarket · Common Room · Trigify · RB2B · HeyReach · Lusha · Cargo · Persana
        │
        ▼
[1. Source Adapter & Normalization] (src/governance/source-adapters.ts, normalize.ts)
  • Extracts canonical contact/company fields + normalizes domains & job titles
  • Preserves AI research, icebreakers, buying signals & extra keys in `aiContext`
        │
        ▼
[2. Dedupe & Field Diff Engine] (src/governance/diff-engine.ts)
  • Blank-overwrite protection (never clobbers existing data with null/"")
  • Human-verified locks (`lockedByHuman: true` blocks automated overwrites)
  • Field policies: protect_human_verified, highest_confidence, source_priority
        │
        ▼
[3. Governance Gates & Suppression Firewall] (src/governance/gate-engine.ts)
  • Suppression Firewall (existing customers, opt-outs, competitors, hard bounces)
  • Email deliverability, Catch-All guard, Phone score, Freshness TTL, CRM Contract
  • Statuses: staged | crm_ready | quarantined | stale | suppressed | promoted
        │
        ▼
[4. Local Vault & Audit Ledger] (src/store/file-store.ts -> .architer/vault.json)
  • Atomic JSON vault persistence (zero external DB required by default)
  • Append-only field-level before/after diff audit log
  • Optional Postgres/RLS reference migrations in `schema/postgres/`
        │
        ▼
[5. CRM Parameterizer & Note API Compiler] (src/governance/crm-builders.ts)
  • Validates mapped properties against HubSpot / Salesforce / Pipedrive / Attio / Zoho
  • Compiles multi-step Contact/Lead + official AI Context Note API payloads
```

## Directory Structure

- `src/types/architer.ts` — Canonical TypeScript interfaces for leads, provenance, gates, AI context, and CRM contracts.
- `src/governance/` — Pure deterministic engines (`normalize`, `diff-engine`, `gate-engine`, `source-adapters`, `crm-builders`, `schemas`).
- `src/store/` — Atomic `.architer/vault.json` persistence (`FileStore`, `MemoryStore`) and B2B seed dataset (`seed-data.ts`).
- `src/engine/architer-engine.ts` — High-level `ArchiterEngine` SDK.
- `src/cli/index.ts` & `bin/architer.mjs` — Standalone AI-native CLI operating directly on the local vault.
- `schema/postgres/` — Optional Postgres + Supabase RLS reference SQL migrations (`0001_architer_schema.sql`, `0002_ai_governance_crm_schema.sql`).
- `agents/` — Ready-to-use skill/rule templates for Antigravity and Cursor (`AGENTS.md` and `CLAUDE.md` live at repo root).
- `examples/` — Sample payloads from Clay, Enigma, Lemlist, and batch CSV imports.
