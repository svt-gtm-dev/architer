# AGENTS.md — Architer AI-Agent Lead Governance Manual

Architer is an open-source, local-first lead staging, data governance, and CRM contract engine built specifically for AI coding & GTM agents (**Codex**, **Antigravity**, **Claude Code**, **Cursor**).

## Core Operating Rules for AI Agents

1. **Always inspect before mutating:**
   - Run `architer status --json`, `architer schema show --json`, and `architer leads list --json` before proposing or executing writes.
2. **Always request `--json`:**
   - Every command supports `--json` for deterministic machine-readable output.
3. **Dry-run every ingestion and CRM promotion first:**
   - Ingest preview: `architer ingest --source <platform> --file <path> --dry-run --json`
   - CRM bundle preview: `architer promote <lead-id> --crm <crm> --dry-run --json`
4. **Never overwrite human-verified locks:**
   - Fields with `lockedByHuman: true` (such as SDR-verified direct dials) are protected by `diff-engine.ts`. Do not unlock or override them unless explicitly instructed by a human operator.
5. **Respect the Suppression Firewall:**
   - Leads flagged `suppressed` (existing customers, opt-outs, competitors, hard bounces) must never be promoted or routed to outbound sequences.
6. **Preserve AI Prospecting Context in CRM Notes:**
   - When ingesting payloads from Clay, Enigma, Lemlist, Apollo, Common Room, Trigify, RB2B, etc., preserve AI research summaries, icebreakers, buying signals, and tech stack. `architer promote <id>` compiles these into official CRM Contact + Note API request bundles for HubSpot, Salesforce, Pipedrive, Attio, and Zoho.

## Development & Verification

```bash
npm install
npm run typecheck
npm run build
npm test
```
