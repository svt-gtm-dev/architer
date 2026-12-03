# Architer System Architecture

Architer is an **upstream GTM Lead Staging & Governance Database** built on **Supabase Postgres (with Row Level Security)**, **Next.js App Router**, and **Vercel**. It sits between high-volume enrichment pipelines (Clay, Apollo, Prospeo, LeadMagic, FullEnrich, n8n webhooks) and downstream systems of record (HubSpot, Salesforce, Attio, AI SDRs).

---

## 1. End-to-End Pipeline

```mermaid
flowchart LR
  Sources["Enrichment & Signal Sources (Clay, Apollo, Webhooks)"] --> Ingest["Ingest & Normalization Engine"]
  Ingest --> Supp["Suppression & Canonical Dedup Guard"]
  Supp -->|Match| Suppressed["Status: suppressed"]
  Supp -->|Clean| Diff["Diff & Overwrite Protection Engine"]
  Diff --> Prov["field_provenance & audit_logs"]
  Diff --> Gate["Promotion Gate Engine"]
  Gate -->|Fail| Quarantined["Status: quarantined"]
  Gate -->|Pass| Ready["Status: crm_ready"]
  Ready --> View["v_sdr_ready_leads (security_invoker)"]
  Ready --> Promote["CRM Outbox (crm_promotions)"]
  Promote --> CRM["HubSpot / Salesforce / Attio"]
  View --> SDR["SDR Feedback Loop (sdr_feedback)"]
  SDR -->|dead_number / left_company| Quarantined
  SDR -->|verified_direct_dial| Prov
```

---

## 2. Core Subsystems

### 2.1 Upstream Staging Database (`public.staged_leads`)
Instead of writing raw enrichment rows directly into a CRM—which causes field sprawl and inflates per-contact CRM billing—Architer persists every prospect in `public.staged_leads` scoped by `workspace_id`.

- **Lifecycle States (`status`):** `staged`, `quarantined`, `crm_ready`, `promoted`, `stale`, `suppressed`.
- **Canonical Deduplication:** A generated column `email_canonical` (`nullif(lower(trim(email)), '')`) paired with the partial unique index `staged_leads_workspace_email_canonical_uidx` prevents duplicate contacts per workspace while still allowing un-emailed leads (`email_canonical IS NULL`) to stage.
- **Query Indexes:** Composite indexes on `(workspace_id, company_domain)`, `(workspace_id, status)`, and `(workspace_id, last_verified_at)` power fast domain grouping, queue filtering, and freshness sweeps.

### 2.2 Normalization Layer
Incoming webhook payloads are normalized before diff evaluation:
- **Email & Domain:** Trimmed and lowercased (`email_canonical`, `company_domain`).
- **Title Classification:** Raw `job_title` strings are mapped to canonical `normalized_title`, `seniority` (`c_level | vp | director | manager | ic | unknown`), and `department` (`revenue_gtm | engineering | product | marketing | operations | finance | executive | other`) so promotion gates and routing rules operate on structured attributes rather than noisy titles.

### 2.3 Diff & Overwrite Protection Engine (`public.field_provenance`)
Every governed field (`email`, `phone`, `job_title`, `normalized_title`, `company_name`, `linkedin_url`) has a corresponding record in `public.field_provenance` (`unique (lead_id, field_name)`) tracking `source`, `confidence` (`0–100`), `verified_at`, `locked_by_human`, and `locked_by`.

Incoming updates are evaluated against `governance_rules.field_policies`:
1. `protect_human_verified`: Rejects any automated overwrite when `locked_by_human = true`.
2. `never_overwrite_blank`: Rejects incoming null/empty strings if an existing non-blank value is present.
3. `highest_confidence`: Replaces the existing value only when the incoming source confidence exceeds the stored provenance confidence.
4. `source_priority`: Resolves conflicts using an ordered source precedence list.

Every rejected overwrite emits an immutable `audit_logs` record (`action = 'overwrite_blocked'`) with a before/after `diff` payload.

