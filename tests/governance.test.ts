import { beforeEach, describe, expect, it } from "vitest";
import { ArchiterEngine } from "../src/engine/architer-engine.js";
import { applyFieldUpdates } from "../src/governance/diff-engine.js";
import {
  buildCrmPayload,
  computeFreshness,
  evaluatePromotionGates,
} from "../src/governance/gate-engine.js";
import {
  normalizeDomain,
  normalizeEmail,
  normalizeName,
  normalizeTitle,
} from "../src/governance/normalize.js";
import { MemoryStore } from "../src/store/file-store.js";
import { DEFAULT_GOVERNANCE_RULES } from "../src/store/seed-data.js";
import type {
  GovernanceRuleConfig,
  StagedLead,
  SuppressionEntry,
} from "../src/types/architer.js";

function makeLead(overrides: Partial<StagedLead> = {}): StagedLead {
  const now = new Date().toISOString();
  return {
    id: "lead-test-1",
    firstName: "Elena",
    lastName: "Rostova",
    fullName: "Elena Rostova",
    email: "elena@lattice.com",
    emailStatus: "verified",
    phone: "+1-415-890-4412",
    phoneScore: 92,
    jobTitle: "VP of Revenue Operations",
    normalizedTitle: "VP of Revenue Operations",
    seniority: "vp",
    department: "revenue_gtm",
    companyName: "Lattice",
    companyDomain: "lattice.com",
    linkedinUrl: "https://linkedin.com/in/elena",
    confidenceScore: 93,
    status: "crm_ready",
    freshnessState: "fresh",
    lastVerifiedAt: now,
    fieldProvenance: {
      phone: {
        field: "phone",
        value: "+1-415-890-4412",
        source: "sdr_verified_call",
        confidence: 98,
        verifiedAt: now,
        lockedByHuman: true,
        lockedBy: "Devon Brooks",
      },
      email: {
        field: "email",
        value: "elena@lattice.com",
        source: "clay_leadmagic",
        confidence: 92,
        verifiedAt: now,
        lockedByHuman: false,
      },
      companyDomain: {
        field: "companyDomain",
        value: "lattice.com",
        source: "clay_waterfall",
        confidence: 88,
        verifiedAt: now,
        lockedByHuman: false,
      },
    },
    attempts: [],
    gateResults: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("Normalization Engine", () => {
  it("normalizes domains by stripping protocol, www, paths, query, hash, and trailing slashes", () => {
    expect(normalizeDomain("https://www.Lattice.com/pricing?utm=clay#hero/")).toBe(
      "lattice.com"
    );
    expect(normalizeDomain("http://WWW.sub.Vanta.IO/security/")).toBe(
      "sub.vanta.io"
    );
    expect(normalizeDomain("  ramp.com/  ")).toBe("ramp.com");
    expect(normalizeDomain("not a domain")).toBeNull();
    expect(normalizeDomain("")).toBeNull();
  });

  it("normalizes and validates email addresses", () => {
    expect(normalizeEmail("  ELENA.ROSTOVA@Lattice.COM ")).toBe(
      "elena.rostova@lattice.com"
    );
    expect(normalizeEmail("bad-email")).toBeNull();
    expect(normalizeEmail("user@domain")).toBeNull();
    expect(normalizeEmail("user..name@domain.com")).toBeNull();
    expect(normalizeEmail(null)).toBeNull();
  });

  it("title-cases scraped ALL CAPS and lowercase names", () => {
    expect(normalizeName("ELENA ROSTOVA")).toBe("Elena Rostova");
    expect(normalizeName("  jordan   vance ")).toBe("Jordan Vance");
    expect(normalizeName("JEAN-LUC O'CONNOR")).toBe("Jean-Luc O'Connor");
    expect(normalizeName("mcdonald")).toBe("McDonald");
    expect(normalizeName("")).toBe("");
  });

  it("normalizes job titles and classifies seniority and department", () => {
    expect(normalizeTitle("VP OF REVENUE OPERATIONS")).toEqual({
      normalizedTitle: "VP of Revenue Operations",
      seniority: "vp",
      department: "revenue_gtm",
    });

    expect(normalizeTitle("Chief Revenue Officer")).toEqual({
      normalizedTitle: "Chief Revenue Officer",
      seniority: "c_level",
      department: "revenue_gtm",
    });

    expect(normalizeTitle("Head of Growth Engineering")).toEqual({
      normalizedTitle: "Head of Growth Engineering",
      seniority: "director",
      department: "engineering",
    });

    expect(normalizeTitle("demand generation manager")).toEqual({
      normalizedTitle: "Demand Generation Manager",
      seniority: "manager",
      department: "marketing",
    });

    expect(normalizeTitle("Senior Financial Analyst")).toEqual({
      normalizedTitle: "Senior Financial Analyst",
      seniority: "ic",
      department: "finance",
    });

    expect(normalizeTitle("Builder of Pipelines @ FreightLoom")).toEqual({
      normalizedTitle: null,
      seniority: "unknown",
      department: "other",
    });
  });
});

describe("Diff & Overwrite Protection Engine", () => {
  it("prevents blank overwrites on non-empty fields", () => {
    const lead = makeLead();
    const res = applyFieldUpdates(
      lead,
      {
        email: "",
        phone: null,
        linkedinUrl: "   ",
        companyName: "Lattice HQ",
      },
      "apollo",
      80,
      DEFAULT_GOVERNANCE_RULES.fieldPolicies
    );

    expect(res.updatedFields.email).toBeUndefined();
    expect(res.updatedFields.phone).toBeUndefined();
    expect(res.updatedFields.linkedinUrl).toBeUndefined();
    expect(res.updatedFields.companyName).toBe("Lattice HQ");
    expect(Object.keys(res.changedDiff)).toEqual(["companyName"]);
  });

  it("blocks non-sdr_manual overwrites on human-locked fields and allows sdr_manual", () => {
    const lead = makeLead();
    const blocked = applyFieldUpdates(
      lead,
      { phone: "+1-800-555-0000" },
      "apollo",
      99,
      DEFAULT_GOVERNANCE_RULES.fieldPolicies
    );

    expect(blocked.updatedFields.phone).toBeUndefined();
    expect(blocked.blockedOverwrites).toEqual([
      {
        field: "phone",
        incomingSource: "apollo",
        reason: "Protected: human-verified field lock",
      },
    ]);
    expect(blocked.changedDiff).toEqual({});

    const manual = applyFieldUpdates(
      lead,
      { phone: "+1-415-999-1111" },
      "sdr_manual",
      99,
      DEFAULT_GOVERNANCE_RULES.fieldPolicies
    );
    expect(manual.blockedOverwrites).toEqual([]);
    expect(manual.updatedFields.phone).toBe("+1-415-999-1111");
    expect(manual.changedDiff.phone).toEqual({
      before: "+1-415-890-4412",
      after: "+1-415-999-1111",
    });
  });

  it("enforces highest_confidence and source_priority policies and omits unchanged fields", () => {
    const lead = makeLead();
    const res = applyFieldUpdates(
      lead,
      {
        email: "elena@lattice.com", // unchanged -> no-op
        companyDomain: "lattice-old.com", // apollo rank < clay_waterfall rank
      },
      "apollo",
      60,
      DEFAULT_GOVERNANCE_RULES.fieldPolicies
    );

    expect(res.changedDiff).toEqual({});
    expect(res.blockedOverwrites.length).toBe(1);
    expect(res.blockedOverwrites[0].field).toBe("companyDomain");

    const lowerConfEmail = applyFieldUpdates(
      lead,
      { email: "elena.r@lattice.com" },
      "clay_prospeo",
      70, // < existing 92
      DEFAULT_GOVERNANCE_RULES.fieldPolicies
    );
    expect(lowerConfEmail.updatedFields.email).toBeUndefined();
    expect(lowerConfEmail.blockedOverwrites[0].field).toBe("email");

    const higherConfEmail = applyFieldUpdates(
      lead,
      { email: "elena.r@lattice.com" },
      "clay_prospeo",
      97, // > existing 92
      DEFAULT_GOVERNANCE_RULES.fieldPolicies
    );
    expect(higherConfEmail.updatedFields.email).toBe("elena.r@lattice.com");
    expect(higherConfEmail.changedDiff.email).toEqual({
      before: "elena@lattice.com",
      after: "elena.r@lattice.com",
    });
  });
});

describe("Promotion Gate & Freshness Engine", () => {
  const rules: GovernanceRuleConfig = { ...DEFAULT_GOVERNANCE_RULES };
  const suppressions: SuppressionEntry[] = [
    {
      id: "s-1",
      matchType: "domain",
      matchValue: "acme-customer.io",
      reason: "existing_customer",
      source: "hubspot",
      createdAt: new Date().toISOString(),
    },
    {
      id: "s-2",
      matchType: "email",
      matchValue: "optout@vanta.com",
      reason: "opt_out",
      source: "smartlead",
      createdAt: new Date().toISOString(),
    },
  ];

  it("computes fresh, aging, and stale freshness states accurately", () => {
    const now = new Date("2026-06-01T00:00:00Z");
    expect(computeFreshness("2026-05-20T00:00:00Z", rules, now)).toEqual({
      freshnessState: "fresh",
      daysSinceVerified: 12,
    });
    expect(computeFreshness("2026-04-01T00:00:00Z", rules, now)).toEqual({
      freshnessState: "aging",
      daysSinceVerified: 61,
    });
    expect(computeFreshness("2026-01-01T00:00:00Z", rules, now)).toEqual({
      freshnessState: "stale",
      daysSinceVerified: 151,
    });
  });

  it("triggers suppression firewall on domain or email match", () => {
    const lead = makeLead({
      email: "alex@acme-customer.io",
      companyDomain: "acme-customer.io",
    });
    const res = evaluatePromotionGates(lead, rules, suppressions);
    expect(res.status).toBe("suppressed");
    expect(res.gateResults.find((g) => g.ruleKey === "suppression_check")?.passed).toBe(
      false
    );

    const optOutLead = makeLead({
      email: "optout@vanta.com",
      companyDomain: "vanta.com",
    });
    expect(evaluatePromotionGates(optOutLead, rules, suppressions).status).toBe(
      "suppressed"
    );
  });

  it("quarantines catch-all emails, low phone scores, and unnormalized titles", () => {
    const catchAll = makeLead({ emailStatus: "catch_all" });
    expect(evaluatePromotionGates(catchAll, rules, suppressions).status).toBe(
      "quarantined"
    );

    const lowPhone = makeLead({ phoneScore: 40 });
    expect(evaluatePromotionGates(lowPhone, rules, suppressions).status).toBe(
      "quarantined"
    );

    const badTitle = makeLead({ normalizedTitle: null, seniority: "unknown" });
    expect(evaluatePromotionGates(badTitle, rules, suppressions).status).toBe(
      "quarantined"
    );
  });

  it("preserves promoted status when passing and demotes on decay or rule tightening", () => {
    const now = new Date("2026-06-01T00:00:00Z");
    const promoted = makeLead({
      status: "promoted",
      lastVerifiedAt: "2026-05-20T00:00:00Z",
    });
    expect(evaluatePromotionGates(promoted, rules, suppressions, now).status).toBe(
      "promoted"
    );

    const decayedPromoted = makeLead({
      status: "promoted",
      lastVerifiedAt: "2026-01-01T00:00:00Z",
    });
    const decayedRes = evaluatePromotionGates(
      decayedPromoted,
      rules,
      suppressions,
      now
    );
    expect(decayedRes.status).toBe("stale");
    expect(decayedRes.freshnessState).toBe("stale");
  });

  it("builds CRM payloads for HubSpot, Salesforce, Pipedrive, Attio, and Zoho", () => {
    const lead = makeLead();
    const hs = buildCrmPayload(lead, "hubspot");
    const sf = buildCrmPayload(lead, "salesforce");
    const pd = buildCrmPayload(lead, "pipedrive");
    const at = buildCrmPayload(lead, "attio");
    const zh = buildCrmPayload(lead, "zoho");

    expect(hs.objectType).toBe("contacts");
    expect(sf.sobject).toBe("Lead");
    expect(pd.objectType).toBe("persons");
    expect(at.object).toBe("people");
    expect(zh.module).toBe("Leads");
  });
});

describe("ArchiterEngine End-to-End Ingestion, Dedupe, Locks, & SDR Feedback", () => {
  let engine: ArchiterEngine;

  beforeEach(() => {
    engine = new ArchiterEngine({ store: new MemoryStore() });
    engine.init({ seed: true, force: true });
  });

  it("normalizes and promotes a clean incoming webhook lead to crm_ready, then dedupes no-op", () => {
    const first = engine.ingest({
      firstName: "SAMANTHA",
      lastName: "REYES",
      email: "  SAMANTHA.REYES@DatadogHQ.COM ",
      emailStatus: "verified",
      phone: "+1-646-555-0192",
      phoneScore: 89,
      jobTitle: "VP OF PRODUCT MARKETING",
      companyName: "DATADOG",
      companyDomain: "https://www.datadoghq.com/product?ref=clay#top",
      source: "clay_waterfall",
    });

    expect(first.summary.created).toBe(1);
    expect(first.results[0].action).toBe("created");
    expect(first.results[0].lead.companyDomain).toBe("datadoghq.com");
    expect(first.results[0].lead.fullName).toBe("Samantha Reyes");
    expect(first.results[0].lead.seniority).toBe("vp");
    expect(first.results[0].lead.status).toBe("crm_ready");

    const second = engine.ingest({
      email: "samantha.reyes@datadoghq.com",
      companyDomain: "datadoghq.com",
      source: "clay_waterfall",
    });
    expect(second.summary.dedupedNoop).toBe(1);
    expect(second.results[0].action).toBe("deduped_noop");
  });

  it("blocks overwrite attack on seeded human-locked lead phone and logs overwrite_blocked", () => {
    const attack = engine.ingest({
      email: "elena.rostova@lattice.com",
      phone: "+1-800-555-9999",
      phoneScore: 45,
      source: "apollo_sync",
      confidenceScore: 95,
    });

    expect(attack.summary.overwritesBlocked).toBe(1);
    expect(attack.results[0].overwritesBlocked[0].field).toBe("phone");
    expect(attack.results[0].lead.phone).toBe("+1-415-890-4412");
    expect(
      attack.results[0].auditEntries.some((a) => a.action === "overwrite_blocked")
    ).toBe(true);
  });

  it("suppresses incoming leads matching acme-customer.io and rejects promotion with 422", () => {
    const res = engine.ingest({
      firstName: "Taylor",
      lastName: "Swift",
      email: "taylor@acme-customer.io",
      emailStatus: "verified",
      phone: "+1-415-555-0144",
      phoneScore: 90,
      jobTitle: "VP of Sales",
      companyName: "Acme Customer",
      companyDomain: "acme-customer.io",
      source: "clay_webhook",
    });

    expect(res.summary.suppressed).toBe(1);
    expect(res.results[0].action).toBe("suppressed");
    expect(res.results[0].lead.status).toBe("suppressed");

    const promo = engine.promoteLead(res.results[0].lead.id);
    expect(promo.ok).toBe(false);
    if (!promo.ok) {
      expect(promo.status).toBe(422);
    }
  });

  it("handles SDR feedback transitions (dead_number -> quarantine)", () => {
    const fb = engine.submitSdrFeedback(
      "44444444-4444-4444-8444-444444444402",
      {
        flagType: "dead_number",
        note: "Line disconnected",
        reportedBy: "Devon Brooks (SDR)",
      }
    );

    expect(fb).not.toBeNull();
    expect(fb?.lead.phoneScore).toBe(0);
    expect(fb?.lead.status).toBe("quarantined");
  });
});
