import type {
  FieldProvenance,
  OverwriteBlockedRecord,
  OverwritePolicy,
  StagedLead,
} from "../types/architer.js";

const SOURCE_PRIORITY_RANK: Record<string, number> = {
  sdr_manual: 100,
  sdr_verified_call: 98,
  hubspot_crm: 90,
  salesforce_crm: 90,
  attio_crm: 90,
  clay_leadmagic: 82,
  clay_prospeo: 82,
  clay_waterfall: 80,
  clay_webhook: 78,
  clay: 78,
  fullenrich_waterfall: 76,
  fullenrich: 76,
  leadmagic: 75,
  prospeo: 75,
  findymail: 74,
  linkedin_sales_nav: 72,
  clearbit: 70,
  cognism: 70,
  zoominfo: 68,
  lusha: 62,
  apollo: 58,
  apollo_sync: 58,
  csv_import: 50,
  webhook: 48,
};

function getSourceRank(source: string): number {
  const key = source.trim().toLowerCase();
  if (SOURCE_PRIORITY_RANK[key] !== undefined) {
    return SOURCE_PRIORITY_RANK[key];
  }
  if (key.startsWith("sdr_")) return 95;
  if (key.includes("clay")) return 78;
  if (key.includes("apollo")) return 58;
  return 45;
}

const SNAKE_CASE_MAP: Record<string, string> = {
  firstName: "first_name",
  lastName: "last_name",
  fullName: "full_name",
  email: "email",
  emailStatus: "email_status",
  phone: "phone",
  phoneScore: "phone_score",
  jobTitle: "job_title",
  normalizedTitle: "normalized_title",
  companyName: "company_name",
  companyDomain: "company_domain",
  linkedinUrl: "linkedin_url",
  signalReason: "signal_reason",
};

function resolvePolicy(
  field: string,
  policies: Record<string, OverwritePolicy>
): OverwritePolicy {
  if (policies[field]) return policies[field];
  const snake = SNAKE_CASE_MAP[field];
  if (snake && policies[snake]) return policies[snake];
  return "protect_human_verified";
}

function isBlank(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string" && value.trim() === "") return true;
  return false;
}

export interface DiffEngineResult {
  updatedFields: Partial<StagedLead>;
  fieldProvenance: Record<string, FieldProvenance>;
  changedDiff: Record<string, { before: unknown; after: unknown }>;
  blockedOverwrites: OverwriteBlockedRecord[];
}

const TRACKED_PROVENANCE_FIELDS = new Set([
  "firstName",
  "lastName",
  "fullName",
  "email",
  "emailStatus",
  "phone",
  "jobTitle",
  "normalizedTitle",
  "companyName",
  "companyDomain",
  "linkedinUrl",
]);

/**
 * Applies incoming field updates onto an existing staged lead while enforcing:
 * 1. Blank overwrite protection (never overwrites non-empty fields with null/"")
 * 2. Human-verified field lock protection (blocks non-sdr_manual overwrites)
 * 3. Per-field overwrite policies (protect_human_verified, highest_confidence, source_priority, never_overwrite_blank)
 * 4. Exact before/after diff tracking for changed fields only
 */
export function applyFieldUpdates(
  existingLead: StagedLead,
  incomingFields: Partial<StagedLead>,
  source: string,
  incomingConfidence: number,
  policies: Record<string, OverwritePolicy>,
  fieldConfidences?: Record<string, number>,
  nowIso: string = new Date().toISOString()
): DiffEngineResult {
  const updatedFields: Partial<StagedLead> = {};
  const fieldProvenance: Record<string, FieldProvenance> = {
    ...existingLead.fieldProvenance,
  };
  const changedDiff: Record<string, { before: unknown; after: unknown }> = {};
  const blockedOverwrites: OverwriteBlockedRecord[] = [];

  const entries = Object.entries(incomingFields) as Array<[keyof StagedLead, unknown]>;

  for (const [fieldKey, rawIncoming] of entries) {
    const field = String(fieldKey);
    if (rawIncoming === undefined) continue;

    const existingValue = existingLead[fieldKey];

    // 1. Blank overwrite protection: never overwrite a non-empty existing field with null/""
    if (isBlank(rawIncoming)) {
      continue;
    }

    // No-op if value is identical
    if (existingValue === rawIncoming) {
      continue;
    }

    const existingProv = fieldProvenance[field];
    const effectiveConfidence = fieldConfidences?.[field] ?? incomingConfidence;

    // 2. Human-verified lock protection (always enforced except sdr_manual)
    if (existingProv?.lockedByHuman && source !== "sdr_manual" && !isBlank(existingValue)) {
      blockedOverwrites.push({
        field,
        incomingSource: source,
        reason: "Protected: human-verified field lock",
      });
      continue;
    }

    // 3. Policy enforcement when overwriting an existing non-empty value
    if (!isBlank(existingValue) && source !== "sdr_manual") {
      const policy = resolvePolicy(field, policies);

      if (policy === "highest_confidence") {
        const existingConf = existingProv?.confidence ?? 0;
        if (effectiveConfidence < existingConf) {
          blockedOverwrites.push({
            field,
            incomingSource: source,
            reason: `Blocked by highest_confidence policy (incoming ${effectiveConfidence} < existing ${existingConf})`,
          });
          continue;
        }
      } else if (policy === "source_priority") {
        const existingRank = existingProv ? getSourceRank(existingProv.source) : 0;
        const incomingRank = getSourceRank(source);
        if (incomingRank < existingRank) {
          blockedOverwrites.push({
            field,
            incomingSource: source,
            reason: `Blocked by source_priority policy (${source} rank ${incomingRank} < ${existingProv?.source} rank ${existingRank})`,
          });
          continue;
        }
      }
      // For `never_overwrite_blank` and `protect_human_verified`:
      // blank overwrites and human locks were already enforced above, so valid non-blank updates proceed.
    }

    // Apply update
    (updatedFields as Record<string, unknown>)[field] = rawIncoming;
    changedDiff[field] = {
      before: existingValue ?? null,
      after: rawIncoming,
    };

    if (TRACKED_PROVENANCE_FIELDS.has(field)) {
      fieldProvenance[field] = {
        field,
        value: typeof rawIncoming === "string" ? rawIncoming : String(rawIncoming),
        source,
        confidence: effectiveConfidence,
        verifiedAt: nowIso,
        lockedByHuman:
          source === "sdr_manual"
            ? (existingProv?.lockedByHuman ?? false)
            : false,
        ...(existingProv?.lockedBy ? { lockedBy: existingProv.lockedBy } : {}),
      };
    }
  }

  return {
    updatedFields,
    fieldProvenance,
    changedDiff,
    blockedOverwrites,
  };
}
