# Architer AI-Native CLI & LLM Agent Guide

Architer operates **local-first** against `.architer/vault.json` (no running web server or cloud database required). Every command supports `--json` for deterministic consumption by **Claude Code**, **OpenAI Codex**, **Antigravity**, and **Cursor**.

## Global Options

- `--vault <path>` — Path to the vault JSON file (defaults to `.architer/vault.json` or `ARCHITER_VAULT_PATH`).
- `--json` — Emit structured JSON to stdout.
- `--help`, `-h` — Show usage information.

## Command Reference

### Initialization & Discovery (Read-Only)
```bash
architer init --seed --json        # Initialize .architer/vault.json with sample B2B leads
architer status --json             # Show KPIs, pipeline funnel, active CRM, and vault path
architer sources --json            # List all 14 supported prospecting platform adapters
architer manifest --json           # Machine-readable agent capability & safety-tier manifest
architer schema show --json        # Inspect active CRM schema contract & note config
architer leads list --json         # Filter with --status, --q, --freshness, --email-status, --platform
architer leads get <id> --json     # Inspect provenance, AI signals, and CRM Contact+Note bundle
architer suppression list --json   # Inspect blocked domains and emails
architer audit --json              # Inspect append-only diff audit ledger
```

### Safe Preview (`--dry-run`)
```bash
architer ingest --source clay --file examples/clay-lead.json --dry-run --json
architer promote <lead-id> --crm salesforce --dry-run --json
```

### Governed Mutations
```bash
architer ingest --source enigma --file examples/enigma-lead.json --json
architer ingest --source csv_import --file examples/leads-batch.csv --json
architer schema set --crm attio --json
architer leads lock <lead-id> --field phone --value "+1-415-890-4412" --by "SDR" --json
architer leads feedback <lead-id> --type dead_number --note "Disconnected line" --json
architer suppression add --type domain --value acme-customer.io --reason existing_customer --json
architer gates eval --json
architer promote <lead-id> --crm hubspot --json
```

### Agent Setup Templates
```bash
architer agent-setup --target claude-code
architer agent-setup --target codex
architer agent-setup --target antigravity
architer agent-setup --target cursor
```
