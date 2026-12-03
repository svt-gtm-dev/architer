-- Architer GTM Lead Staging & Governance DB Schema
-- Migration: 0001_architer_schema.sql
-- Standards: Postgres 15+ / Supabase RLS best practices, least privilege, no SECURITY DEFINER in public

begin;

-- Ensure pgcrypto / gen_random_uuid availability
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- 1. Trigger helper (SECURITY INVOKER, locked search_path)
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Workspaces & Membership
-- ---------------------------------------------------------------------------
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index workspaces_created_by_idx
  on public.workspaces (created_by)
  where created_by is not null;

create trigger trg_workspaces_updated_at
  before update on public.workspaces
  for each row execute function public.set_updated_at();

create table public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member'
    check (role in ('owner', 'admin', 'gtm_engineer', 'revops', 'sdr', 'member')),
  created_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create index workspace_members_workspace_id_idx
  on public.workspace_members (workspace_id);

create index workspace_members_user_id_idx
  on public.workspace_members (user_id);

-- ---------------------------------------------------------------------------
-- 3. Staged Leads (Upstream Staging Layer before CRM Promotion)
-- ---------------------------------------------------------------------------
create table public.staged_leads (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  first_name text not null default '',
  last_name text not null default '',
  full_name text not null check (length(trim(full_name)) > 0),
  email text,
  email_canonical text generated always as (nullif(lower(trim(email)), '')) stored,
  email_status text not null default 'unverified'
    check (email_status in ('verified', 'catch_all', 'invalid', 'unverified')),
  phone text,
  phone_score smallint not null default 0
    check (phone_score between 0 and 100),
  job_title text not null default '',
  normalized_title text not null default '',
  seniority text not null default 'unknown'
    check (seniority in ('c_level', 'vp', 'director', 'manager', 'ic', 'unknown')),
  department text not null default 'other'
    check (department in ('revenue_gtm', 'engineering', 'product', 'marketing', 'operations', 'finance', 'executive', 'other')),
  company_name text not null default '',
  company_domain text
    check (company_domain is null or company_domain = lower(trim(company_domain))),
  linkedin_url text,
  confidence_score smallint not null default 0
    check (confidence_score between 0 and 100),
  status text not null default 'staged'
    check (status in ('staged', 'quarantined', 'crm_ready', 'promoted', 'stale', 'suppressed')),
  freshness_state text not null default 'fresh'
    check (freshness_state in ('fresh', 'aging', 'stale')),
  last_verified_at timestamptz not null default now(),
  gate_results jsonb not null default '[]'::jsonb
    check (jsonb_typeof(gate_results) = 'array'),
  signal_reason text,
  crm_target text
    check (crm_target is null or crm_target in ('hubspot', 'salesforce', 'attio')),
  promoted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Required deduplication & lookup indexes
create unique index staged_leads_workspace_email_canonical_uidx
  on public.staged_leads (workspace_id, email_canonical)
  where email_canonical is not null;

create index staged_leads_workspace_company_domain_idx
  on public.staged_leads (workspace_id, company_domain);

create index staged_leads_workspace_status_idx
  on public.staged_leads (workspace_id, status);

create index staged_leads_workspace_last_verified_idx
  on public.staged_leads (workspace_id, last_verified_at);

create trigger trg_staged_leads_updated_at
  before update on public.staged_leads
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Field Provenance (Field-level lineage & human-verified locks)
-- ---------------------------------------------------------------------------
create table public.field_provenance (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  lead_id uuid not null references public.staged_leads(id) on delete cascade,
  field_name text not null check (length(trim(field_name)) > 0),
  field_value text,
  source text not null check (length(trim(source)) > 0),
  confidence smallint not null default 0
    check (confidence between 0 and 100),
  verified_at timestamptz not null default now(),
  locked_by_human boolean not null default false,
  locked_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lead_id, field_name)
);

create index field_provenance_workspace_id_idx
  on public.field_provenance (workspace_id);

