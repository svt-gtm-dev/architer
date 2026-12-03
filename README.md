# Architer

**Lead Staging & Data Governance Database for GTM Engineers and SDRs — sitting upstream of HubSpot, Salesforce, and Attio.**

Architer keeps noisy enrichment waterfalls, unverified TAM lists, and "not now" contacts out of your CRM. Incoming leads from Clay, Apollo, Prospeo, LeadMagic, FullEnrich, or n8n are normalized, deduplicated, checked against suppression rules, diffed against field-level provenance locks, and evaluated by explicit promotion gates before they can enter downstream CRMs or AI SDR sequences.

---

## Why Architer? (Market Validation)

Architer's architecture is directly grounded in practitioner interviews and workflow audits with GTM Engineers, Clay Partners, RevOps leaders, and SDRs on LinkedIn. See [docs/linkedin-validation.md](docs/linkedin-validation.md) for the full breakdown of findings:

- **Eliminate CRM enrichment & field sprawl** (Perry Nalevka, Andreas Wernicke): Vendor outputs map to canonical fields while source attribution stays isolated in `field_provenance`, instead of polluting HubSpot/Salesforce with `apollo_phone` or `clay_email_2`.
- **Stop deleting "not now" lists due to CRM contact-tier pricing** (Shayan Ahmed, Shani Wolf): Stage raw, quarantined, and stale prospects in Postgres at database cost; promote only `crm_ready` contacts.
- **Zero silent overwrites of human-verified data** (Juan Felipe Campos): Automated webhooks cannot clobber SDR-verified direct dials or titles protected by `locked_by_human`.
- **Negative attempt memory stops repeat credit burn** (Andreas Wernicke, JMC Go-to-Market Systems): `enrichment_attempts` caches `not_found` provider lookups so re-runs log `skipped_cached` (`0` credits) instead of paying twice.
- **Prevent customer & duplicate collisions in AI SDRs** (Fatima Z.): Canonical email uniqueness and a domain/email suppression firewall block active customers, competitors, opt-outs, and hard bounces upstream.
- **Give SDRs verified, fresh dials with closed-loop feedback** (Nageshwar Pandey, Arthur Ivanysh): `v_sdr_ready_leads` surfaces confidence scores, freshness state, and 1-click SDR feedback (`dead_number`, `left_company`, `verified_direct_dial`).

---

## Core Capabilities

1. **Normalization & Canonical Deduplication**
   - Trims and lowercases `email_canonical` (`staged_leads_workspace_email_canonical_uidx`) and `company_domain` (`https://www.example.com/pricing` → `example.com`).
   - Maps noisy job titles into structured `normalized_title`, `seniority` (`c_level | vp | director | manager | ic | unknown`), and `department` (`revenue_gtm | engineering | product | marketing | operations | finance | executive | other`).

2. **Field Provenance & Human-Verified Locks**
   - Tracks `source`, `confidence` (0–100), `verified_at`, `locked_by_human`, and `locked_by` per governed field (`email`, `phone`, `job_title`, `normalized_title`, `company_name`, `linkedin_url`).
   - Enforces configurable per-field overwrite policies: `protect_human_verified`, `never_overwrite_blank`, `highest_confidence`, and `source_priority`. Blocked overwrites are preserved and recorded in `audit_logs`.

3. **Negative Attempt Memory**
   - `enrichment_attempts` logs every enrichment lookup (`provider`, `field_target`, `outcome`: `found | not_found | error | skipped_cached`, `credits_cost`, `attempted_at`) so workflows skip redundant paid calls after recent misses.

4. **Promotion Gates & Suppression Firewall**
   - Evaluates leads against workspace `governance_rules` (`require_verified_email`, `block_catch_all_emails`, `min_phone_score`, `min_confidence_score`, `require_normalized_title`, `max_freshness_days`, `block_suppressed_domains`).
   - Leads passing all blocker gates become `crm_ready` for explicit outbox promotion (`crm_promotions`) to HubSpot, Salesforce, or Attio; failures route to `quarantined` with structured `gate_results` reasons.
   - `suppression_entries` enforces per-workspace blocks on domains and emails (`existing_customer`, `opt_out`, `competitor`, `hard_bounce`).

