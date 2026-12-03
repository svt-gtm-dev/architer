import type {
  AiProspectingContext,
  AuditLogEntry,
  CrmSchemaContract,
  CrmTarget,
  EnrichmentAttempt,
  FieldProvenance,
  GateCheckResult,
  GovernanceRuleConfig,
  SdrFeedback,
  StagedLead,
  SuppressionEntry,
} from "@/types/architer";
import { DEFAULT_CRM_CONTRACTS } from "@/lib/governance/crm-builders";
import { DEFAULT_GOVERNANCE_RULES, DEFAULT_WORKSPACE_ID } from "./seed-data";
import { getSupabaseServerClient } from "./supabase";

interface StagedLeadRow {
  id: string;
  workspace_id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string | null;
  email_status: StagedLead["emailStatus"];
  phone: string | null;
  phone_score: number;
  job_title: string;
  normalized_title: string | null;
  seniority: StagedLead["seniority"];
  department: StagedLead["department"];
  company_name: string;
  company_domain: string | null;
  linkedin_url: string | null;
  confidence_score: number;
  status: StagedLead["status"];
  freshness_state: StagedLead["freshnessState"];
  last_verified_at: string;
  gate_results: GateCheckResult[] | null;
  signal_reason: string | null;
  source_platform: string | null;
  ai_context: AiProspectingContext | null;
  crm_mapped_fields: Record<string, unknown> | null;
  crm_target: CrmTarget | null;
  promoted_at: string | null;
  created_at: string;
  updated_at: string;
}

interface FieldProvenanceRow {
  id: string;
  workspace_id: string;
  lead_id: string;
  field_name: string;
  field_value: string | null;
  source: string;
  confidence: number;
  verified_at: string;
  locked_by_human: boolean;
  locked_by: string | null;
}

interface EnrichmentAttemptRow {
  id: string;
  workspace_id: string;
  lead_id: string;
  provider: string;
  field_target: string;
  outcome: EnrichmentAttempt["outcome"];
  credits_cost: number;
  note: string;
  attempted_at: string;
}

const SNAKE_TO_CAMEL_FIELD: Record<string, string> = {
  first_name: "firstName",
  last_name: "lastName",
  full_name: "fullName",
  email: "email",
  email_status: "emailStatus",
  phone: "phone",
  job_title: "jobTitle",
  normalized_title: "normalizedTitle",
  company_name: "companyName",
  company_domain: "companyDomain",
  linkedin_url: "linkedinUrl",
};

const CAMEL_TO_SNAKE_FIELD: Record<string, string> = Object.fromEntries(
  Object.entries(SNAKE_TO_CAMEL_FIELD).map(([k, v]) => [v, k])
);

