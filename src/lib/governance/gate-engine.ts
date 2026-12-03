import type {
  CrmTarget,
  FreshnessState,
  GateCheckResult,
  GovernanceRuleConfig,
  LeadStatus,
  StagedLead,
  SuppressionEntry,
} from "@/types/architer";
import { extractDomainFromEmail, normalizeDomain } from "./normalize";

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Computes freshness state and age in whole days from lastVerifiedAt against GovernanceRuleConfig.
 */
export function computeFreshness(
  lastVerifiedAt: string,
  rules: GovernanceRuleConfig,
  now: Date = new Date()
): { freshnessState: FreshnessState; daysSinceVerified: number } {
  const verifiedMs = Date.parse(lastVerifiedAt);
  if (Number.isNaN(verifiedMs)) {
    return {
      freshnessState: "stale",
      daysSinceVerified: rules.maxFreshnessDays + 1,
    };
  }

  const diffMs = Math.max(0, now.getTime() - verifiedMs);
  const daysSinceVerified = Math.floor(diffMs / MS_PER_DAY);

  if (daysSinceVerified > rules.maxFreshnessDays) {
    return { freshnessState: "stale", daysSinceVerified };
  }
  if (daysSinceVerified > rules.agingThresholdDays) {
    return { freshnessState: "aging", daysSinceVerified };
  }
  return { freshnessState: "fresh", daysSinceVerified };
}

/**
 * Computes a deterministic composite confidence score (0-100) from lead signals when not explicitly set.
 */
export function computeCompositeConfidence(lead: {
  email: string | null;
  emailStatus: StagedLead["emailStatus"];
  phone: string | null;
  phoneScore: number;
  normalizedTitle: string | null;
  seniority: StagedLead["seniority"];
  companyDomain: string | null;
  linkedinUrl: string | null;
}): number {
  let score = 0;
  if (lead.email) {
    if (lead.emailStatus === "verified") score += 35;
    else if (lead.emailStatus === "catch_all") score += 18;
    else if (lead.emailStatus === "unverified") score += 12;
  }

  if (lead.phone && lead.phoneScore > 0) {
    score += Math.round((Math.min(100, Math.max(0, lead.phoneScore)) / 100) * 35);
  }

  if (lead.normalizedTitle && lead.seniority !== "unknown") {
    score += 15;
  }

  if (lead.companyDomain) {
    score += 10;
  }

  if (lead.linkedinUrl) {
    score += 5;
  }

  return Math.min(100, Math.max(0, score));
}

export interface GateEvaluationOutput {
  status: LeadStatus;
  confidenceScore: number;
  freshnessState: FreshnessState;
  gateResults: GateCheckResult[];
}

function findSuppressionMatch(
  lead: Pick<StagedLead, "email" | "companyDomain">,
  suppressionEntries: SuppressionEntry[],
  blockSuppressedDomains: boolean
): SuppressionEntry | null {
  const emailLower = lead.email?.trim().toLowerCase() ?? null;
  const domainLower =
    normalizeDomain(lead.companyDomain) ?? extractDomainFromEmail(lead.email);

  for (const entry of suppressionEntries) {
    const val = entry.matchValue.trim().toLowerCase();
    if (entry.matchType === "email" && emailLower && val === emailLower) {
      return entry;
    }
    if (
      blockSuppressedDomains &&
      entry.matchType === "domain" &&
      domainLower &&
      val === domainLower
    ) {
      return entry;
    }
  }
  return null;
}

/**
 * Evaluates all promotion & governance gates against a staged lead.
 * Preserves 'promoted' if already promoted and still passing all gates, or transitions to
 * 'suppressed' / 'stale' / 'quarantined' / 'crm_ready'.
 */