5. **Time-Decay Freshness**
   - Evaluates `last_verified_at` against `aging_threshold_days` (default `45`) and `max_freshness_days` (default `90`) to classify leads as `fresh`, `aging`, or `stale`, automatically removing stale records from the SDR-ready queue until re-verified.

6. **SDR Lead-Readiness Queue & 1-Click Feedback Loop**
   - Dedicated `/sdr-queue` backed by `v_sdr_ready_leads` shows verified contacts with confidence scores, phone scores, freshness badges, and human-lock counts.
   - 1-click SDR flags (`verified_direct_dial`, `dead_number`, `left_company`, `wrong_icp`, `existing_customer`) lock confirmed numbers, quarantine bad records, or suppress customer domains immediately.

7. **Immutable Audit Ledger**
   - Append-only `audit_logs` records every ingest, field update, `overwrite_blocked` event with structured before/after `diff`, gate evaluation, CRM promotion, suppression, rule change, and SDR flag (`UPDATE` and `DELETE` revoked from `authenticated` and `anon` in Postgres).

For a deeper technical walkthrough, see [docs/architecture.md](docs/architecture.md).

---

## Local Development

Architer runs out-of-the-box in **demo mode** with seeded in-memory state when Supabase environment variables are not configured, or against a live **Supabase Postgres** database when configured.

```bash
# 1. Install dependencies
npm install

# 2. Run governance engine unit tests (Vitest)
npm test

# 3. Start the local dev server (http://localhost:3000)
npm run dev
```

Other helpful scripts:

```bash
npm run lint    # ESLint checks
npm run build   # Production Next.js build
```

### App Routes
- `/` — Overview & governance pipeline funnel
- `/leads` — Staged leads & quarantine triage drawer (field provenance locks, attempt history, CRM promotion)
- `/sdr-queue` — SDR Lead-Readiness Queue & 1-click feedback loop
- `/governance` — Promotion gate rules, overwrite matrix & suppression firewall
- `/ingest` — Live webhook ingest tester, CSV import & Clay/n8n/cURL snippets
- `/audit` — Immutable audit log ledger

---

## Supabase Setup

1. Copy `.env.example` to `.env.local` and fill in your Supabase project credentials:

   ```bash
   cp .env.example .env.local
   ```

   Required variables in `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ARCHITER_INGEST_API_KEY`

2. Apply the schema migration and seed data in your Supabase SQL Editor (or via Supabase CLI):
   - Schema & RLS policies: `supabase/migrations/0001_architer_schema.sql`
   - Idempotent demo dataset: `supabase/seed.sql`

3. Restart `npm run dev`. When `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) are present, Architer automatically switches from in-memory demo mode to `supabase` mode.

---

## Webhook Ingest API (`POST /api/v1/ingest`)

Accepts a single lead object or a batch `{ "source": "...", "leads": [...] }` in either camelCase or snake_case.

```bash
curl -X POST http://localhost:3000/api/v1/ingest \
  -H "Content-Type: application/json" \
  -H "x-architer-key: architer_dev_ingest_key_replace_me" \
  -d '{
    "firstName": "Aria",
    "lastName": "Patel",
    "email": "aria@vanta-prospect.io",
    "emailStatus": "verified",
    "phone": "+1-415-890-4421",
    "phoneScore": 91,
    "jobTitle": "VP OF REVENUE OPERATIONS",
    "companyName": "Vanta Prospect",
    "companyDomain": "https://www.vanta-prospect.io/pricing",
    "confidenceScore": 92,
    "source": "clay_waterfall"
  }'
```

**Response highlights:**
- `action`: `created` | `updated` | `deduped_noop` | `suppressed`
- `fieldsUpdated`: list of canonical fields written
- `overwritesBlocked`: array of `{ field, incomingSource, reason }` when human locks or overwrite policies reject a lower-priority/lower-confidence value
- `lead`: full normalized `StagedLead` record with `gateResults`, `fieldProvenance`, and `status`
- `auditEntries`: immutable audit entries created for the ingest event