function mapLeadRow(
  row: StagedLeadRow,
  provenanceRows: FieldProvenanceRow[],
  attemptRows: EnrichmentAttemptRow[]
): StagedLead {
  const fieldProvenance: Record<string, FieldProvenance> = {};
  for (const prov of provenanceRows) {
    const camelField = SNAKE_TO_CAMEL_FIELD[prov.field_name] ?? prov.field_name;
    fieldProvenance[camelField] = {
      field: camelField,
      value: prov.field_value,
      source: prov.source,
      confidence: prov.confidence,
      verifiedAt: prov.verified_at,
      lockedByHuman: prov.locked_by_human,
      ...(prov.locked_by ? { lockedBy: prov.locked_by } : {}),
    };
  }

  const attempts: EnrichmentAttempt[] = attemptRows.map((a) => ({
    id: a.id,
    leadId: a.lead_id,
    provider: a.provider,
    fieldTarget: a.field_target,
    outcome: a.outcome,
    creditsCost: Number(a.credits_cost ?? 0),
    note: a.note ?? "",
    attemptedAt: a.attempted_at,
  }));

  return {
    id: row.id,
    firstName: row.first_name ?? "",
    lastName: row.last_name ?? "",
    fullName: row.full_name,
    email: row.email,
    emailStatus: row.email_status,
    phone: row.phone,
    phoneScore: row.phone_score ?? 0,
    jobTitle: row.job_title ?? "",
    normalizedTitle: row.normalized_title ? row.normalized_title : null,
    seniority: row.seniority ?? "unknown",
    department: row.department ?? "other",
    companyName: row.company_name ?? "",
    companyDomain: row.company_domain,
    linkedinUrl: row.linkedin_url,
    confidenceScore: row.confidence_score ?? 0,
    status: row.status,
    freshnessState: row.freshness_state,
    lastVerifiedAt: row.last_verified_at,
    fieldProvenance,
    attempts,
    gateResults: Array.isArray(row.gate_results) ? row.gate_results : [],
    ...(row.signal_reason ? { signalReason: row.signal_reason } : {}),
    sourcePlatform: row.source_platform ?? null,
    ...(row.ai_context && Object.keys(row.ai_context).length > 0
      ? { aiContext: row.ai_context }
      : {}),
    ...(row.crm_mapped_fields && Object.keys(row.crm_mapped_fields).length > 0
      ? { crmMappedFields: row.crm_mapped_fields }
      : {}),
    crmTarget: row.crm_target ?? null,
    promotedAt: row.promoted_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function resolveSupabaseWorkspaceId(): Promise<string> {
  const client = await getSupabaseServerClient();
  if (!client) return DEFAULT_WORKSPACE_ID;

  const { data, error } = await client
    .from("workspaces")
    .select("id")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw error;

  return (data?.id as string | undefined) ?? DEFAULT_WORKSPACE_ID;
}

export async function fetchAllFromSupabase() {
  const client = await getSupabaseServerClient();
  if (!client) throw new Error("Supabase client is not configured");

  const workspaceId = await resolveSupabaseWorkspaceId();

  const [leadsRes, provRes, attRes, rulesRes, supRes, fbRes, audRes] =
    await Promise.all([
      client
        .from("staged_leads")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("updated_at", { ascending: false }),
      client
        .from("field_provenance")
        .select("*")
        .eq("workspace_id", workspaceId),
      client
        .from("enrichment_attempts")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("attempted_at", { ascending: false }),
      client
        .from("governance_rules")
        .select("*")
        .eq("workspace_id", workspaceId)
        .maybeSingle(),
      client
        .from("suppression_entries")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false }),
      client
        .from("sdr_feedback")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false }),
      client
        .from("audit_logs")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(200),
    ]);

  for (const res of [leadsRes, provRes, attRes, rulesRes, supRes, fbRes, audRes]) {
    if (res.error) throw res.error;
  }

  const provByLead = new Map<string, FieldProvenanceRow[]>();
  for (const p of (provRes.data ?? []) as FieldProvenanceRow[]) {
    const arr = provByLead.get(p.lead_id) ?? [];
    arr.push(p);
    provByLead.set(p.lead_id, arr);
  }

  const attByLead = new Map<string, EnrichmentAttemptRow[]>();
  for (const a of (attRes.data ?? []) as EnrichmentAttemptRow[]) {
    const arr = attByLead.get(a.lead_id) ?? [];
    arr.push(a);
    attByLead.set(a.lead_id, arr);
  }

  const leads = ((leadsRes.data ?? []) as StagedLeadRow[]).map((row) =>
    mapLeadRow(row, provByLead.get(row.id) ?? [], attByLead.get(row.id) ?? [])
  );

  const rawRules = rulesRes.data as Record<string, unknown> | null;
  const resolvedTargetCrm: CrmTarget =
    (rawRules?.target_crm as CrmTarget | undefined) ?? "hubspot";
  const rawContract = rawRules?.crm_schema_contract as
    | Partial<CrmSchemaContract>
    | undefined;
  const crmSchemaContract: CrmSchemaContract =
    rawContract &&
    typeof rawContract === "object" &&
    rawContract.crm &&
    Array.isArray(rawContract.fieldMappings) &&
    rawContract.noteConfig
      ? (rawContract as CrmSchemaContract)
      : DEFAULT_CRM_CONTRACTS[resolvedTargetCrm] ?? DEFAULT_CRM_CONTRACTS.hubspot;

  const rules: GovernanceRuleConfig = rawRules
    ? {
        requireVerifiedEmail: Boolean(rawRules.require_verified_email),
        blockCatchAllEmails: Boolean(rawRules.block_catch_all_emails),
        minPhoneScore: Number(rawRules.min_phone_score ?? 60),
        minConfidenceScore: Number(rawRules.min_confidence_score ?? 75),
        maxFreshnessDays: Number(rawRules.max_freshness_days ?? 90),
        agingThresholdDays: Number(rawRules.aging_threshold_days ?? 45),
        blockSuppressedDomains: Boolean(rawRules.block_suppressed_domains),
        requireNormalizedTitle: Boolean(rawRules.require_normalized_title),
        targetCrm: resolvedTargetCrm,
        fieldPolicies: normalizeFieldPolicies(
          (rawRules.field_policies as Record<string, GovernanceRuleConfig["fieldPolicies"][string]>) ??
            DEFAULT_GOVERNANCE_RULES.fieldPolicies
        ),
        crmSchemaContract,
      }
    : { ...DEFAULT_GOVERNANCE_RULES };

  const suppressionEntries: SuppressionEntry[] = (supRes.data ?? []).map(
    (s: Record<string, unknown>) => ({
      id: String(s.id),
      matchType: s.match_type as SuppressionEntry["matchType"],
      matchValue: String(s.match_value),
      reason: s.reason as SuppressionEntry["reason"],
      source: String(s.source ?? "manual"),
      createdAt: String(s.created_at),
    })
  );

  const feedback: SdrFeedback[] = (fbRes.data ?? []).map(
    (f: Record<string, unknown>) => ({
      id: String(f.id),
      leadId: String(f.lead_id),
      flagType: f.flag_type as SdrFeedback["flagType"],
      note: String(f.note ?? ""),
      reportedBy: String(f.reported_by),
      resolved: Boolean(f.resolved),
      createdAt: String(f.created_at),
    })
  );

  const auditLogs: AuditLogEntry[] = (audRes.data ?? []).map(
    (a: Record<string, unknown>) => ({
      id: String(a.id),
      leadId: (a.lead_id as string | null) ?? null,
      leadEmail: (a.lead_email as string | null) ?? null,
      action: a.action as AuditLogEntry["action"],
      actor: String(a.actor),
      summary: String(a.summary),
      diff: (a.diff as AuditLogEntry["diff"]) ?? undefined,
      createdAt: String(a.created_at),
    })
  );

  return {
    workspaceId,
    leads,
    rules,
    suppressionEntries,
    feedback,
    auditLogs,
  };
}