create index field_provenance_lead_locked_idx
  on public.field_provenance (lead_id)
  where locked_by_human = true;

create trigger trg_field_provenance_updated_at
  before update on public.field_provenance
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Enrichment Attempts (Attempt Lineage & Negative Memory Cache)
-- ---------------------------------------------------------------------------
create table public.enrichment_attempts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  lead_id uuid not null references public.staged_leads(id) on delete cascade,
  provider text not null check (length(trim(provider)) > 0),
  field_target text not null check (length(trim(field_target)) > 0),
  outcome text not null
    check (outcome in ('found', 'not_found', 'error', 'skipped_cached')),
  credits_cost numeric(10,4) not null default 0
    check (credits_cost >= 0),
  note text not null default '',
  attempted_at timestamptz not null default now()
);

create index enrichment_attempts_lead_attempted_desc_idx
  on public.enrichment_attempts (lead_id, attempted_at desc);

create index enrichment_attempts_workspace_id_idx
  on public.enrichment_attempts (workspace_id);

create index enrichment_attempts_negative_cache_idx
  on public.enrichment_attempts (lead_id, provider, field_target, attempted_at desc);

-- ---------------------------------------------------------------------------
-- 6. Governance Rules (Promotion Gates & Overwrite Protection Policies)
-- ---------------------------------------------------------------------------
create table public.governance_rules (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  require_verified_email boolean not null default true,
  block_catch_all_emails boolean not null default true,
  min_phone_score smallint not null default 60
    check (min_phone_score between 0 and 100),
  min_confidence_score smallint not null default 75
    check (min_confidence_score between 0 and 100),
  max_freshness_days integer not null default 90
    check (max_freshness_days > 0),
  aging_threshold_days integer not null default 45
    check (aging_threshold_days > 0 and aging_threshold_days <= max_freshness_days),
  block_suppressed_domains boolean not null default true,
  require_normalized_title boolean not null default true,
  target_crm text not null default 'hubspot'
    check (target_crm in ('hubspot', 'salesforce', 'attio')),
  field_policies jsonb not null default '{
    "email": "highest_confidence",
    "phone": "protect_human_verified",
    "job_title": "protect_human_verified",
    "normalized_title": "source_priority",
    "company_name": "never_overwrite_blank",
    "linkedin_url": "never_overwrite_blank"
  }'::jsonb check (jsonb_typeof(field_policies) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id)
);

create trigger trg_governance_rules_updated_at
  before update on public.governance_rules
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 7. Suppression Entries (Customer, Opt-Out, Competitor, Hard Bounce Guards)
-- ---------------------------------------------------------------------------
create table public.suppression_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  match_type text not null
    check (match_type in ('domain', 'email')),
  match_value text not null
    check (match_value = lower(trim(match_value)) and length(match_value) > 0),
  reason text not null
    check (reason in ('existing_customer', 'opt_out', 'competitor', 'hard_bounce')),
  source text not null default 'manual',
  created_at timestamptz not null default now()
);

create unique index suppression_entries_workspace_match_uidx
  on public.suppression_entries (workspace_id, match_type, match_value);

-- ---------------------------------------------------------------------------
-- 8. SDR Feedback Loop (Field-Verified Corrections & Flags)
-- ---------------------------------------------------------------------------
create table public.sdr_feedback (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  lead_id uuid not null references public.staged_leads(id) on delete cascade,
  flag_type text not null
    check (flag_type in ('left_company', 'dead_number', 'wrong_icp', 'existing_customer', 'verified_direct_dial')),
  note text not null default '',
  reported_by text not null check (length(trim(reported_by)) > 0),
  resolved boolean not null default false,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index sdr_feedback_workspace_resolved_idx
  on public.sdr_feedback (workspace_id, resolved, created_at desc);

create index sdr_feedback_lead_id_idx
  on public.sdr_feedback (lead_id);

-- ---------------------------------------------------------------------------
-- 9. Audit Logs (Append-Only Governance & Diff Ledger)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  lead_id uuid references public.staged_leads(id) on delete set null,
  lead_email text,
  action text not null
    check (action in (
      'ingested',
      'field_updated',
      'overwrite_blocked',
      'field_locked',
      'gate_evaluated',
      'promoted_crm',
      'quarantined',
      'suppressed',
      'sdr_flagged',
      'rule_updated'
    )),
  actor text not null check (length(trim(actor)) > 0),
  summary text not null check (length(trim(summary)) > 0),
  diff jsonb check (diff is null or jsonb_typeof(diff) = 'object'),
  created_at timestamptz not null default now()
);

