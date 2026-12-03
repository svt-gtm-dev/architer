# Architer Market Validation: LinkedIn GTM, Clay & RevOps Practitioner Findings

This document distills the operator pain points, brittle workarounds, and architectural requirements validated directly with GTM Engineers, Clay Partners, RevOps leaders, and SDRs on LinkedIn.

---

## 1. Core Validated Pain Points

### 1.1 CRM Enrichment Sprawl & Field Sprawl
- **Validated by:** Perry Nalevka, Andreas Wernicke
- **The Problem:** Teams push raw outputs from multiple enrichment vendors (Clay, Apollo, Prospeo, LeadMagic, FullEnrich) directly into HubSpot or Salesforce. Every vendor integration creates custom properties (`apollo_phone`, `clay_email_2`, `zoominfo_title_raw`), causing schema bloat, conflicting values, and brittle CRM workflows.
- **Architer Solution:** Architer sits **upstream of the CRM** as a canonical staging database (`public.staged_leads`). Vendor outputs are normalized into canonical fields (`email_canonical`, `normalized_title`, `seniority`, `department`) while source attribution is isolated in `public.field_provenance` rather than polluting CRM object schemas.

### 1.2 Per-Contact CRM Pricing Forcing Deletion of "Not Now" Lists
- **Validated by:** Shayan Ahmed, Shani Wolf
- **The Problem:** Seat- and contact-tier pricing in HubSpot and Salesforce penalizes storing exploratory TAM lists, disqualified prospects, or "not now" accounts inside the CRM. RevOps teams are forced to periodically purge thousands of contacts—losing historical enrichment context and suppression history—only to pay to re-enrich the same people months later.
- **Architer Solution:** Architer keeps unready, quarantined, and "not now" leads in Postgres (`staged`, `quarantined`, `stale`) at database storage cost rather than CRM marketing-contact cost. Only leads passing all promotion gates (`crm_ready`) are promoted to the CRM (`public.crm_promotions`).

### 1.3 Third-Party Waterfalls Overwriting Human-Verified Data
- **Validated by:** Juan Felipe Campos
- **The Problem:** Automated enrichment webhooks blindly overwrite CRM fields. When an SDR or AE updates a prospect's direct mobile number or confirmed title after a live call, the next Clay or Apollo sync can clobber that human-verified value with a generic HQ switchboard or outdated directory title.
- **Architer Solution:** `public.field_provenance` tracks `source`, `confidence`, `verified_at`, and `locked_by_human` per field. Architer's diff and overwrite-protection engine enforces configurable `field_policies` (`protect_human_verified`, `never_overwrite_blank`, `highest_confidence`, `source_priority`) in `public.governance_rules`. Any blocked overwrite is recorded in `public.audit_logs` with `action = 'overwrite_blocked'` and a structured `diff`.

### 1.4 Lack of Attempt Lineage & Negative Memory Burning Enrichment Credits
- **Validated by:** Andreas Wernicke, JMC Go-to-Market Systems
- **The Problem:** Enrichment tables rarely persist *failed* lookup attempts across runs. When lists are re-imported or workflows re-trigger, teams repeatedly pay Apollo, Findymail, or waterfall providers to look up the exact same missing phone number or catch-all email.
- **Architer Solution:** `public.enrichment_attempts` records every provider call (`provider`, `field_target`, `outcome` in `found | not_found | error | skipped_cached`, `credits_cost`, `attempted_at`). Before calling a paid provider, pipelines check recent `not_found` attempts for `(lead_id, provider, field_target)` and log `skipped_cached` (`credits_cost = 0`) instead of burning credits again.

### 1.5 Duplicate & Customer Collisions Breaking AI SDRs
- **Validated by:** Fatima Z.
- **The Problem:** AI SDRs and automated outbound sequencers fail catastrophically when duplicate contacts slip past list filters or when prospects at active customer accounts, competitors, or prior opt-outs enter sequences.
- **Architer Solution:**
  - `staged_leads_workspace_email_canonical_uidx` enforces per-workspace uniqueness on `email_canonical` (`WHERE email_canonical IS NOT NULL`).
  - `public.suppression_entries` enforces unique `(workspace_id, match_type, match_value)` rules for `existing_customer`, `opt_out`, `competitor`, and `hard_bounce`.
  - Incoming leads matching a suppressed email or `company_domain` are immediately marked `suppressed` before they can ever reach `crm_ready` or `crm_promotions`.

### 1.6 SDRs Dialing Stale Contacts Without Confidence Scores
- **Validated by:** Nageshwar Pandey, Arthur Ivanysh
- **The Problem:** SDRs waste call blocks dialing disconnected switchboards or contacts who changed jobs months ago because CRM views expose raw phone/email strings without freshness age or confidence scores.
- **Architer Solution:**
  - `staged_leads` tracks `confidence_score`, `phone_score`, `freshness_state` (`fresh | aging | stale`), and `last_verified_at`.
  - `public.v_sdr_ready_leads` exposes only verified, non-stale `crm_ready` and `promoted` leads alongside confidence scores and human-locked field counts.
  - `public.sdr_feedback` captures field-level corrections (`dead_number`, `left_company`, `wrong_icp`, `existing_customer`, `verified_direct_dial`) that immediately quarantine stale records or lock verified dials.

---

## 2. Current Brittle Workarounds vs. Architer

| Workaround | Why Operators Build It | Where It Breaks | How Architer Replaces It |
| --- | --- | --- | --- |
| **Clay + Airtable / Google Sheets** | Cheap staging layer outside HubSpot/Salesforce to avoid per-contact CRM fees. | Hits row limits, lacks transactional dedup on canonical email, no field-level provenance locks, and spreadsheets silently overwrite formulas/cells. | Purpose-built Supabase Postgres schema with partial unique email index, field-level `locked_by_human` guards, and append-only `audit_logs`. |
| **Clay + n8n + DIY Postgres / Supabase** | GTM engineers wire webhooks into a raw Postgres table to cache enrichment and filter customers. | Every team rebuilds normalization, overwrite protection, promotion gates, freshness decay, and SDR feedback UI from scratch—and often skips RLS or audit trails. | Turnkey governance engine + RLS-protected multi-tenant Postgres schema + Command Studio UI for quarantine triage, rules, suppression, and one-click CRM promotion. |

---

## 3. Practitioner Requirement Summary

1. **Zero silent overwrites** of human-verified fields (`protect_human_verified`).
2. **Hard suppression & dedup gates** upstream of HubSpot/Salesforce/Attio and AI SDRs.
3. **Negative memory** (`enrichment_attempts`) to eliminate duplicate credit spend.
4. **Explicit promotion gates** (`governance_rules`) separating raw staging (`staged`, `quarantined`, `stale`) from CRM-safe records (`crm_ready`, `promoted`).
5. **Closed-loop SDR feedback** (`sdr_feedback`) with transparent confidence and freshness visibility (`v_sdr_ready_leads`).