### 2.4 Attempt Lineage & Negative Memory (`public.enrichment_attempts`)
`public.enrichment_attempts` logs every enrichment lookup (`provider`, `field_target`, `outcome` in `found | not_found | error | skipped_cached`, `credits_cost`, `attempted_at`).
- Indexed by `(lead_id, attempted_at desc)` and `(lead_id, provider, field_target, attempted_at desc)`.
- Before triggering a paid enrichment waterfall step, the orchestrator checks for recent `not_found` outcomes within a cache TTL window and records `skipped_cached` (`credits_cost = 0`) instead of re-spending credits.

### 2.5 Suppression Guard (`public.suppression_entries`)
`public.suppression_entries` enforces per-workspace uniqueness on `(workspace_id, match_type, match_value)` (`domain` or `email`) for `existing_customer`, `opt_out`, `competitor`, and `hard_bounce`. Matching leads are immediately transitioned to `suppressed` during ingest and blocked from CRM promotion.

### 2.6 Promotion Gate Engine (`public.governance_rules` & `public.crm_promotions`)
Each workspace maintains a single `public.governance_rules` configuration defining:
- `require_verified_email` and `block_catch_all_emails`
- `min_phone_score` (`0–100`) and `min_confidence_score` (`0–100`)
- `aging_threshold_days` and `max_freshness_days`
- `block_suppressed_domains` and `require_normalized_title`
- `target_crm` (`hubspot | salesforce | attio`)

Evaluating a lead writes structured `GateCheckResult[]` items to `staged_leads.gate_results`. Leads passing all blocker rules transition to `crm_ready`; failures move to `quarantined` with explicit gate reasons. Promoting a `crm_ready` lead records an outbox entry in `public.crm_promotions` capturing `payload_snapshot`, `gate_snapshot`, `external_crm_id`, and `promoted_by`.

### 2.7 Time-Decay Freshness
Lead trust decays over time based on `last_verified_at` relative to `governance_rules`:
- `fresh`: age `<= aging_threshold_days` (default `45` days)
- `aging`: `aging_threshold_days < age <= max_freshness_days` (default `46–90` days)
- `stale`: age `> max_freshness_days` (default `> 90` days), transitioning the lead to `status = 'stale'` so it drops out of `v_sdr_ready_leads` until re-verified.

### 2.8 SDR Feedback Loop & Helper View (`public.sdr_feedback`, `public.v_sdr_ready_leads`)
- `public.v_sdr_ready_leads` exposes only `crm_ready` and `promoted` leads where `freshness_state <> 'stale'`, joined with `human_locked_field_count` from `field_provenance`.
- SDRs submit structured flags via `public.sdr_feedback` (`left_company`, `dead_number`, `wrong_icp`, `existing_customer`, `verified_direct_dial`):
  - `verified_direct_dial` locks the `phone` provenance record (`locked_by_human = true`).
  - `dead_number` / `left_company` / `wrong_icp` quarantine the lead and trigger re-verification.
  - `existing_customer` adds a suppression entry and moves the lead to `suppressed`.

---

## 3. Security, Multi-Tenancy & Deployment Stack

| Layer | Technology / Mechanism | Design Guarantees |
| --- | --- | --- |
| **Database** | Supabase Postgres | Normalized relational schema (`0001_architer_schema.sql`) with `timestamptz`, `CHECK` constraints, and partial/composite indexes. |
| **Tenant Isolation** | Row Level Security (RLS) | RLS enabled on all 10 `public` tables; policies target `TO authenticated` using `(select auth.uid())` against `public.workspace_members`; `UPDATE` policies enforce both `USING` and `WITH CHECK`; zero `SECURITY DEFINER` functions in `public`; `v_sdr_ready_leads` uses `WITH (security_invoker = true)`. |
| **Audit Integrity** | Append-Only `audit_logs` | `authenticated` has `SELECT` and `INSERT` policies only; `UPDATE` and `DELETE` privileges are revoked from `authenticated` and `anon`. |
| **Application & API** | Next.js App Router on Vercel | Server-side ingestion API routes validate API keys and use `SUPABASE_SERVICE_ROLE_KEY` strictly on the server; client UI uses `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` + `@supabase/ssr` authenticated sessions. |
