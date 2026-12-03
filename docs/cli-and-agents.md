# Architer AI-Native CLI & Coding Agent Integration

`architer` is designed for both GTM engineers and autonomous AI agents (**Claude Code**, **OpenAI Codex**, and **Google Antigravity**). Rather than writing ad-hoc `curl` scripts or mutating production CRM schemas blindly, agents interact with Architer through structured JSON commands, deterministic governance checks, and CRM schema contracts.

---

## 1. Environment & Authentication

Set the target Architer instance URL and workspace ingest API key in your shell or agent environment:

```bash
export ARCHITER_API_URL="https://your-architer-app.vercel.app" # or http://localhost:3000
export ARCHITER_INGEST_API_KEY="architer_dev_ingest_key_replace_me"
```

- **Local development:** Point `ARCHITER_API_URL` to `http://localhost:3000` while running `npm run dev`.
- **Machine-readable output:** Pass `--json` on CLI commands (or query the REST endpoints directly) so agents receive typed JSON responses (`IngestResult`, `StagedLead`, `CrmSyncBundle`, `GateCheckResult[]`) without ANSI formatting.
- **Least privilege:** Never expose `SUPABASE_SERVICE_ROLE_KEY` to client-side or untrusted agent environments. Agents authenticate to Architer's API surface using `ARCHITER_INGEST_API_KEY`.

---

## 2. CLI Command Reference (`architer`)

| Command | Underlying API / Purpose | Typical Agent Use Case |
| --- | --- | --- |
| `architer ingest --platform <id> --file payload.json --json` | `POST /api/ingest` | Normalize raw Clay, Enigma, lemlist, Apollo, Common Room, Trigify, or Instantly payloads into `staged_leads` + `ai_context`. |
| `architer leads list [--status crm_ready\|quarantined\|staged] --json` | `GET /api/leads` | Inspect staged inventory, quarantine blockers, or ready-to-promote prospects. |
| `architer leads inspect <leadId> --json` | `GET /api/leads/<id>` | Read field provenance (`lockedByHuman`), enrichment attempts, gate results, and `aiContext`. |
| `architer crm preview <leadId> [--crm hubspot\|salesforce\|pipedrive\|attio\|zoho] --json` | `GET /api/leads/<id>/promote` (preview) | Generate `CrmSyncBundle`: validated `mappedFields`, rendered CRM Note (`html`/`markdown`/`text`), ordered `requests[]`, and `schemaWarnings`. |
| `architer crm promote <leadId> --crm <target> --actor <agentName> --json` | `POST /api/leads/<id>/promote` | Promote a `crm_ready` lead after verifying zero `blocker` gate failures and inspecting `schemaWarnings`. |
| `architer rules get --json` | `GET /api/rules` | Fetch active `GovernanceRuleConfig` thresholds, `fieldPolicies`, and `crmSchemaContract`. |
| `architer suppression check --email <e> --domain <d> --json` | `GET /api/suppression` | Pre-check active customer, opt-out, competitor, and hard-bounce guards before outbound activation. |
| `architer feedback flag <leadId> --type <flagType> --note "..." --json` | `POST /api/feedback` | Submit field-level feedback (`dead_number`, `left_company`, `wrong_icp`, `existing_customer`, `verified_direct_dial`). |
| `architer platforms list --json` | Platform catalog | List all 14 supported prospecting platforms (`enrichment_ai`, `b2b_database`, `outbound_ai`, `buying_signals`) and sample payloads. |

---

## 3. Using Architer with Claude Code, Codex & Antigravity

### 3.1 Claude Code (`CLAUDE.md` & Bash Tool)

Add a concise governance block to your workspace `CLAUDE.md` so Claude Code always stages and verifies leads through Architer before generating CRM sync payloads:

```markdown
## Architer GTM Governance Rules
- Never push raw enrichment JSON directly to HubSpot, Salesforce, Pipedrive, Attio, or Zoho.
- Stage incoming leads with `architer ingest --platform <id> --json` (or `POST /api/ingest`).
- Before CRM sync, run `architer crm preview <leadId> --crm <target> --json` and resolve any `schemaWarnings` or failed `blocker` gates.
- Never override fields where `fieldProvenance[field].lockedByHuman === true`.
```

Example workflow in Claude Code:

```bash
# 1. Stage an Enigma + Clay payload
architer ingest --platform enigma --file ./data/nordicfin.json --json

# 2. Preview CRM fields + Salesforce ContentNote bundle
architer crm preview 44444444-4444-4444-8444-444444444404 --crm salesforce --json

# 3. Promote once gates pass and schemaWarnings is empty
architer crm promote 44444444-4444-4444-8444-444444444404 --crm salesforce --actor "claude-code" --json
```

---

### 3.2 OpenAI Codex (`AGENTS.md`)

In repositories orchestrated by Codex, declare Architer as the canonical GTM staging boundary in `AGENTS.md`:

```markdown
### GTM Data & CRM Sync Contract
- Treat `src/types/architer.ts` (`CrmSchemaContract`, `CrmSyncBundle`, `AiProspectingContext`) as the source of truth.
- Use `architer crm preview <leadId> --json` to inspect `requests[]` before executing any downstream CRM webhook.
- Route unmapped AI signals into `aiContext` so they render inside the CRM Note instead of creating custom CRM properties.
```

Codex agents running in non-interactive shells should always pass `--json` and check exit status (`0` on success, non-zero on validation/gate errors).

---

### 3.3 Google Antigravity (Skills, Workflows & `run_command`)

Antigravity agents can drive Architer directly via `run_command` (using the CLI or `Invoke-RestMethod` / `curl`) or package repeatable RevOps triage into an Antigravity skill (`SKILL.md`):

1. **Quarantine Triage Loop:**
   - Query `architer leads list --status quarantined --json`.
   - Inspect failing `gateResults` (`catch_all_guard`, `min_phone_score`, `normalized_title`).
   - Trigger secondary enrichment only if `attempts` has no recent `not_found` record (respecting negative memory).
2. **CRM Schema-Safe Promotion:**
   - Call `architer crm preview <id> --crm <target> --json` to obtain `CrmSyncBundle`.
   - Verify `bundle.schemaWarnings.length === 0`.
   - Execute `bundle.requests` in order (e.g., HubSpot Contact + Note `associationTypeId: 202`, or Salesforce Lead + `ContentNote` + `ContentDocumentLink`), then record promotion via `POST /api/leads/<id>/promote`.

---

## 4. Agent Safety & Governance Guardrails

1. **Human Lock Invariance:** If `fieldProvenance[field].lockedByHuman` is `true`, automated enrichments must not overwrite that field. Architer logs rejected overwrites as `action = 'overwrite_blocked'` in `audit_logs`.
2. **Suppression First:** Leads matching `suppression_entries` (`existing_customer`, `opt_out`, `competitor`, `hard_bounce`) transition immediately to `suppressed` and must never be promoted or enrolled in outbound sequences.
3. **Negative Memory Respect:** Check `enrichment_attempts` before calling paid enrichment APIs; recent `not_found` entries within the cache window should emit `skipped_cached` with `0` credits cost.
4. **Zero CRM Property Sprawl:** Keep custom fields strictly inside `GovernanceRuleConfig.crmSchemaContract.fieldMappings`. Route all AI research summaries, icebreakers, buying signals, pain points, Enigma metrics, and `rawExtraFields` into the CRM Note.
