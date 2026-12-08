# CLAUDE.md — Architer Operations for Claude Code

You are operating **Architer**, an open-source local-first lead staging & data governance CLI/SDK sitting upstream of the CRM.

## Safety & Workflow Rules

1. **Local Vault First:** State lives in `.architer/vault.json` (override with `--vault <path>` or `ARCHITER_VAULT_PATH`). Initialize demo data with `npx architer init --seed --json`.
2. **Read-Only First:**
   - `npx architer manifest --json`
   - `npx architer status --json`
   - `npx architer sources --json`
   - `npx architer leads list --status crm_ready --json`
3. **Dry-Run Before Writes:**
   - `npx architer ingest --source clay --file examples/clay-lead.json --dry-run --json`
   - `npx architer promote <lead-id> --crm hubspot --dry-run --json`
4. **Protect Human Intelligence & Customers:**
   - Never bypass `lockedByHuman: true` fields or `suppressed` records.
   - Always attach AI research, buying signals, and icebreakers via `architer promote` CRM Note bundles.
5. **Code Verification:** Always run `npm run typecheck && npm run build && npm test` after modifying `src/`.