function normalizeFieldPolicies(
  raw: Record<string, GovernanceRuleConfig["fieldPolicies"][string]>
): GovernanceRuleConfig["fieldPolicies"] {
  const result: GovernanceRuleConfig["fieldPolicies"] = {};
  for (const [key, val] of Object.entries(raw)) {
    const camel = SNAKE_TO_CAMEL_FIELD[key] ?? key;
    result[camel] = val;
  }
  return result;
}

function clampScore(value: number | undefined | null): number {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export async function upsertLeadInSupabase(
  workspaceId: string,
  lead: StagedLead
): Promise<void> {
  const client = await getSupabaseServerClient();
  if (!client) return;

  const cleanEmail = lead.email?.trim() || null;
  const cleanDomain = lead.companyDomain?.trim().toLowerCase() || null;
  const cleanFullName = lead.fullName?.trim() || cleanEmail || "Unknown Lead";

  const { error: leadErr } = await client.from("staged_leads").upsert({
    id: lead.id,
    workspace_id: workspaceId,
    first_name: lead.firstName ?? "",
    last_name: lead.lastName ?? "",
    full_name: cleanFullName,
    email: cleanEmail,
    email_status: lead.emailStatus,
    phone: lead.phone?.trim() || null,
    phone_score: clampScore(lead.phoneScore),
    job_title: lead.jobTitle ?? "",
    normalized_title: lead.normalizedTitle ?? "",
    seniority: lead.seniority,
    department: lead.department,
    company_name: lead.companyName ?? "",
    company_domain: cleanDomain,
    linkedin_url: lead.linkedinUrl?.trim() || null,
    confidence_score: clampScore(lead.confidenceScore),
    status: lead.status,
    freshness_state: lead.freshnessState,
    last_verified_at: lead.lastVerifiedAt,
    gate_results: Array.isArray(lead.gateResults) ? lead.gateResults : [],
    signal_reason: lead.signalReason?.trim() || null,
    source_platform: lead.sourcePlatform?.trim() || null,
    ai_context:
      lead.aiContext && typeof lead.aiContext === "object" ? lead.aiContext : {},
    crm_mapped_fields:
      lead.crmMappedFields && typeof lead.crmMappedFields === "object"
        ? lead.crmMappedFields
        : {},
    crm_target: lead.crmTarget ?? null,
    promoted_at: lead.promotedAt ?? null,
  });

  if (leadErr) throw leadErr;

  const provByFieldName = new Map<
    string,
    {
      workspace_id: string;
      lead_id: string;
      field_name: string;
      field_value: string | null;
      source: string;
      confidence: number;
      verified_at: string;
      locked_by_human: boolean;
      locked_by: string | null;
    }
  >();

  for (const prov of Object.values(lead.fieldProvenance)) {
    const fieldName = (CAMEL_TO_SNAKE_FIELD[prov.field] ?? prov.field).trim();
    if (!fieldName) continue;
    provByFieldName.set(fieldName, {
      workspace_id: workspaceId,
      lead_id: lead.id,
      field_name: fieldName,
      field_value: prov.value ?? null,
      source: prov.source?.trim() || "unknown",
      confidence: clampScore(prov.confidence),
      verified_at: prov.verifiedAt,
      locked_by_human: Boolean(prov.lockedByHuman),
      locked_by: prov.lockedBy?.trim() || null,
    });
  }

  const provRecords = Array.from(provByFieldName.values());

  if (provRecords.length > 0) {
    const { error: provErr } = await client
      .from("field_provenance")
      .upsert(provRecords, { onConflict: "lead_id,field_name" });
    if (provErr) throw provErr;
  }
}

export async function insertAuditLogsInSupabase(
  workspaceId: string,
  entries: AuditLogEntry[]
): Promise<void> {
  const client = await getSupabaseServerClient();
  if (!client || entries.length === 0) return;

  const { error } = await client.from("audit_logs").insert(
    entries.map((entry) => ({
      id: entry.id,
      workspace_id: workspaceId,
      lead_id: entry.leadId ?? null,
      lead_email: entry.leadEmail?.trim() || null,
      action: entry.action,
      actor: entry.actor?.trim() || "system",
      summary: entry.summary?.trim() || entry.action,
      diff:
        entry.diff && typeof entry.diff === "object" && !Array.isArray(entry.diff)
          ? entry.diff
          : null,
      created_at: entry.createdAt,
    }))
  );
  if (error) throw error;
}

export async function insertAttemptsInSupabase(
  workspaceId: string,
  attempts: EnrichmentAttempt[]
): Promise<void> {
  const client = await getSupabaseServerClient();
  if (!client || attempts.length === 0) return;

  const { error } = await client.from("enrichment_attempts").insert(
    attempts.map((a) => ({
      id: a.id,
      workspace_id: workspaceId,
      lead_id: a.leadId,
      provider: a.provider?.trim() || "unknown",
      field_target: a.fieldTarget?.trim() || "unknown",
      outcome: a.outcome,
      credits_cost: Math.max(0, Number(a.creditsCost ?? 0)),
      note: a.note ?? "",
      attempted_at: a.attemptedAt,
    }))
  );
  if (error) throw error;
}