create index audit_logs_workspace_created_desc_idx
  on public.audit_logs (workspace_id, created_at desc);

create index audit_logs_lead_id_idx
  on public.audit_logs (lead_id)
  where lead_id is not null;

-- ---------------------------------------------------------------------------
-- 10. CRM Promotions (Outbox / Promotion History)
-- ---------------------------------------------------------------------------
create table public.crm_promotions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  lead_id uuid not null references public.staged_leads(id) on delete cascade,
  crm_target text not null
    check (crm_target in ('hubspot', 'salesforce', 'attio')),
  external_crm_id text,
  promotion_status text not null default 'pending'
    check (promotion_status in ('pending', 'succeeded', 'failed', 'rolled_back')),
  payload_snapshot jsonb not null default '{}'::jsonb
    check (jsonb_typeof(payload_snapshot) = 'object'),
  gate_snapshot jsonb not null default '[]'::jsonb
    check (jsonb_typeof(gate_snapshot) = 'array'),
  promoted_by text not null check (length(trim(promoted_by)) > 0),
  promoted_at timestamptz not null default now(),
  error_message text,
  created_at timestamptz not null default now()
);

create index crm_promotions_workspace_promoted_idx
  on public.crm_promotions (workspace_id, promoted_at desc);

create index crm_promotions_lead_id_idx
  on public.crm_promotions (lead_id);

-- ---------------------------------------------------------------------------
-- 11. Helper View (RLS-respecting security_invoker = true)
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
  count(fp.id) filter (where fp.locked_by_human) as human_locked_field_count
from public.staged_leads sl
left join public.field_provenance fp
  on fp.lead_id = sl.id
where sl.status in ('crm_ready', 'promoted')
  and sl.freshness_state <> 'stale'
group by sl.id;

-- ---------------------------------------------------------------------------
-- 12. Privileges & Row Level Security (All tables in public)
-- ---------------------------------------------------------------------------
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.staged_leads enable row level security;
alter table public.field_provenance enable row level security;
alter table public.enrichment_attempts enable row level security;
alter table public.governance_rules enable row level security;
alter table public.suppression_entries enable row level security;
alter table public.sdr_feedback enable row level security;
alter table public.audit_logs enable row level security;
alter table public.crm_promotions enable row level security;

-- Least privilege: revoke anonymous access and enforce append-only on audit_logs
revoke all on all tables in schema public from anon;
revoke update, delete on public.audit_logs from authenticated;
grant select on public.v_sdr_ready_leads to authenticated;

-- Workspaces policies
create policy workspaces_select_member
  on public.workspaces for select
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = workspaces.id
        and wm.user_id = (select auth.uid())
    )
  );

create policy workspaces_insert_creator
  on public.workspaces for insert
  to authenticated
  with check (
    created_by = (select auth.uid())
  );

create policy workspaces_update_admin
  on public.workspaces for update
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = workspaces.id
        and wm.user_id = (select auth.uid())
        and wm.role in ('owner', 'admin')
    )
  )
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = workspaces.id
        and wm.user_id = (select auth.uid())
        and wm.role in ('owner', 'admin')
    )
  );

create policy workspaces_delete_owner
  on public.workspaces for delete
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = workspaces.id
        and wm.user_id = (select auth.uid())
        and wm.role = 'owner'
    )
  );

