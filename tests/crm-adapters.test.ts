import { execFileSync } from "node:child_process";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { ArchiterEngine } from "../src/engine/architer-engine.js";
import {
  buildCrmSyncBundle,
  compileCrmNoteBody,
  DEFAULT_CRM_CONTRACTS,
  parameterizeLeadForCrm,
} from "../src/governance/crm-builders.js";
import { evaluatePromotionGates } from "../src/governance/gate-engine.js";
import { parseIngestBody } from "../src/governance/schemas.js";
import {
  adaptVendorPayload,
  PROSPECTING_PLATFORMS,
} from "../src/governance/source-adapters.js";
import { MemoryStore } from "../src/store/file-store.js";
import { DEFAULT_GOVERNANCE_RULES } from "../src/store/seed-data.js";
import type { CrmSchemaContract, StagedLead } from "../src/types/architer.js";

function makeRichLead(overrides: Partial<StagedLead> = {}): StagedLead {
  const now = new Date().toISOString();
  return {
    id: "lead-crm-test-1",
    firstName: "Elena",
    lastName: "Rostova",
    fullName: "Elena Rostova",
    email: "elena.rostova@lattice.com",
    emailStatus: "verified",
    phone: "+1-415-890-4412",
    phoneScore: 96,
    jobTitle: "VP of Revenue Operations",
    normalizedTitle: "VP of Revenue Operations",
    seniority: "vp",
    department: "revenue_gtm",
    companyName: "Lattice",
    companyDomain: "lattice.com",
    linkedinUrl: "https://linkedin.com/in/elena-rostova",
    confidenceScore: 94,
    status: "crm_ready",
    freshnessState: "fresh",
    lastVerifiedAt: now,
    sourcePlatform: "clay",
    aiContext: {
      sourcePlatform: "clay",
      aiResearchSummary:
        "Lattice está ampliando su equipo GTM Engineering para gobernar datos antes del CRM.",
      aiIcebreaker:
        "Vi las 2 vacantes de Senior GTM Engineer en Lattice; clave blindar teléfonos SDR.",
      buyingSignals: ["2 vacantes Senior GTM Engineer", "Migración HubSpot Enterprise"],
      painPoints: ["Sobrescritura de teléfonos verificados"],
      techStack: ["HubSpot", "Clay", "Snowflake"],
      intentScore: 94,
      recommendedAngle: "Staging previo con notas IA y locks humanos.",
      enigmaSignals: { yoy_revenue_growth_pct: 22 },
      rawExtraFields: { clay_table_id: "tbl_q4_revops" },
    },
    fieldProvenance: {
      phone: {
        field: "phone",
        value: "+1-415-890-4412",
        source: "sdr_verified_call",
        confidence: 99,
        verifiedAt: now,
        lockedByHuman: true,
        lockedBy: "Devon Brooks (SDR)",
      },
    },
    attempts: [],
    gateResults: [],
    signalReason: "Hiring 2 Senior GTM Engineers",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("14 Prospecting Platforms & Vendor Payload Adapter", () => {
  it("exposes all 14 platforms across 4 categories with Spanish taglines and sample payloads", () => {
    expect(PROSPECTING_PLATFORMS).toHaveLength(14);
    const categories = PROSPECTING_PLATFORMS.reduce<Record<string, number>>(
      (acc, p) => {
        acc[p.category] = (acc[p.category] ?? 0) + 1;
        return acc;
      },
      {}
    );
    expect(categories).toEqual({
      enrichment_ai: 4,
      b2b_database: 2,
      outbound_ai: 5,
      buying_signals: 3,
    });
    for (const platform of PROSPECTING_PLATFORMS) {
      expect(platform.tagline.length).toBeGreaterThan(10);
      expect(Object.keys(platform.samplePayload).length).toBeGreaterThan(3);
    }
  });

  it("adapts Clay payload and preserves unmapped keys in rawExtraFields", () => {
    const adapted = adaptVendorPayload(
      {
        work_email: "valeria@finanzasflow.io",
        email_status: "verified",
        first_name: "Valeria",
        last_name: "Ortiz",
        direct_dial: "+1-415-891-3044",
        phone_score: 91,
        job_title: "VP of Revenue Operations",
        company_name: "FinanzasFlow",
        company_domain: "finanzasflow.io",
        person_linkedin_url: "https://linkedin.com/in/valeria-ortiz",
        claygent_summary: "Contratando equipo GTM Ops tras Serie B.",
        icebreaker: "Vi las vacantes GTM Ops en FinanzasFlow.",
        company_tech_stack: ["HubSpot", "Clay", "Snowflake"],
        trigger_event: "Contratación activa GTM Ops",
        clay_table_id: "tbl_revops_01",
        custom_clay_score: 98,
      },
      "clay"
    );

    expect(adapted.platform).toBe("clay");
    expect(adapted.email).toBe("valeria@finanzasflow.io");
    expect(adapted.phone).toBe("+1-415-891-3044");
    expect(adapted.aiContext?.aiResearchSummary).toContain("Serie B");
    expect(adapted.aiContext?.aiIcebreaker).toContain("FinanzasFlow");
    expect(adapted.aiContext?.techStack).toEqual(["HubSpot", "Clay", "Snowflake"]);
    expect(adapted.aiContext?.buyingSignals).toContain("Contratación activa GTM Ops");
    expect(adapted.aiContext?.rawExtraFields).toEqual({
      clay_table_id: "tbl_revops_01",
      custom_clay_score: 98,
    });
  });

  it("adapts Enigma payload into enigmaSignals and research summary", () => {
    const adapted = adaptVendorPayload({
      email: "diego@comerciovivo.com",
      full_name: "Diego Salazar",
      title: "Director Commercial Strategy",
      organization_name: "ComercioVivo",
      website: "comerciovivo.com",
      enigma_revenue_tier: "$10M-$50M",
      monthly_card_volume_usd: 3650000,
      yoy_revenue_growth_pct: 41,
      operating_locations: 12,
      kyb_verification_tier: "tier_1_verified",
      research_summary: "Crecimiento YoY del 41% en volumen transaccional.",
      enigma_cohort: "retail_latam",
    });

    expect(adapted.platform).toBe("enigma");
    expect(adapted.companyName).toBe("ComercioVivo");
    expect(adapted.aiContext?.enigmaSignals).toMatchObject({
      enigma_revenue_tier: "$10M-$50M",
      monthly_card_volume_usd: 3650000,
      yoy_revenue_growth_pct: 41,
      operating_locations: 12,
      kyb_verification_tier: "tier_1_verified",
    });
    expect(adapted.aiContext?.rawExtraFields).toEqual({
      enigma_cohort: "retail_latam",
    });
  });

  it("adapts Lemlist, Apollo, and Common Room payloads cleanly", () => {
    const lemlist = adaptVendorPayload({
      email: "rodrigo@escalaops.com",
      firstName: "Rodrigo",
      lastName: "Vega",
      jobTitle: "CRO",
      companyName: "EscalaOps",
      domain: "escalaops.com",
      icebreaker: "Gran charla sobre eficiencia SDR.",
      campaign_id: "cmp_123",
    });
    expect(lemlist.platform).toBe("lemlist");
    expect(lemlist.aiContext?.aiIcebreaker).toBe("Gran charla sobre eficiencia SDR.");
    expect(lemlist.aiContext?.rawExtraFields).toEqual({ campaign_id: "cmp_123" });

    const apollo = adaptVendorPayload({
      email: "martin@metricpulse.io",
      first_name: "Martin",
      last_name: "Keller",
      title: "Director of Growth",
      organization_name: "MetricPulse",
      website: "https://metricpulse.io",
      technologies: ["Apollo", "HubSpot"],
      intent_strength: "high",
      apollo_stage: "In Sequence",
    });
    expect(apollo.platform).toBe("apollo");
    expect(apollo.aiContext?.techStack).toEqual(["Apollo", "HubSpot"]);
    expect(apollo.aiContext?.intentScore).toBe(85);
    expect(apollo.aiContext?.rawExtraFields).toEqual({ apollo_stage: "In Sequence" });

    const commonRoom = adaptVendorPayload({
      email: "hannah@kubesync.dev",
      full_name: "Hannah Cho",
      title: "VP Engineering",
      company: "KubeSync",
      domain: "kubesync.dev",
      signals: ["4 visitas pricing", "Fork SDK GitHub"],
      activity_score: 92,
      roomie_ai_summary: "Alta intención técnica.",
      pricing_page_views: 4,
    });
    expect(commonRoom.platform).toBe("common_room");
    expect(commonRoom.aiContext?.intentScore).toBe(92);
    expect(commonRoom.aiContext?.buyingSignals).toEqual([
      "4 visitas pricing",
      "Fork SDK GitHub",
    ]);
    expect(commonRoom.aiContext?.rawExtraFields).toEqual({ pricing_page_views: 4 });
  });
});

describe("CRM Sync Bundles & Official Notes API Contracts", () => {
  it("builds HubSpot v3 Contact + Note bundle with associationTypeId 202", () => {
    const lead = makeRichLead();
    const bundle = buildCrmSyncBundle(lead, DEFAULT_CRM_CONTRACTS.hubspot);

    expect(bundle.crm).toBe("hubspot");
    expect(bundle.noteFormat).toBe("html");
    expect(bundle.requests).toHaveLength(2);
    expect(bundle.requests[0].endpoint).toBe(
      "https://api.hubapi.com/crm/v3/objects/contacts"
    );
    expect(bundle.requests[1].endpoint).toBe(
      "https://api.hubapi.com/crm/v3/objects/notes"
    );
    const noteBody = bundle.requests[1].body as {
      properties: { hs_note_body: string; hs_timestamp: string };
      associations: Array<{
        types: Array<{ associationCategory: string; associationTypeId: number }>;
      }>;
    };
    expect(noteBody.properties.hs_note_body).toContain("Resumen de Investigación IA");
    expect(noteBody.properties.hs_timestamp).toBeTruthy();
    expect(noteBody.associations[0].types[0]).toEqual({
      associationCategory: "HUBSPOT_DEFINED",
      associationTypeId: 202,
    });
  });

  it("builds Salesforce v61.0 Lead + Base64 ContentNote + ContentDocumentLink bundle", () => {
    const lead = makeRichLead();
    const bundle = buildCrmSyncBundle(lead, DEFAULT_CRM_CONTRACTS.salesforce);

    expect(bundle.crm).toBe("salesforce");
    expect(bundle.noteFormat).toBe("html");
    expect(bundle.requests).toHaveLength(3);
    expect(bundle.requests[0].endpoint).toBe("/services/data/v61.0/sobjects/Lead");
    expect(bundle.requests[1].endpoint).toBe(
      "/services/data/v61.0/sobjects/ContentNote"
    );
    expect(bundle.requests[2].endpoint).toBe(
      "/services/data/v61.0/sobjects/ContentDocumentLink"
    );

    const encoded = String(bundle.requests[1].body.Content);
    const decoded = Buffer.from(encoded, "base64").toString("utf8");
    expect(decoded).toContain("Resumen de Investigación IA");
    expect(decoded).toContain("Contexto Adicional de Prospección");
    expect(decoded).toContain("tbl_q4_revops");

    expect(bundle.requests[2].body).toEqual({
      ContentDocumentId: "{{contentNoteId}}",
      LinkedEntityId: "{{leadId}}",
      ShareType: "V",
      Visibility: "AllUsers",
    });
  });

  it("builds Pipedrive, Attio (markdown), and Zoho (text) bundles", () => {
    const lead = makeRichLead();

    const pipedrive = buildCrmSyncBundle(lead, DEFAULT_CRM_CONTRACTS.pipedrive);
    expect(pipedrive.noteFormat).toBe("html");
    expect(pipedrive.requests[0].endpoint).toBe("https://api.pipedrive.com/v1/persons");
    expect(pipedrive.requests[1].endpoint).toBe("https://api.pipedrive.com/v1/notes");
    expect(pipedrive.requests[1].body.pinned_to_person_flag).toBe(1);

    const attio = buildCrmSyncBundle(lead, DEFAULT_CRM_CONTRACTS.attio);
    expect(attio.noteFormat).toBe("markdown");
    expect(attio.requests[0].endpoint).toBe(
      "https://api.attio.com/v2/objects/people/records"
    );
    expect(attio.requests[1].endpoint).toBe("https://api.attio.com/v2/notes");
    const attioData = (attio.requests[1].body as { data: Record<string, unknown> })
      .data;
    expect(attioData.format).toBe("markdown");
    expect(String(attioData.content)).toContain("## Señales de Compra");

    const zoho = buildCrmSyncBundle(lead, DEFAULT_CRM_CONTRACTS.zoho);
    expect(zoho.noteFormat).toBe("text");
    expect(zoho.requests[0].endpoint).toBe("https://www.zohoapis.com/crm/v6/Leads");
    expect(zoho.requests[1].endpoint).toBe(
      "https://www.zohoapis.com/crm/v6/Leads/{{leadId}}/Notes"
    );
    const zohoNote = (
      zoho.requests[1].body as { data: Array<Record<string, unknown>> }
    ).data[0];
    expect(zohoNote.se_module).toBe("Leads");
    expect(zohoNote.Parent_Id).toBe("{{leadId}}");
  });

  it("compiles Spanish note body respecting noteConfig toggles", () => {
    const lead = makeRichLead();
    const contract: CrmSchemaContract = {
      ...DEFAULT_CRM_CONTRACTS.attio,
      noteConfig: {
        ...DEFAULT_CRM_CONTRACTS.attio.noteConfig,
        includeTechStack: false,
        includeRawExtraFields: false,
      },
    };
    const md = compileCrmNoteBody(lead, contract, "markdown");
    expect(md).toContain("## Resumen de Investigación IA");
    expect(md).not.toContain("## Stack Tecnológico");
    expect(md).not.toContain("## Contexto Adicional de Prospección");
  });
});

describe("CRM Schema Contract Gate, Dry-Run Ingest, & AI-Native CLI", () => {
  let engine: ArchiterEngine;

  beforeEach(() => {
    engine = new ArchiterEngine({ store: new MemoryStore() });
    engine.init({ seed: true, force: true });
  });

  it("blocks promotion when required mapped CRM field or picklist fails contract", () => {
    const strictContract: CrmSchemaContract = {
      crm: "salesforce",
      objectType: "Lead",
      fieldMappings: [
        { architerField: "email", crmProperty: "Email", required: true },
        { architerField: "companyName", crmProperty: "Company", required: true },
        {
          architerField: "seniority",
          crmProperty: "Seniority_Tier__c",
          required: true,
          allowedValues: ["Executive", "VP"],
        },
      ],
      noteConfig: DEFAULT_CRM_CONTRACTS.salesforce.noteConfig,
    };

    const badLead = makeRichLead({
      companyName: "",
      seniority: "vp",
    });

    const paramRes = parameterizeLeadForCrm(badLead, strictContract);
    expect(paramRes.missingRequired).toEqual(["Company"]);
    expect(paramRes.invalidPicklists.length).toBe(1);

    const evalRes = evaluatePromotionGates(
      badLead,
      {
        ...DEFAULT_GOVERNANCE_RULES,
        targetCrm: "salesforce",
        crmSchemaContract: strictContract,
      },
      []
    );
    expect(evalRes.status).toBe("quarantined");
    const contractGate = evalRes.gateResults.find(
      (g) => g.ruleKey === "crm_schema_contract"
    );
    expect(contractGate?.passed).toBe(false);
    expect(contractGate?.severity).toBe("blocker");
  });

  it("supports dryRun ingest without mutating vault state", () => {
    const before = engine.listLeads();
    const parsed = parseIngestBody(
      {
        work_email: "nuevo.lead@empresa-demo.io",
        email_status: "verified",
        first_name: "Nuevo",
        last_name: "Lead",
        phone: "+1-415-555-0199",
        phone_score: 90,
        job_title: "VP of Sales",
        company_name: "Empresa Demo",
        company_domain: "empresa-demo.io",
        claygent_summary: "Prueba en modo dry-run.",
      },
      "clay"
    );

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const dryRes = engine.ingest(parsed.data, { dryRun: true, platform: "clay" });
    expect(dryRes.dryRun).toBe(true);
    expect(dryRes.summary.created).toBe(1);
    expect(dryRes.results[0].lead.sourcePlatform).toBe("clay");

    const after = engine.listLeads();
    expect(after.total).toBe(before.total);
  });

  it("updates CRM schema contract and includes crmBundle on detail & promote", () => {
    const initialSchema = engine.getCrmSchema();
    expect(initialSchema.availableCrms).toEqual([
      "hubspot",
      "salesforce",
      "pipedrive",
      "attio",
      "zoho",
    ]);

    const updated = engine.updateCrmSchema({ presetCrm: "pipedrive" });
    expect(updated.contract.crm).toBe("pipedrive");

    const detail = engine.getLeadDetail("44444444-4444-4444-8444-444444444401");
    expect(detail?.crmBundle.crm).toBe("pipedrive");
    expect(detail?.crmBundle.requests[0].endpoint).toBe(
      "https://api.pipedrive.com/v1/persons"
    );

    const promo = engine.promoteLead("44444444-4444-4444-8444-444444444401", {
      targetCrm: "zoho",
      actor: "test-agent",
    });
    expect(promo.ok).toBe(true);
    if (promo.ok) {
      expect(promo.targetCrm).toBe("zoho");
      expect(promo.crmBundle.crm).toBe("zoho");
      expect(promo.crmBundle.requests[0].endpoint).toBe(
        "https://www.zohoapis.com/crm/v6/Leads"
      );
    }
  });

  it("runs bin/architer.mjs agent-setup for claude-code, codex, antigravity, and cursor", () => {
    const cliPath = path.resolve(process.cwd(), "bin/architer.mjs");

    const claudeOut = execFileSync(
      process.execPath,
      [cliPath, "agent-setup", "--target", "claude-code", "--json"],
      { encoding: "utf8" }
    );
    const claudeJson = JSON.parse(claudeOut) as {
      target: string;
      file: string;
      template: string;
    };
    expect(claudeJson.target).toBe("claude-code");
    expect(claudeJson.file).toBe("CLAUDE.md");
    expect(claudeJson.template).toContain("architer");

    const codexOut = execFileSync(
      process.execPath,
      [cliPath, "agent-setup", "--target", "codex", "--json"],
      { encoding: "utf8" }
    );
    const codexJson = JSON.parse(codexOut) as {
      target: string;
      file: string;
      template: string;
    };
    expect(codexJson.target).toBe("codex");
    expect(codexJson.file).toBe("AGENTS.md");

    const agyOut = execFileSync(
      process.execPath,
      [cliPath, "agent-setup", "--target", "antigravity", "--json"],
      { encoding: "utf8" }
    );
    const agyJson = JSON.parse(agyOut) as {
      target: string;
      file: string;
      template: string;
    };
    expect(agyJson.target).toBe("antigravity");
    expect(agyJson.file).toContain("SKILL.md");

    const cursorOut = execFileSync(
      process.execPath,
      [cliPath, "agent-setup", "--target", "cursor", "--json"],
      { encoding: "utf8" }
    );
    const cursorJson = JSON.parse(cursorOut) as {
      target: string;
      file: string;
      template: string;
    };
    expect(cursorJson.target).toBe("cursor");
    expect(cursorJson.file).toContain("cursor-rule.mdc");
  });
});
