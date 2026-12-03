import { z } from "zod";
import type { IngestLeadInput, IngestPayload } from "@/types/architer";

const emailStatusEnum = z.enum(["verified", "catch_all", "invalid", "unverified"]);
const seniorityEnum = z.enum(["c_level", "vp", "director", "manager", "ic", "unknown"]);
const departmentEnum = z.enum([
  "revenue_gtm",
  "engineering",
  "product",
  "marketing",
  "operations",
  "finance",
  "executive",
  "other",
]);
const crmTargetEnum = z.enum(["hubspot", "salesforce", "attio"]);
const overwritePolicyEnum = z.enum([
  "never_overwrite_blank",
  "protect_human_verified",
  "highest_confidence",
  "source_priority",
]);

function coerceLeadInput(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const obj = raw as Record<string, unknown>;
  return {
    firstName: obj.firstName ?? obj.first_name ?? null,
    lastName: obj.lastName ?? obj.last_name ?? null,
    fullName: obj.fullName ?? obj.full_name ?? null,
    email: obj.email ?? null,
    emailStatus: obj.emailStatus ?? obj.email_status,
    phone: obj.phone ?? null,
    phoneScore:
      obj.phoneScore !== undefined
        ? Number(obj.phoneScore)
        : obj.phone_score !== undefined
        ? Number(obj.phone_score)
        : undefined,
    jobTitle: obj.jobTitle ?? obj.job_title ?? null,
    normalizedTitle: obj.normalizedTitle ?? obj.normalized_title ?? undefined,
    seniority: obj.seniority,
    department: obj.department,
    companyName: obj.companyName ?? obj.company_name ?? null,
    companyDomain: obj.companyDomain ?? obj.company_domain ?? null,
    linkedinUrl: obj.linkedinUrl ?? obj.linkedin_url ?? null,
    confidenceScore:
      obj.confidenceScore !== undefined
        ? Number(obj.confidenceScore)
        : obj.confidence_score !== undefined
        ? Number(obj.confidence_score)
        : undefined,
    source: obj.source,
    verifiedAt: obj.verifiedAt ?? obj.verified_at,
    signalReason: obj.signalReason ?? obj.signal_reason,
    fieldConfidences: obj.fieldConfidences ?? obj.field_confidences,
    attempts: obj.attempts,
  };
}

export const ingestLeadInputSchema = z.preprocess(
  coerceLeadInput,
  z.object({
    firstName: z.string().nullable().optional(),
    lastName: z.string().nullable().optional(),
    fullName: z.string().nullable().optional(),
    email: z.string().nullable().optional(),
    emailStatus: emailStatusEnum.optional(),
    phone: z.string().nullable().optional(),
    phoneScore: z.number().min(0).max(100).optional(),
    jobTitle: z.string().nullable().optional(),
    normalizedTitle: z.string().nullable().optional(),
    seniority: seniorityEnum.optional(),
    department: departmentEnum.optional(),
    companyName: z.string().nullable().optional(),
    companyDomain: z.string().nullable().optional(),
    linkedinUrl: z.string().nullable().optional(),
    confidenceScore: z.number().min(0).max(100).optional(),
    source: z.string().min(1).default("webhook"),
    verifiedAt: z.string().optional(),
    signalReason: z.string().optional(),
    fieldConfidences: z.record(z.string(), z.number().min(0).max(100)).optional(),
    attempts: z
      .array(
        z.object({
          provider: z.string().min(1),
          fieldTarget: z.string().min(1),
          outcome: z.enum(["found", "not_found", "error", "skipped_cached"]),
          creditsCost: z.number().min(0),
          note: z.string(),
          attemptedAt: z.string(),
        })
      )
      .optional(),
  })
);

export const ingestPayloadSchema = z.union([
  z.object({
    source: z.string().min(1).optional(),
    leads: z.array(ingestLeadInputSchema).min(1),
  }),
  ingestLeadInputSchema,
]);

export function parseIngestBody(
  body: unknown
): { success: true; data: IngestLeadInput | IngestPayload } | { success: false; error: string } {
  const parsed = ingestPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
    };
  }
  return { success: true, data: parsed.data as IngestLeadInput | IngestPayload };
}

export const promoteBodySchema = z.object({
  targetCrm: crmTargetEnum.optional(),
  actor: z.string().min(1).optional(),
});

export const lockFieldBodySchema = z.object({
  field: z.string().min(1),
  locked: z.boolean(),
  value: z.string().nullable().optional(),
  lockedBy: z.string().optional(),
});

export const feedbackBodySchema = z.object({
  flagType: z.enum([
    "left_company",
    "dead_number",
    "wrong_icp",
    "existing_customer",
    "verified_direct_dial",
  ]),
  note: z.string().default(""),
  reportedBy: z.string().optional(),
  newPhone: z.string().optional(),
});

export const rulesPatchSchema = z.object({
  requireVerifiedEmail: z.boolean().optional(),
  blockCatchAllEmails: z.boolean().optional(),
  minPhoneScore: z.number().min(0).max(100).optional(),
  minConfidenceScore: z.number().min(0).max(100).optional(),
  maxFreshnessDays: z.number().int().min(1).max(3650).optional(),
  agingThresholdDays: z.number().int().min(1).max(3650).optional(),
  blockSuppressedDomains: z.boolean().optional(),
  requireNormalizedTitle: z.boolean().optional(),
  targetCrm: crmTargetEnum.optional(),
  fieldPolicies: z.record(z.string(), overwritePolicyEnum).optional(),
});

export const suppressionCreateSchema = z.object({
  matchType: z.enum(["domain", "email"]),
  matchValue: z.string().min(1),
  reason: z.enum(["existing_customer", "opt_out", "competitor", "hard_bounce"]),
  source: z.string().optional(),
});