-- Workspace Members policies (non-recursive: direct auth.uid() / workspaces ownership check)
create policy workspace_members_select_self
  on public.workspace_members for select
  to authenticated
  using (
    user_id = (select auth.uid())
  );

create policy workspace_members_insert_creator_self
  on public.workspace_members for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.workspaces w
      where w.id = workspace_members.workspace_id
        and w.created_by = (select auth.uid())
    )
  );

create policy workspace_members_delete_self
  on public.workspace_members for delete
  to authenticated
  using (
    user_id = (select auth.uid())
  );

-- Staged Leads policies
create policy staged_leads_select_member
  on public.staged_leads for select
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = staged_leads.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy staged_leads_insert_member
  on public.staged_leads for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = staged_leads.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy staged_leads_update_member
  on public.staged_leads for update
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = staged_leads.workspace_id
        and wm.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = staged_leads.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy staged_leads_delete_member
  on public.staged_leads for delete
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = staged_leads.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

-- Field Provenance policies
create policy field_provenance_select_member
  on public.field_provenance for select
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = field_provenance.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy field_provenance_insert_member
  on public.field_provenance for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = field_provenance.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy field_provenance_update_member
  on public.field_provenance for update
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = field_provenance.workspace_id
        and wm.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = field_provenance.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy field_provenance_delete_member
  on public.field_provenance for delete
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = field_provenance.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

-- Enrichment Attempts policies
create policy enrichment_attempts_select_member
  on public.enrichment_attempts for select
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = enrichment_attempts.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy enrichment_attempts_insert_member
  on public.enrichment_attempts for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = enrichment_attempts.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy enrichment_attempts_update_member
  on public.enrichment_attempts for update
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = enrichment_attempts.workspace_id
        and wm.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = enrichment_attempts.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy enrichment_attempts_delete_member
  on public.enrichment_attempts for delete
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = enrichment_attempts.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

-- Governance Rules policies
create policy governance_rules_select_member
  on public.governance_rules for select
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = governance_rules.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy governance_rules_insert_member
  on public.governance_rules for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = governance_rules.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy governance_rules_update_member
  on public.governance_rules for update
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = governance_rules.workspace_id
        and wm.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = governance_rules.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy governance_rules_delete_member
  on public.governance_rules for delete
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = governance_rules.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

-- Suppression Entries policies
create policy suppression_entries_select_member
  on public.suppression_entries for select
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = suppression_entries.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy suppression_entries_insert_member
  on public.suppression_entries for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = suppression_entries.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy suppression_entries_update_member
  on public.suppression_entries for update
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = suppression_entries.workspace_id
        and wm.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = suppression_entries.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy suppression_entries_delete_member
  on public.suppression_entries for delete
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = suppression_entries.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

-- SDR Feedback policies
create policy sdr_feedback_select_member
  on public.sdr_feedback for select
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = sdr_feedback.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy sdr_feedback_insert_member
  on public.sdr_feedback for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = sdr_feedback.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy sdr_feedback_update_member
  on public.sdr_feedback for update
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = sdr_feedback.workspace_id
        and wm.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = sdr_feedback.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy sdr_feedback_delete_member
  on public.sdr_feedback for delete
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = sdr_feedback.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

-- Audit Logs policies (APPEND-ONLY: SELECT and INSERT only, no UPDATE or DELETE)
create policy audit_logs_select_member
  on public.audit_logs for select
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = audit_logs.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy audit_logs_insert_member
  on public.audit_logs for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = audit_logs.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

-- CRM Promotions policies
create policy crm_promotions_select_member
  on public.crm_promotions for select
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = crm_promotions.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy crm_promotions_insert_member
  on public.crm_promotions for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = crm_promotions.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy crm_promotions_update_member
  on public.crm_promotions for update
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = crm_promotions.workspace_id
        and wm.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = crm_promotions.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy crm_promotions_delete_member
  on public.crm_promotions for delete
  to authenticated
  using (
    exists (
      select 1
      from public.workspace_members wm
      where wm.workspace_id = crm_promotions.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

commit;