export function evaluatePromotionGates(
  lead: Pick<
    StagedLead,
    | "email"
    | "emailStatus"
    | "phone"
    | "phoneScore"
    | "normalizedTitle"
    | "seniority"
    | "companyDomain"
    | "linkedinUrl"
    | "confidenceScore"
    | "status"
    | "lastVerifiedAt"
  >,
  rules: GovernanceRuleConfig,
  suppressionEntries: SuppressionEntry[],
  now: Date = new Date()
): GateEvaluationOutput {
  const { freshnessState, daysSinceVerified } = computeFreshness(
    lead.lastVerifiedAt,
    rules,
    now
  );

  const confidenceScore =
    typeof lead.confidenceScore === "number" && lead.confidenceScore > 0
      ? Math.min(100, Math.max(0, Math.round(lead.confidenceScore)))
      : computeCompositeConfidence(lead);

  const gateResults: GateCheckResult[] = [];

  // 1. Suppression Firewall
  const suppressionMatch = findSuppressionMatch(
    lead,
    suppressionEntries,
    rules.blockSuppressedDomains
  );
  gateResults.push({
    ruleKey: "suppression_check",
    label: "Suppression Firewall",
    passed: !suppressionMatch,
    severity: "blocker",
    reason: suppressionMatch
      ? `Blocked: ${suppressionMatch.matchType} "${suppressionMatch.matchValue}" matched ${suppressionMatch.reason} (${suppressionMatch.source})`
      : "No customer, opt-out, competitor, or bounce match",
  });

  // 2. Email Deliverability
  let emailPassed = true;
  let emailReason = "Deliverable verified email";
  if (!lead.email || lead.emailStatus === "invalid") {
    emailPassed = false;
    emailReason = !lead.email
      ? "Missing email address"
      : "Email marked invalid / hard bounce";
  } else if (rules.blockCatchAllEmails && lead.emailStatus === "catch_all") {
    emailPassed = false;
    emailReason = "Email is catch_all (blocked by Catch-All Guard)";
  } else if (rules.requireVerifiedEmail && lead.emailStatus !== "verified") {
    emailPassed = false;
    emailReason = `Email status is "${lead.emailStatus}" (requires verified)`;
  } else if (lead.emailStatus === "catch_all") {
    emailReason = "Catch-all email permitted by current workspace rules";
  }

  gateResults.push({
    ruleKey: "verified_email",
    label: "Email Deliverability",
    passed: emailPassed,
    severity: "blocker",
    reason: emailReason,
  });

  // 3. Phone Confidence Score
  const hasDial = Boolean(lead.phone && lead.phone.trim());
  const phonePassed =
    rules.minPhoneScore <= 0
      ? true
      : hasDial && lead.phoneScore >= rules.minPhoneScore;
  gateResults.push({
    ruleKey: "min_phone_score",
    label: `Phone Score >= ${rules.minPhoneScore}`,
    passed: phonePassed,
    severity: "blocker",
    reason: !hasDial && rules.minPhoneScore > 0
      ? "Missing direct dial / phone number"
      : phonePassed
      ? `Phone confidence score ${lead.phoneScore}/100 meets threshold`
      : `Phone score ${lead.phoneScore}/100 is below ${rules.minPhoneScore} minimum`,
  });

  // 4. Data Freshness / Time Decay
  const isStale = freshnessState === "stale";
  const isAging = freshnessState === "aging";
  gateResults.push({
    ruleKey: "freshness_ttl",
    label: `Freshness <= ${rules.maxFreshnessDays}d`,
    passed: !isStale,
    severity: isStale ? "blocker" : isAging ? "warning" : "blocker",
    reason: isStale
      ? `Last verified ${daysSinceVerified} days ago (exceeds ${rules.maxFreshnessDays}d TTL)`
      : isAging
      ? `Aging: verified ${daysSinceVerified} days ago (threshold ${rules.agingThresholdDays}d)`
      : `Verified ${daysSinceVerified} days ago (fresh)`,
  });

  // 5. Normalized Company Domain & Title/Seniority
  const hasDomain = Boolean(normalizeDomain(lead.companyDomain));
  const hasTitle = Boolean(lead.normalizedTitle) && lead.seniority !== "unknown";
  const identityPassed =
    hasDomain && (!rules.requireNormalizedTitle || hasTitle);
  let identityReason = "Normalized domain, title, and seniority verified";
  if (!hasDomain) {
    identityReason = "Missing or invalid normalized company domain";
  } else if (rules.requireNormalizedTitle && !hasTitle) {
    identityReason = "Missing normalized job title or seniority classification";
  }
  gateResults.push({
    ruleKey: "normalized_identity",
    label: "Normalized Domain & Title",
    passed: identityPassed,
    severity: "blocker",
    reason: identityReason,
  });

  // 6. Overall Confidence Score
  const confidencePassed = confidenceScore >= rules.minConfidenceScore;
  gateResults.push({
    ruleKey: "min_confidence",
    label: `Confidence >= ${rules.minConfidenceScore}`,
    passed: confidencePassed,
    severity: "blocker",
    reason: confidencePassed
      ? `Composite lead confidence ${confidenceScore}/100 meets threshold`
      : `Composite confidence ${confidenceScore}/100 is below ${rules.minConfidenceScore} minimum`,
  });

  // Determine resulting LeadStatus
  let status: LeadStatus;
  if (suppressionMatch) {
    status = "suppressed";
  } else if (isStale) {
    status = "stale";
  } else if (gateResults.some((g) => g.severity === "blocker" && !g.passed)) {
    status = "quarantined";
  } else if (lead.status === "promoted") {
    status = "promoted";
  } else {
    status = "crm_ready";
  }

  return {
    status,
    confidenceScore,
    freshnessState,
    gateResults,
  };
}

