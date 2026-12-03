export type LeadStatus =
  | "staged"
  | "quarantined"
  | "crm_ready"
  | "promoted"
  | "stale"
  | "suppressed";

export type EmailStatus = "verified" | "catch_all" | "invalid" | "unverified";

export type FreshnessState = "fresh" | "aging" | "stale";

export type SeniorityLevel =
  | "c_level"
  | "vp"
  | "director"
  | "manager"
  | "ic"
  | "unknown";

export type DepartmentFunction =
  | "revenue_gtm"
  | "engineering"
  | "product"
  | "marketing"
  | "operations"
  | "finance"
  | "executive"
  | "other";

export type OverwritePolicy =
  | "never_overwrite_blank"
  | "protect_human_verified"
  | "highest_confidence"
  | "source_priority";

export type CrmTarget =
  | "hubspot"
  | "salesforce"
  | "pipedrive"
  | "attio"
  | "zoho";

export type ProspectingCategory =
  | "enrichment_ai"
  | "b2b_database"
  | "outbound_ai"
  | "buying_signals";

export interface ProspectingPlatformInfo {
  id: string;
  name: string;
  category: ProspectingCategory;
  tagline: string;
  aiFields: string[];
  typicalPayloadKeys: string[];
  samplePayload: Record<string, unknown>;
}

export interface AiProspectingContext {
  sourcePlatform?: string;
  aiResearchSummary?: string;
  aiIcebreaker?: string;
  buyingSignals?: string[];
  painPoints?: string[];
  techStack?: string[];
  intentScore?: number;
  recommendedAngle?: string;
  enigmaSignals?: Record<string, string | number>;
  rawExtraFields?: Record<string, unknown>;
}

export interface CrmFieldMapping {
  architerField: string;
  crmProperty: string;
  required: boolean;
  defaultValue?: string;
  allowedValues?: string[];
}

export interface CrmNoteConfig {
  enabled: boolean;
  titleTemplate: string;
  includeAiSummary: boolean;
  includeIcebreaker: boolean;
  includeSignals: boolean;
  includeTechStack: boolean;
  includeProvenance: boolean;
  includeRawExtraFields: boolean;
}

export interface CrmSchemaContract {
  crm: CrmTarget;
  objectType: string;
  fieldMappings: CrmFieldMapping[];
  noteConfig: CrmNoteConfig;
}

export interface CrmApiRequestStep {
  step: number;
  label: string;
  method: "POST" | "PATCH";
  endpoint: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

export interface CrmSyncBundle {
  crm: CrmTarget;
  mappedFields: Record<string, unknown>;
  noteTitle: string;
  noteFormat: "html" | "markdown" | "text";
  noteBody: string;
  requests: CrmApiRequestStep[];
  schemaWarnings: string[];
}

export interface FieldProvenance {
  field: string;
  value: string | null;
  source: string;
  confidence: number;
  verifiedAt: string;
  lockedByHuman: boolean;
  lockedBy?: string;
}

export type EnrichmentAttemptOutcome =
  | "found"
  | "not_found"
  | "error"
  | "skipped_cached";

export interface EnrichmentAttempt {
  id: string;
  leadId: string;
  provider: string;
  fieldTarget: string;
  outcome: EnrichmentAttemptOutcome;
  creditsCost: number;
  note: string;
  attemptedAt: string;
}

export interface GateCheckResult {
  ruleKey: string;
  label: string;
  passed: boolean;
  severity: "blocker" | "warning";
  reason: string;
}

export interface StagedLead {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string | null;
  emailStatus: EmailStatus;
  phone: string | null;
  /** Dial confidence score from 0 to 100 */
  phoneScore: number;
  jobTitle: string;
  normalizedTitle: string | null;
  seniority: SeniorityLevel;
  department: DepartmentFunction;
  companyName: string;
  companyDomain: string | null;
  linkedinUrl: string | null;
  /** Composite lead confidence score from 0 to 100 */
  confidenceScore: number;
  status: LeadStatus;
  freshnessState: FreshnessState;
  lastVerifiedAt: string;
  fieldProvenance: Record<string, FieldProvenance>;
  attempts: EnrichmentAttempt[];
  gateResults: GateCheckResult[];
  signalReason?: string;
  sourcePlatform?: string | null;
  aiContext?: AiProspectingContext;
  crmMappedFields?: Record<string, unknown>;
  crmTarget?: CrmTarget | null;
  promotedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GovernanceRuleConfig {
  requireVerifiedEmail: boolean;
  blockCatchAllEmails: boolean;
  minPhoneScore: number;
  minConfidenceScore: number;
  maxFreshnessDays: number;
  agingThresholdDays: number;
  blockSuppressedDomains: boolean;
  requireNormalizedTitle: boolean;
  targetCrm: CrmTarget;
  fieldPolicies: Record<string, OverwritePolicy>;
  crmSchemaContract?: CrmSchemaContract;
}

export type SuppressionMatchType = "domain" | "email";

export type SuppressionReason =
  | "existing_customer"
  | "opt_out"
  | "competitor"
  | "hard_bounce";

export interface SuppressionEntry {
  id: string;
  matchType: SuppressionMatchType;
  matchValue: string;
  reason: SuppressionReason;
  source: string;
  createdAt: string;
}

export type AuditLogAction =
  | "ingested"
  | "field_updated"
  | "overwrite_blocked"
  | "field_locked"
  | "gate_evaluated"
  | "promoted_crm"
  | "quarantined"
  | "suppressed"
  | "sdr_flagged"
  | "rule_updated";

export interface AuditLogEntry {
  id: string;
  leadId?: string | null;
  leadEmail?: string | null;
  action: AuditLogAction;
  actor: string;
  summary: string;
  diff?: Record<string, { before: unknown; after: unknown }>;
  createdAt: string;
}

export type SdrFlagType =
  | "left_company"
  | "dead_number"
  | "wrong_icp"
  | "existing_customer"
  | "verified_direct_dial";

export interface SdrFeedback {
  id: string;
  leadId: string;
  flagType: SdrFlagType;
  note: string;
  reportedBy: string;
  resolved: boolean;
  createdAt: string;
}

export interface IngestLeadInput {
  firstName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
  email?: string | null;
  emailStatus?: EmailStatus;
  phone?: string | null;
  phoneScore?: number;
  jobTitle?: string | null;
  normalizedTitle?: string | null;
  seniority?: SeniorityLevel;
  department?: DepartmentFunction;
  companyName?: string | null;
  companyDomain?: string | null;
  linkedinUrl?: string | null;
  confidenceScore?: number;
  source: string;
  platform?: string;
  verifiedAt?: string;
  signalReason?: string;
  aiContext?: AiProspectingContext;
  rawPayload?: Record<string, unknown>;
  fieldConfidences?: Record<string, number>;
  attempts?: Array<Omit<EnrichmentAttempt, "id" | "leadId">>;
}

export interface IngestPayload {
  source?: string;
  leads: IngestLeadInput[];
}

export interface OverwriteBlockedRecord {
  field: string;
  incomingSource: string;
  reason: string;
}

export interface IngestResult {
  action: "created" | "updated" | "deduped_noop" | "suppressed";
  fieldsUpdated: string[];
  overwritesBlocked: OverwriteBlockedRecord[];
  lead: StagedLead;
  auditEntries: AuditLogEntry[];
}
