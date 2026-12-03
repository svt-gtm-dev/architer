-- Architer GTM Lead Staging & Governance DB Schema (v2 AI-Native + CRM Contracts)
-- Migration: 0002_ai_governance_crm_schema.sql
-- Standards: Postgres 15+ / Supabase RLS best practices, least privilege, no SECURITY DEFINER in public

-- ---------------------------------------------------------------------------
-- 1. Extend staged_leads with source_platform, ai_context, and crm_mapped_fields
-- ---------------------------------------------------------------------------
alter table public.staged_leads
  add column if not exists source_platform text;

alter table public.staged_leads
  add column if not exists ai_context jsonb not null default '{}'::jsonb;

alter table public.staged_leads
  add column if not exists crm_mapped_fields jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.staged_leads'::regclass
      and conname = 'staged_leads_ai_context_is_object_check'
  ) then
    alter table public.staged_leads
      add constraint staged_leads_ai_context_is_object_check
      check (jsonb_typeof(ai_context) = 'object');
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.staged_leads'::regclass
      and conname = 'staged_leads_crm_mapped_fields_is_object_check'
  ) then
    alter table public.staged_leads
      add constraint staged_leads_crm_mapped_fields_is_object_check
      check (jsonb_typeof(crm_mapped_fields) = 'object');
  end if;
end
$$;

create index if not exists staged_leads_workspace_source_platform_idx
  on public.staged_leads (workspace_id, source_platform)
  where source_platform is not null;

-- ---------------------------------------------------------------------------
-- 2. Extend governance_rules with crm_schema_contract
-- ---------------------------------------------------------------------------
alter table public.governance_rules
  add column if not exists crm_schema_contract jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.governance_rules'::regclass
      and conname = 'governance_rules_crm_schema_contract_is_object_check'
  ) then
    alter table public.governance_rules
      add constraint governance_rules_crm_schema_contract_is_object_check
      check (jsonb_typeof(crm_schema_contract) = 'object');
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 3. Expand CRM target check constraints to ('hubspot', 'salesforce', 'pipedrive', 'attio', 'zoho')
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select
      c.conrelid::regclass as tbl,
      c.conname
    from pg_constraint c
    where c.contype = 'c'
      and c.conrelid in (
        'public.staged_leads'::regclass,
        'public.governance_rules'::regclass,
        'public.crm_promotions'::regclass
      )
      and (
        pg_get_constraintdef(c.oid) ilike '%crm_target%'
        or pg_get_constraintdef(c.oid) ilike '%target_crm%'
      )
  loop
    execute format('alter table %s drop constraint if exists %I', r.tbl, r.conname);
  end loop;
end
$$;

alter table public.staged_leads
  add constraint staged_leads_crm_target_check
  check (
    crm_target is null
    or crm_target in ('hubspot', 'salesforce', 'pipedrive', 'attio', 'zoho')
  );

alter table public.governance_rules
  add constraint governance_rules_target_crm_check
  check (
    target_crm in ('hubspot', 'salesforce', 'pipedrive', 'attio', 'zoho')
  );

alter table public.crm_promotions
  add constraint crm_promotions_crm_target_check
  check (
    crm_target in ('hubspot', 'salesforce', 'pipedrive', 'attio', 'zoho')
  );

-- ---------------------------------------------------------------------------
-- 4. Recreate v_sdr_ready_leads with security_invoker = true + AI columns
-- ---------------------------------------------------------------------------
create or replace view public.v_sdr_ready_leads
with (security_invoker = true)
as
select
  sl.id,
  sl.workspace_id,
  sl.first_name,
  sl.last_name,
  sl.full_name,
  sl.email,
  sl.email_canonical,
  sl.email_status,
  sl.phone,
  sl.phone_score,
  sl.job_title,
  sl.normalized_title,
  sl.seniority,
  sl.department,
  sl.company_name,
  sl.company_domain,
  sl.linkedin_url,
  sl.confidence_score,
  sl.status,
  sl.freshness_state,
  sl.last_verified_at,
  sl.signal_reason,
  sl.crm_target,
  sl.promoted_at,
  count(fp.id) filter (where fp.locked_by_human) as human_locked_field_count,
  sl.source_platform,
  sl.ai_context
from public.staged_leads sl
left join public.field_provenance fp
  on fp.lead_id = sl.id
where sl.status in ('crm_ready', 'promoted')
  and sl.freshness_state <> 'stale'
group by sl.id;

revoke all on public.v_sdr_ready_leads from anon;
grant select on public.v_sdr_ready_leads to authenticated;
