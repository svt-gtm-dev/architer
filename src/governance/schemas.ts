import { z } from "zod";
import type { IngestLeadInput, IngestPayload } from "../types/architer.js";
import { adaptVendorPayload } from "./source-adapters.js";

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
export const crmTargetEnum = z.enum([
  "hubspot",
  "salesforce",
  "pipedrive",
  "attio",
  "zoho",
]);
const overwritePolicyEnum = z.enum([
  "never_overwrite_blank",
  "protect_human_verified",
  "highest_confidence",
  "source_priority",
]);

export const aiProspectingContextSchema = z
  .object({
    sourcePlatform: z.string().optional(),
    aiResearchSummary: z.string().optional(),
    aiIcebreaker: z.string().optional(),
    buyingSignals: z.array(z.string()).optional(),
    painPoints: z.array(z.string()).optional(),
    techStack: z.array(z.string()).optional(),
    intentScore: z.number().min(0).max(100).optional(),
    recommendedAngle: z.string().optional(),
    enigmaSignals: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
    rawExtraFields: z.record(z.string(), z.unknown()).optional(),
  })
  .optional();

export const crmFieldMappingSchema = z.object({
  architerField: z.string().min(1),
  crmProperty: z.string().min(1),
  required: z.boolean(),
  defaultValue: z.string().optional(),
  allowedValues: z.array(z.string()).optional(),
});

export const crmNoteConfigSchema = z.object({
  enabled: z.boolean(),
  titleTemplate: z.string().min(1),
  includeAiSummary: z.boolean(),
  includeIcebreaker: z.boolean(),
  includeSignals: z.boolean(),
  includeTechStack: z.boolean(),
  includeProvenance: z.boolean(),
  includeRawExtraFields: z.boolean(),
});

export const crmSchemaContractSchema = z.object({
  crm: crmTargetEnum,
  objectType: z.string().min(1),
  fieldMappings: z.array(crmFieldMappingSchema),
  noteConfig: crmNoteConfigSchema,
});

export const crmSchemaPatchSchema = z
  .object({
    presetCrm: crmTargetEnum.optional(),
    contract: crmSchemaContractSchema.optional(),
  })
  .refine((v) => Boolean(v.presetCrm || v.contract), {
    message: "Provide presetCrm or contract",
  });

function coerceLeadInput(raw: unknown, platformHint?: string): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const obj = raw as Record<string, unknown>;
  const adapted = adaptVendorPayload(obj, platformHint);
  return {
    ...adapted,
    ...(obj.rawPayload && typeof obj.rawPayload === "object"
      ? { rawPayload: obj.rawPayload }
      : {}),
  };
}

export const ingestLeadInputSchema = z.preprocess(
  (raw) => coerceLeadInput(raw),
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
    platform: z.string().optional(),
    verifiedAt: z.string().optional(),
    signalReason: z.string().optional(),
    aiContext: aiProspectingContextSchema,
    rawPayload: z.record(z.string(), z.unknown()).optional(),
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
    platform: z.string().min(1).optional(),
    dryRun: z.boolean().optional(),
    leads: z.array(ingestLeadInputSchema).min(1),
  }),
  ingestLeadInputSchema,
]);

export function parseIngestBody(
  body: unknown,
  platformHint?: string
):
  | { success: true; data: IngestLeadInput | IngestPayload; dryRun?: boolean }
  | { success: false; error: string } {
  let normalizedBody = body;
  let dryRunFlag: boolean | undefined;

  if (body && typeof body === "object" && !Array.isArray(body)) {
    const obj = body as Record<string, unknown>;
    if (typeof obj.dryRun === "boolean") {
      dryRunFlag = obj.dryRun;
    }
    const hint =
      platformHint ??
      (typeof obj.platform === "string" ? obj.platform : undefined) ??
      (typeof obj.source === "string" ? obj.source : undefined);

    if (Array.isArray(obj.leads)) {
      normalizedBody = {
        ...obj,
        leads: obj.leads.map((item) =>
          item && typeof item === "object" && !Array.isArray(item)
            ? coerceLeadInput(
                {
                  ...(obj.source && !(item as Record<string, unknown>).source
                    ? { source: obj.source }
                    : {}),
                  ...(hint && !(item as Record<string, unknown>).platform
                    ? { platform: hint }
                    : {}),
                  ...(item as Record<string, unknown>),
                },
                hint
              )
            : item
        ),
      };
    } else if (hint) {
      normalizedBody = coerceLeadInput(obj, hint);
    }
  }

  const parsed = ingestPayloadSchema.safeParse(normalizedBody);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; "),
    };
  }
  return {
    success: true,
    data: parsed.data as IngestLeadInput | IngestPayload,
    dryRun: dryRunFlag,
  };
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
  crmSchemaContract: crmSchemaContractSchema.optional(),
});

export const suppressionCreateSchema = z.object({
  matchType: z.enum(["domain", "email"]),
  matchValue: z.string().min(1),
  reason: z.enum(["existing_customer", "opt_out", "competitor", "hard_bounce"]),
  source: z.string().optional(),
});