/**
 * Builds a CRM-ready promotion payload mapped for HubSpot, Salesforce, or Attio.
 */
export function buildCrmPayload(
  lead: StagedLead,
  targetCrm: CrmTarget
): Record<string, unknown> {
  if (targetCrm === "salesforce") {
    return {
      sobject: "Lead",
      fields: {
        Email: lead.email,
        FirstName: lead.firstName,
        LastName: lead.lastName,
        Phone: lead.phone,
        Title: lead.normalizedTitle ?? lead.jobTitle,
        Company: lead.companyName,
        Website: lead.companyDomain ? `https://${lead.companyDomain}` : null,
        LeadSource: "Architer Staging DB",
        Architer_Confidence__c: lead.confidenceScore,
        Architer_Phone_Score__c: lead.phoneScore,
        Architer_Seniority__c: lead.seniority,
        Architer_Department__c: lead.department,
        Architer_Freshness__c: lead.freshnessState,
        Architer_Last_Verified__c: lead.lastVerifiedAt,
        Description: lead.signalReason ?? null,
      },
    };
  }

  if (targetCrm === "attio") {
    return {
      object: "people",
      matching_attribute: "email_addresses",
      data: {
        values: {
          email_addresses: lead.email ? [{ email_address: lead.email }] : [],
          name: [
            {
              first_name: lead.firstName,
              last_name: lead.lastName,
              full_name: lead.fullName,
            },
          ],
          job_title: [{ value: lead.normalizedTitle ?? lead.jobTitle }],
          phone_numbers: lead.phone ? [{ original_phone_number: lead.phone }] : [],
          linkedin: lead.linkedinUrl ? [{ value: lead.linkedinUrl }] : [],
          company_domain: lead.companyDomain ? [{ domain: lead.companyDomain }] : [],
          architer_confidence_score: [{ value: lead.confidenceScore }],
          architer_phone_score: [{ value: lead.phoneScore }],
          architer_seniority: [{ option: lead.seniority }],
          architer_signal: lead.signalReason ? [{ value: lead.signalReason }] : [],
        },
      },
    };
  }

  // Default: hubspot
  return {
    objectType: "contacts",
    properties: {
      email: lead.email,
      firstname: lead.firstName,
      lastname: lead.lastName,
      phone: lead.phone,
      jobtitle: lead.normalizedTitle ?? lead.jobTitle,
      company: lead.companyName,
      website: lead.companyDomain ? `https://${lead.companyDomain}` : null,
      hs_linkedin_url: lead.linkedinUrl,
      hs_lead_status: "OPEN",
      architer_confidence_score: lead.confidenceScore,
      architer_phone_score: lead.phoneScore,
      architer_seniority: lead.seniority,
      architer_department: lead.department,
      architer_freshness_state: lead.freshnessState,
      architer_last_verified_at: lead.lastVerifiedAt,
      architer_signal_reason: lead.signalReason ?? null,
    },
  };
}
