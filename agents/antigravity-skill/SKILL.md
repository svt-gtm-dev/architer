---
name: architer-lead-governance
description: Manage, normalize, deduplicate, govern, and parameterize B2B prospecting leads locally for AI agents before CRM sync using the Architer CLI (--json, --dry-run, 14 prospecting adapters, 5 CRM Note contracts).
---

# Architer Lead Governance Skill (Antigravity)

Use this skill whenever an agent needs to ingest, clean, validate, lock, audit, or prepare B2B leads for CRM promotion without polluting production HubSpot, Salesforce, Pipedrive, Attio, or Zoho workspaces.

## Workflow

1. **Initialize or inspect the local vault (read-only):**
   ```bash
   npx architer status --json
   npx architer schema show --json
   ```
   If no vault exists yet, run `npx architer init --seed --json` (or `npx architer init --json` for a clean empty vault).

2. **Ingest from any of the 14 supported prospecting platforms (dry-run first):**
   ```bash
   npx architer ingest --source clay --file examples/clay-lead.json --dry-run --json
   npx architer ingest --source clay --file examples/clay-lead.json --json
   ```
   Supported `--source` adapters: `clay`, `enigma`, `cargo`, `persana`, `apollo`, `lusha`, `lemlist`, `instantly`, `smartlead`, `amplemarket`, `heyreach`, `common_room`, `trigify`, `rb2b`.

3. **Respect human locks & suppression firewall:**
   - Never force-unlock `lockedByHuman: true` fields without explicit user consent.
   - Use `npx architer leads feedback <id> --type <flag> --note "..." --json` when an SDR or agent discovers a dead dial, job change, or existing customer.

4. **Compile parameterized Contact + AI Context Note bundles for CRM:**
   ```bash
   npx architer promote <lead-id> --crm hubspot --dry-run --json
   ```
   Supports `hubspot` (`associationTypeId: 202`), `salesforce` (`ContentNote` Base64 + `ContentDocumentLink`), `pipedrive` (`/v1/notes`), `attio` (`/v2/notes` Markdown), and `zoho` (`/crm/v6/Leads/{id}/Notes`).
