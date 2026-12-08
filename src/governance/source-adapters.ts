import type {
  AiProspectingContext,
  DepartmentFunction,
  EmailStatus,
  IngestLeadInput,
  ProspectingPlatformInfo,
  SeniorityLevel,
} from "../types/architer.js";

export const PROSPECTING_PLATFORMS: ProspectingPlatformInfo[] = [
  // -------------------------------------------------------------------------
  // enrichment_ai (4)
  // -------------------------------------------------------------------------
  {
    id: "clay",
    name: "Clay / Claygent",
    category: "enrichment_ai",
    tagline:
      "Orquestación waterfall y agente Claygent con investigación web e icebreakers IA.",
    aiFields: [
      "aiResearchSummary",
      "aiIcebreaker",
      "buyingSignals",
      "techStack",
      "recommendedAngle",
    ],
    typicalPayloadKeys: [
      "work_email",
      "first_name",
      "last_name",
      "job_title",
      "company_name",
      "company_domain",
      "linkedin_url",
      "claygent_summary",
      "icebreaker",
      "company_tech_stack",
      "trigger_event",
      "recommended_angle",
    ],
    samplePayload: {
      platform: "clay",
      work_email: "valeria.ortiz@finanzasflow.io",
      email_status: "verified",
      first_name: "Valeria",
      last_name: "Ortiz",
      phone: "+1-415-891-3044",
      phone_score: 91,
      job_title: "VP of Revenue Operations",
      company_name: "FinanzasFlow",
      company_domain: "https://www.finanzasflow.io",
      linkedin_url: "https://linkedin.com/in/valeria-ortiz-revops",
      claygent_summary:
        "FinanzasFlow publicó 3 vacantes de GTM Operations tras levantar Serie B y está migrando su pipeline de enriquecimiento hacia HubSpot Enterprise.",
      icebreaker:
        "Valeria, vi que están abriendo 3 posiciones en GTM Operations en FinanzasFlow; justo en esa etapa suele complicarse proteger los teléfonos directos en HubSpot.",
      trigger_event: "Contratación activa de GTM Ops + migración a HubSpot Enterprise",
      company_tech_stack: ["HubSpot", "Clay", "Snowflake", "Gong"],
      recommended_angle:
        "Staging previo con bloqueo de campos verificados por SDRs y notas IA en HubSpot.",
      clay_table_id: "tbl_revops_q4_tier1",
    },
  },
  {
    id: "enigma",
    name: "Enigma",
    category: "enrichment_ai",
    tagline:
      "Inteligencia comercial KYB, volumen transaccional y señales de crecimiento SMB/Mid-Market.",
    aiFields: ["enigmaSignals", "aiResearchSummary", "buyingSignals", "intentScore"],
    typicalPayloadKeys: [
      "email",
      "full_name",
      "title",
      "company_name",
      "domain",
      "enigma_id",
      "enigma_revenue_tier",
      "monthly_card_volume_usd",
      "yoy_revenue_growth_pct",
      "operating_locations",
      "kyb_verification_tier",
      "research_summary",
    ],
    samplePayload: {
      platform: "enigma",
      email: "diego.salazar@comerciovivo.com",
      email_status: "verified",
      full_name: "Diego Salazar",
      phone: "+1-305-742-1180",
      phone_score: 86,
      title: "Director of Commercial Strategy",
      company_name: "ComercioVivo",
      domain: "comerciovivo.com",
      enigma_id: "eng_8841209",
      enigma_revenue_tier: "$10M-$50M",
      monthly_card_volume_usd: 3650000,
      yoy_revenue_growth_pct: 41,
      operating_locations: 12,
      kyb_verification_tier: "tier_1_verified",
      research_summary:
        "ComercioVivo creció 41% interanual en volumen de tarjetas y abrió 4 nuevas sucursales operativas en los últimos 6 meses.",
      intent_signals: [
        "Crecimiento YoY del 41% en volumen transaccional",
        "12 ubicaciones comerciales verificadas por KYB",
      ],
      recommended_angle:
        "Adjuntar métricas financieras KYB de Enigma directamente en la nota de Salesforce.",
    },
  },
  {
    id: "cargo",
    name: "Cargo",
    category: "enrichment_ai",
    tagline:
      "Workflows de revenue orchestration que combinan warehouse, señales y agentes IA.",
    aiFields: [
      "aiResearchSummary",
      "buyingSignals",
      "painPoints",
      "techStack",
      "intentScore",
    ],
    typicalPayloadKeys: [
      "email_address",
      "firstName",
      "lastName",
      "jobTitle",
      "organization_name",
      "website",
      "cargo_workflow_name",
      "cargo_research",
      "pain_points",
      "tech_stack",
      "intent_score",
    ],
    samplePayload: {
      platform: "cargo",
      email_address: "lucas.meyer@cloudbodega.de",
      email_status: "verified",
      firstName: "Lucas",
      lastName: "Meyer",
      phone: "+49-30-9018-4410",
      phone_score: 83,
      jobTitle: "Head of RevOps & Data",
      organization_name: "CloudBodega",
      website: "cloudbodega.de",
      cargo_workflow_name: "wf_eu_plg_scoring",
      cargo_research:
        "Cargo detectó sincronización activa entre Snowflake y el warehouse de producto con picos de uso en cuentas enterprise alemanas.",
      pain_points: [
        "Duplicados entre eventos PLG del warehouse y contactos existentes en CRM",
      ],
      tech_stack: ["Cargo", "Snowflake", "dbt", "Attio"],
      intent_score: 87,
      recommended_angle:
        "Normalizar identidad antes de crear registros en Attio y conservar contexto PLG en nota Markdown.",
    },
  },
  {
    id: "persana",
    name: "Persana AI",
    category: "enrichment_ai",
    tagline:
      "Agentes de señales y prospección IA con investigación multi-fuente y scoring.",
    aiFields: [
      "aiResearchSummary",
      "aiIcebreaker",
      "buyingSignals",
      "recommendedAngle",
    ],
    typicalPayloadKeys: [
      "work_email",
      "full_name",
      "job_title",
      "company",
      "company_domain",
      "persana_insights",
      "personalized_line",
      "intent_signals",
      "persana_score",
    ],
    samplePayload: {
      platform: "persana",
      work_email: "andrea.navarro@vectortech.es",
      email_status: "verified",
      full_name: "Andrea Navarro",
      phone: "+34-91-800-3421",
      phone_score: 82,
      job_title: "VP of Sales & Partnerships",
      company: "VectorTech",
      company_domain: "vectortech.es",
      persana_insights:
        "VectorTech anunció expansión a LATAM y busca herramientas para depurar listas antes de lanzar campañas multicanal.",
      personalized_line:
        "Andrea, enhorabuena por la expansión de VectorTech a LATAM; ¿cómo validan hoy los teléfonos directos antes de pasar leads a ventas?",
      intent_signals: ["Expansión comercial a nuevos mercados LATAM"],
      persana_score: 88,
      recommended_angle:
        "Validar entregabilidad y evitar sobrescritura de móviles verificados por el equipo comercial.",
    },
  },

  // -------------------------------------------------------------------------
  // b2b_database (2)
  // -------------------------------------------------------------------------
  {
    id: "apollo",
    name: "Apollo.io",
    category: "b2b_database",
    tagline:
      "Base B2B global con datos firmográficos, tecnográficos e intención de compra.",
    aiFields: ["techStack", "painPoints", "intentScore", "aiResearchSummary"],
    typicalPayloadKeys: [
      "email",
      "first_name",
      "last_name",
      "title",
      "organization_name",
      "website",
      "person_linkedin_url",
      "technologies",
      "intent_strength",
      "apollo_account_stage",
    ],
    samplePayload: {
      platform: "apollo",
      email: "martin.keller@metricpulse.io",
      email_status: "verified",
      first_name: "Martin",
      last_name: "Keller",
      direct_dial: "+1-646-771-2290",
      phone_score: 79,
      title: "Director of Growth Marketing",
      organization_name: "MetricPulse",
      website: "https://metricpulse.io",
      person_linkedin_url: "https://linkedin.com/in/martin-keller-growth",
      technologies: ["Apollo", "HubSpot", "Segment", "Looker"],
      intent_strength: "high",
      intent_score: 84,
      pain_points: [
        "Tasas de rebote elevadas al sincronizar listas B2B sin filtro catch-all",
      ],
      apollo_account_stage: "In Sequence",
    },
  },
  {
    id: "lusha",
    name: "Lusha",
    category: "b2b_database",
    tagline:
      "Base de teléfonos directos y emails corporativos verificados para equipos SDR.",
    aiFields: ["buyingSignals", "techStack", "painPoints"],
    typicalPayloadKeys: [
      "work_email",
      "firstName",
      "lastName",
      "jobTitle",
      "companyName",
      "companyDomain",
      "direct_dial",
      "phone_score",
      "companyTechnologies",
      "lusha_credit_type",
    ],
    samplePayload: {
      platform: "lusha",
      work_email: "clara.benitez@nubelegal.com",
      email_status: "verified",
      firstName: "Clara",
      lastName: "Benitez",
      direct_dial: "+1-212-894-5501",
      phone_score: 93,
      jobTitle: "Head of Sales Development",
      companyName: "NubeLegal",
      companyDomain: "nubelegal.com",
      companyTechnologies: ["Salesforce", "Lusha", "Outreach"],
      buying_signals: ["Contratación de 5 SDRs en Nueva York"],
      pain_points: ["Pérdida de teléfonos directos verificados en syncs masivos"],
      lusha_credit_type: "phone_reveal",
    },
  },

  // -------------------------------------------------------------------------
  // outbound_ai (5)
  // -------------------------------------------------------------------------
  {
    id: "lemlist",
    name: "Lemlist",
    category: "outbound_ai",
    tagline:
      "Secuencias multicanal (email + LinkedIn) con personalización e icebreakers IA.",
    aiFields: ["aiIcebreaker", "recommendedAngle", "painPoints", "buyingSignals"],
    typicalPayloadKeys: [
      "email",
      "firstName",
      "lastName",
      "jobTitle",
      "companyName",
      "icebreaker",
      "ai_personalization",
      "campaign_id",
      "campaign_name",
    ],
    samplePayload: {
      platform: "lemlist",
      email: "rodrigo.vega@escalaops.com",
      email_status: "verified",
      firstName: "Rodrigo",
      lastName: "Vega",
      phone: "+1-415-609-8821",
      phone_score: 85,
      jobTitle: "Chief Revenue Officer",
      companyName: "EscalaOps",
      companyDomain: "escalaops.com",
      icebreaker:
        "Rodrigo, vimos tu charla sobre eficiencia de SDRs en EscalaOps; clave evitar que el outbound queme cuentas ya activas.",
      recommended_angle:
        "Sincronizar solo leads crm_ready hacia HubSpot y adjuntar contexto de campaña en nota HTML.",
      campaign_id: "cmp_lemlist_cro_q4",
      campaign_name: "CRO Multichannel Q4",
    },
  },
  {
    id: "instantly",
    name: "Instantly",
    category: "outbound_ai",
    tagline:
      "Infraestructura cold email a escala con clasificación de respuestas e intención IA.",
    aiFields: ["aiIcebreaker", "intentScore", "recommendedAngle"],
    typicalPayloadKeys: [
      "email",
      "first_name",
      "last_name",
      "company_name",
      "domain",
      "personalized_line",
      "campaign_name",
      "reply_sentiment",
      "intent_score",
    ],
    samplePayload: {
      platform: "instantly",
      email: "nina.patel@datavault.ai",
      email_status: "verified",
      first_name: "Nina",
      last_name: "Patel",
      phone: "+1-650-332-9910",
      phone_score: 81,
      job_title: "VP of Marketing",
      company_name: "DataVault AI",
      domain: "datavault.ai",
      personalized_line:
        "Nina, notamos que DataVault AI lanzó nueva vertical enterprise; podemos filtrar dominios catch-all antes de activar secuencias.",
      recommended_angle:
        "Promover respuestas positivas de Instantly solo tras validar firewall de supresión.",
      intent_score: 86,
      campaign_name: "AI Infra VP Outreach",
      reply_sentiment: "positive_interested",
    },
  },
  {
    id: "smartlead",
    name: "Smartlead",
    category: "outbound_ai",
    tagline:
      "Secuencias outbound con rotadores de buzón y variables IA personalizadas.",
    aiFields: ["aiIcebreaker", "painPoints", "recommendedAngle"],
    typicalPayloadKeys: [
      "to_email",
      "first_name",
      "last_name",
      "job_title",
      "company_name",
      "company_domain",
      "ai_opener",
      "pain_points",
      "lead_category",
    ],
    samplePayload: {
      platform: "smartlead",
      to_email: "thomas.wright@logipulse.co",
      email_status: "verified",
      first_name: "Thomas",
      last_name: "Wright",
      phone: "+44-20-7946-0192",
      phone_score: 77,
      job_title: "Director of Revenue Strategy",
      company_name: "LogiPulse",
      company_domain: "logipulse.co",
      ai_opener:
        "Thomas, con la expansión europea de LogiPulse, centralizar respuestas de Smartlead en Pipedrive sin crear basura es clave.",
      pain_points: ["Falta de trazabilidad del proveedor que originó cada contacto"],
      recommended_angle:
        "Enviar respuesta calificada a Pipedrive con nota HTML estructurada.",
      lead_category: "Interested",
    },
  },
  {
    id: "amplemarket",
    name: "Amplemarket",
    category: "outbound_ai",
    tagline:
      "Plataforma outbound IA con copiloto Duo y señales de cambio de rol o intención.",
    aiFields: ["aiResearchSummary", "aiIcebreaker", "buyingSignals", "intentScore"],
    typicalPayloadKeys: [
      "email",
      "full_name",
      "title",
      "company",
      "domain",
      "amplemarket_research",
      "icebreaker",
      "buying_signals",
      "amplemarket_sequence",
    ],
    samplePayload: {
      platform: "amplemarket",
      email: "elise.laurent@paymesh.fr",
      email_status: "verified",
      full_name: "Elise Laurent",
      phone: "+33-1-8695-4012",
      phone_score: 88,
      title: "VP of Revenue Operations",
      company: "PayMesh",
      domain: "paymesh.fr",
      amplemarket_research:
        "PayMesh duplicó su equipo comercial en París y utiliza copilotos IA para priorizar cuentas fintech.",
      icebreaker:
        "Elise, impresionante el crecimiento del equipo comercial en PayMesh; ¿cómo evitan que señales repetidas gasten créditos extra?",
      buying_signals: ["Contratación de +8 AEs en Francia", "Uso activo de HubSpot"],
      intent_score: 90,
      amplemarket_sequence: "EMEA Fintech RevOps",
    },
  },
  {
    id: "heyreach",
    name: "HeyReach",
    category: "outbound_ai",
    tagline:
      "Automatización de alcance en LinkedIn a escala para agencias y equipos GTM.",
    aiFields: ["aiIcebreaker", "buyingSignals", "recommendedAngle"],
    typicalPayloadKeys: [
      "work_email",
      "first_name",
      "last_name",
      "linkedin_url",
      "job_title",
      "company_name",
      "company_domain",
      "personalized_line",
      "heyreach_campaign",
      "linkedin_reply_status",
    ],
    samplePayload: {
      platform: "heyreach",
      work_email: "mateo.ibarra@tactico.io",
      email_status: "verified",
      first_name: "Mateo",
      last_name: "Ibarra",
      phone: "+1-512-409-7732",
      phone_score: 80,
      linkedin_url: "https://linkedin.com/in/mateo-ibarra-gtm",
      job_title: "Head of Growth",
      company_name: "Tactico",
      company_domain: "tactico.io",
      personalized_line:
        "Mateo, gracias por conectar en LinkedIn; te comparto cómo gobernamos leads antes de sincronizar con Zoho CRM.",
      buying_signals: ["Aceptó invitación y respondió en secuencia de LinkedIn"],
      recommended_angle:
        "Capturar contexto de conversación LinkedIn dentro de la nota del Lead en CRM.",
      heyreach_campaign: "Founders & Growth LinkedIn",
      linkedin_reply_status: "replied_positive",
    },
  },

  // -------------------------------------------------------------------------
  // buying_signals (3)
  // -------------------------------------------------------------------------
  {
    id: "common_room",
    name: "Common Room",
    category: "buying_signals",
    tagline:
      "Señales de intención en comunidad, producto, GitHub, pricing y RoomieAI.",
    aiFields: [
      "buyingSignals",
      "intentScore",
      "aiResearchSummary",
      "techStack",
      "recommendedAngle",
    ],
    typicalPayloadKeys: [
      "email",
      "full_name",
      "title",
      "company_name",
      "domain",
      "signals",
      "activity_score",
      "pricing_page_views",
      "github_activity",
      "roomie_ai_summary",
    ],
    samplePayload: {
      platform: "common_room",
      email: "hannah.cho@kubesync.dev",
      email_status: "verified",
      full_name: "Hannah Cho",
      phone: "+1-206-555-0194",
      phone_score: 87,
      title: "VP of Engineering",
      company_name: "KubeSync",
      domain: "kubesync.dev",
      roomie_ai_summary:
        "3 desarrolladores de KubeSync activaron el SDK esta semana y Hannah visitó la página de precios enterprise 4 veces.",
      signals: [
        "4 visitas a página de precios en 48h",
        "Actividad de 3 ingenieros en repositorio GitHub",
      ],
      activity_score: 92,
      tech_stack: ["Kubernetes", "Common Room", "Attio", "Segment"],
      recommended_angle:
        "Priorizar contacto ejecutivo con resumen de adopción técnica en nota de Attio.",
      pricing_page_views: 4,
      github_activity: "starred_and_forked_sdk",
    },
  },
  {
    id: "trigify",
    name: "Trigify",
    category: "buying_signals",
    tagline:
      "Escucha social en tiempo real: interacciones en LinkedIn, eventos y competidores.",
    aiFields: ["buyingSignals", "aiIcebreaker", "recommendedAngle"],
    typicalPayloadKeys: [
      "email",
      "first_name",
      "last_name",
      "linkedin_url",
      "job_title",
      "company_name",
      "company_domain",
      "post_interaction",
      "engagement_type",
      "icebreaker",
    ],
    samplePayload: {
      platform: "trigify",
      email: "carlos.mendez@fleetgrid.com",
      email_status: "verified",
      first_name: "Carlos",
      last_name: "Mendez",
      phone: "+1-312-608-4491",
      phone_score: 84,
      linkedin_url: "https://linkedin.com/in/carlos-mendez-ops",
      job_title: "Director of Revenue Operations",
      company_name: "FleetGrid",
      company_domain: "fleetgrid.com",
      post_interaction:
        "Comentó en publicación sobre higiene de datos y caducidad de leads en CRM",
      engagement_type: "comment_on_competitor_post",
      icebreaker:
        "Carlos, me encantó tu comentario sobre cómo los datos obsoletos inflan los costos del CRM.",
      recommended_angle:
        "Conectar señal social de Trigify con control de frescura TTL de 90 días.",
      keyword_match: "crm data hygiene",
    },
  },
  {
    id: "rb2b",
    name: "RB2B",
    category: "buying_signals",
    tagline:
      "Identificación a nivel de persona de visitantes web en EE. UU. con URL capturada.",
    aiFields: ["buyingSignals", "intentScore", "aiResearchSummary"],
    typicalPayloadKeys: [
      "Business Email",
      "First Name",
      "Last Name",
      "Job Title",
      "Company Name",
      "Website",
      "LinkedIn URL",
      "Captured URL",
      "Seen At",
      "Page Views",
    ],
    samplePayload: {
      platform: "rb2b",
      "Business Email": "olivia.grant@northstarb2b.com",
      email_status: "verified",
      "First Name": "Olivia",
      "Last Name": "Grant",
      phone: "+1-646-912-3304",
      phone_score: 83,
      "Job Title": "VP of Demand Generation",
      "Company Name": "Northstar B2B",
      Website: "https://northstarb2b.com",
      "LinkedIn URL": "https://linkedin.com/in/olivia-grant-b2b",
      "Captured URL": "https://architer.dev/pricing",
      "Seen At": "2026-12-03T04:15:00Z",
      "Page Views": 5,
      intent_score: 85,
      research_summary:
        "Visitante identificada por RB2B con 5 páginas vistas incluyendo /pricing y documentación de API CRM.",
    },
  },
];

const KNOWN_PLATFORM_IDS = new Set(PROSPECTING_PLATFORMS.map((p) => p.id));

function asNonEmptyString(val: unknown): string | undefined {
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

function asNumber(val: unknown): number | undefined {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const n = Number(val.trim());
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function clampScore(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

function asStringArray(val: unknown): string[] | undefined {
  if (!val) return undefined;
  if (Array.isArray(val)) {
    const out = val
      .map((item) => {
        if (typeof item === "string") return item.trim();
        if (item && typeof item === "object") {
          const obj = item as Record<string, unknown>;
          return (
            asNonEmptyString(obj.description) ??
            asNonEmptyString(obj.title) ??
            asNonEmptyString(obj.name) ??
            asNonEmptyString(obj.label) ??
            JSON.stringify(obj)
          );
        }
        return String(item).trim();
      })
      .filter((s) => s.length > 0);
    return out.length > 0 ? out : undefined;
  }
  if (typeof val === "string") {
    const parts = val
      .split(/[,\n;|]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    return parts.length > 0 ? parts : undefined;
  }
  return undefined;
}

function normalizeEmailStatus(val: unknown): EmailStatus | undefined {
  const s = asNonEmptyString(val)?.toLowerCase();
  if (!s) return undefined;
  if (["verified", "valid", "deliverable", "ok", "safe"].includes(s)) {
    return "verified";
  }
  if (["catch_all", "catch-all", "accept_all", "risky"].includes(s)) {
    return "catch_all";
  }
  if (["invalid", "undeliverable", "bounce", "bounced", "disposable"].includes(s)) {
    return "invalid";
  }
  if (["unverified", "unknown", "pending"].includes(s)) {
    return "unverified";
  }
  return undefined;
}

const VALID_SENIORITIES = new Set<SeniorityLevel>([
  "c_level",
  "vp",
  "director",
  "manager",
  "ic",
  "unknown",
]);

const VALID_DEPARTMENTS = new Set<DepartmentFunction>([
  "revenue_gtm",
  "engineering",
  "product",
  "marketing",
  "operations",
  "finance",
  "executive",
  "other",
]);

function detectPlatform(
  raw: Record<string, unknown>,
  platformHint?: string
): string | undefined {
  const candidates = [
    platformHint,
    asNonEmptyString(raw.platform),
    asNonEmptyString(raw.sourcePlatform),
    asNonEmptyString(raw.source_platform),
  ].filter((c): c is string => Boolean(c));

  for (const candidate of candidates) {
    const lower = candidate.toLowerCase().trim();
    if (KNOWN_PLATFORM_IDS.has(lower)) return lower;
  }

  const sourceStr = asNonEmptyString(raw.source)?.toLowerCase();
  if (sourceStr) {
    for (const id of KNOWN_PLATFORM_IDS) {
      if (sourceStr === id || sourceStr.startsWith(`${id}_`) || sourceStr.startsWith(`${id}:`)) {
        return id;
      }
    }
  }

  // Signature-based vendor detection
  if ("claygent_summary" in raw || "clay_table_id" in raw) return "clay";
  if (
    "enigma_revenue_tier" in raw ||
    "monthly_card_volume_usd" in raw ||
    "card_volume_monthly" in raw ||
    "enigma_id" in raw
  ) {
    return "enigma";
  }
  if ("cargo_workflow_name" in raw || "cargo_research" in raw) return "cargo";
  if ("persana_insights" in raw || "persana_score" in raw) return "persana";
  if ("Business Email" in raw || "Captured URL" in raw) return "rb2b";
  if ("post_interaction" in raw || "engagement_type" in raw) return "trigify";
  if (
    "activity_score" in raw ||
    "pricing_page_views" in raw ||
    "roomie_ai_summary" in raw
  ) {
    return "common_room";
  }
  if ("amplemarket_research" in raw || "amplemarket_sequence" in raw) {
    return "amplemarket";
  }
  if ("heyreach_campaign" in raw || "linkedin_reply_status" in raw) return "heyreach";
  if ("ai_opener" in raw || "to_email" in raw || "lead_category" in raw) {
    return "smartlead";
  }
  if ("reply_sentiment" in raw || "campaign_name" in raw) return "instantly";
  if ("icebreaker" in raw || "ai_personalization" in raw || "campaign_id" in raw) {
    return "lemlist";
  }
  if ("companyTechnologies" in raw || "lusha_credit_type" in raw) return "lusha";
  if ("technologies" in raw || "intent_strength" in raw || "apollo_account_stage" in raw) {
    return "apollo";
  }

  return candidates[0]?.toLowerCase();
}

function readNested(
  obj: Record<string, unknown>,
  path: string[]
): unknown {
  let curr: unknown = obj;
  for (const key of path) {
    if (!curr || typeof curr !== "object" || Array.isArray(curr)) {
      return undefined;
    }
    curr = (curr as Record<string, unknown>)[key];
  }
  return curr;
}

function pickFirst(
  raw: Record<string, unknown>,
  keys: Array<string | string[]>,
  consumedKeys: Set<string>
): unknown {
  for (const k of keys) {
    if (Array.isArray(k)) {
      const val = readNested(raw, k);
      if (val !== undefined && val !== null && val !== "") {
        return val;
      }
    } else if (Object.prototype.hasOwnProperty.call(raw, k)) {
      const val = raw[k];
      consumedKeys.add(k);
      if (val !== undefined && val !== null && val !== "") {
        return val;
      }
    }
  }
  return undefined;
}

function markKeysConsumed(raw: Record<string, unknown>, keys: string[], consumed: Set<string>) {
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(raw, k)) {
      consumed.add(k);
    }
  }
}

/**
 * Normalizes any raw vendor webhook/export payload from Clay, Enigma, Cargo, Persana,
 * Apollo, Lusha, Lemlist, Instantly, Smartlead, Amplemarket, HeyReach, Common Room,
 * Trigify, or RB2B into canonical `IngestLeadInput` + `AiProspectingContext`.
 * Any unmapped fields are preserved inside `aiContext.rawExtraFields` so zero AI context is lost.
 */
export function adaptVendorPayload(
  raw: Record<string, unknown>,
  platformHint?: string
): IngestLeadInput {
  const consumed = new Set<string>([
    "source",
    "platform",
    "sourcePlatform",
    "source_platform",
    "aiContext",
    "rawPayload",
    "fieldConfidences",
    "field_confidences",
    "attempts",
    "verifiedAt",
    "verified_at",
    "normalizedTitle",
    "normalized_title",
    "seniority",
    "department",
  ]);

  const platform = detectPlatform(raw, platformHint);
  const explicitSource = asNonEmptyString(raw.source);
  const source = explicitSource ?? platform ?? "webhook";

  // 1. Canonical Contact & Company Fields
  const rawEmailField = pickFirst(
    raw,
    [
      "email",
      "work_email",
      "workEmail",
      "email_address",
      "emailAddress",
      "to_email",
      "contactEmail",
      "Business Email",
      ["person", "email"],
      ["member", "email"],
      ["email", "email"],
    ],
    consumed
  );

  let email: string | null = null;
  let nestedEmailStatus: EmailStatus | undefined;
  if (typeof rawEmailField === "string") {
    email = asNonEmptyString(rawEmailField) ?? null;
  } else if (rawEmailField && typeof rawEmailField === "object" && !Array.isArray(rawEmailField)) {
    const emailObj = rawEmailField as Record<string, unknown>;
    email = asNonEmptyString(emailObj.email ?? emailObj.value ?? emailObj.email_address) ?? null;
    nestedEmailStatus = normalizeEmailStatus(emailObj.status);
  }

  const rawEmailStatus = pickFirst(
    raw,
    ["emailStatus", "email_status", ["email", "status"]],
    consumed
  );
  const emailStatus = normalizeEmailStatus(rawEmailStatus) ?? nestedEmailStatus;

  const firstName =
    asNonEmptyString(
      pickFirst(
        raw,
        ["firstName", "first_name", "First Name", ["person", "first_name"]],
        consumed
      )
    ) ?? null;

  const lastName =
    asNonEmptyString(
      pickFirst(
        raw,
        ["lastName", "last_name", "Last Name", ["person", "last_name"]],
        consumed
      )
    ) ?? null;

  const fullName =
    asNonEmptyString(
      pickFirst(
        raw,
        ["fullName", "full_name", "name", "Full Name", ["person", "name"]],
        consumed
      )
    ) ?? null;

  const rawPhone = pickFirst(
    raw,
    [
      "phone",
      "mobile_phone",
      "mobilePhone",
      "direct_dial",
      "directDial",
      "directPhone",
      "phone_number",
      "phoneNumber",
      ["person", "phone"],
    ],
    consumed
  );
  let phone: string | null = null;
  if (typeof rawPhone === "string") {
    phone = asNonEmptyString(rawPhone) ?? null;
  } else if (Array.isArray(rawPhone) && rawPhone.length > 0) {
    const first = rawPhone[0];
    if (typeof first === "string") phone = asNonEmptyString(first) ?? null;
    else if (first && typeof first === "object") {
      phone =
        asNonEmptyString((first as Record<string, unknown>).number) ??
        asNonEmptyString((first as Record<string, unknown>).value) ??
        null;
    }
  }

  const rawPhoneScore = asNumber(
    pickFirst(raw, ["phoneScore", "phone_score"], consumed)
  );
  const phoneScore = rawPhoneScore !== undefined ? clampScore(rawPhoneScore) : undefined;

  const jobTitle =
    asNonEmptyString(
      pickFirst(
        raw,
        ["jobTitle", "job_title", "title", "Job Title", "role", ["person", "title"]],
        consumed
      )
    ) ?? null;

  const companyName =
    asNonEmptyString(
      pickFirst(
        raw,
        [
          "companyName",
          "company_name",
          "company",
          "organization_name",
          "organizationName",
          "Company Name",
          ["organization", "name"],
          ["company", "name"],
        ],
        consumed
      )
    ) ?? null;

  const companyDomain =
    asNonEmptyString(
      pickFirst(
        raw,
        [
          "companyDomain",
          "company_domain",
          "domain",
          "website",
          "accountDomain",
          "Website",
          ["organization", "primary_domain"],
          ["company", "domain"],
        ],
        consumed
      )
    ) ?? null;

  const linkedinUrl =
    asNonEmptyString(
      pickFirst(
        raw,
        [
          "linkedinUrl",
          "linkedin_url",
          "linkedin",
          "person_linkedin_url",
          "LinkedIn URL",
          ["person", "linkedin_url"],
        ],
        consumed
      )
    ) ?? null;

  const rawConfidence = asNumber(
    pickFirst(
      raw,
      ["confidenceScore", "confidence_score", "enrichment_confidence"],
      consumed
    )
  );
  const confidenceScore =
    rawConfidence !== undefined ? clampScore(rawConfidence) : undefined;

  // 2. AI Context Extraction
  const existingAiContext =
    raw.aiContext && typeof raw.aiContext === "object" && !Array.isArray(raw.aiContext)
      ? (raw.aiContext as AiProspectingContext)
      : undefined;

  const aiResearchSummary =
    existingAiContext?.aiResearchSummary ??
    asNonEmptyString(
      pickFirst(
        raw,
        [
          "aiResearchSummary",
          "ai_research_summary",
          "claygent_summary",
          "research_summary",
          "account_research",
          "ai_research",
          "cargo_research",
          "persana_insights",
          "amplemarket_research",
          "roomie_ai_summary",
          "summary",
        ],
        consumed
      )
    );

  const aiIcebreaker =
    existingAiContext?.aiIcebreaker ??
    asNonEmptyString(
      pickFirst(
        raw,
        [
          "aiIcebreaker",
          "ai_icebreaker",
          "icebreaker",
          "personalized_line",
          "ai_opener",
          "ai_personalization",
          "personalization",
          "custom_variable_1",
          "opener",
        ],
        consumed
      )
    );

  const triggerEvent = asNonEmptyString(
    pickFirst(raw, ["trigger_event", "post_interaction"], consumed)
  );
  const signalReason =
    asNonEmptyString(
      pickFirst(raw, ["signalReason", "signal_reason"], consumed)
    ) ?? triggerEvent;

  const rawSignals = pickFirst(
    raw,
    [
      "buyingSignals",
      "buying_signals",
      "intent_signals",
      "signals",
      "trigger_events",
      "hiringSignals",
      "hiring_signals",
    ],
    consumed
  );
  const parsedSignals = asStringArray(rawSignals) ?? [];
  if (triggerEvent && !parsedSignals.includes(triggerEvent)) {
    parsedSignals.unshift(triggerEvent);
  }
  const buyingSignals =
    existingAiContext?.buyingSignals ??
    (parsedSignals.length > 0 ? parsedSignals : undefined);

  const painPoints =
    existingAiContext?.painPoints ??
    asStringArray(
      pickFirst(raw, ["painPoints", "pain_points", "challenges"], consumed)
    );

  const techStack =
    existingAiContext?.techStack ??
    asStringArray(
      pickFirst(
        raw,
        [
          "techStack",
          "tech_stack",
          "company_tech_stack",
          "technologies",
          "companyTechnologies",
        ],
        consumed
      )
    );

  const rawIntentScore = pickFirst(
    raw,
    [
      "intentScore",
      "intent_score",
      "activity_score",
      "persana_score",
      "intent_strength",
    ],
    consumed
  );
  let intentScore = existingAiContext?.intentScore;
  if (intentScore === undefined && rawIntentScore !== undefined) {
    const num = asNumber(rawIntentScore);
    if (num !== undefined) {
      intentScore = clampScore(num);
    } else if (typeof rawIntentScore === "string") {
      const s = rawIntentScore.trim().toLowerCase();
      if (s === "high" || s === "alto") intentScore = 85;
      else if (s === "medium" || s === "medio") intentScore = 60;
      else if (s === "low" || s === "bajo") intentScore = 30;
    }
  }

  const recommendedAngle =
    existingAiContext?.recommendedAngle ??
    asNonEmptyString(
      pickFirst(
        raw,
        ["recommendedAngle", "recommended_angle", "outreach_angle", "ai_angle", "angle"],
        consumed
      )
    );

  // Extract Enigma signals
  const enigmaKeys = [
    "enigma_revenue_tier",
    "monthly_card_volume_usd",
    "card_volume_monthly",
    "yoy_revenue_growth_pct",
    "revenue_growth_yoy",
    "operating_locations",
    "locations_count",
    "kyb_verification_tier",
    "kyb_status",
    "merchant_segment",
    "enigma_id",
  ];
  const extractedEnigma: Record<string, string | number> = {
    ...(existingAiContext?.enigmaSignals ?? {}),
  };
  if (
    raw.enigmaSignals &&
    typeof raw.enigmaSignals === "object" &&
    !Array.isArray(raw.enigmaSignals)
  ) {
    consumed.add("enigmaSignals");
    for (const [k, v] of Object.entries(raw.enigmaSignals as Record<string, unknown>)) {
      if (typeof v === "string" || typeof v === "number") extractedEnigma[k] = v;
    }
  }
  if (
    raw.enigma_signals &&
    typeof raw.enigma_signals === "object" &&
    !Array.isArray(raw.enigma_signals)
  ) {
    consumed.add("enigma_signals");
    for (const [k, v] of Object.entries(raw.enigma_signals as Record<string, unknown>)) {
      if (typeof v === "string" || typeof v === "number") extractedEnigma[k] = v;
    }
  }
  for (const key of enigmaKeys) {
    if (Object.prototype.hasOwnProperty.call(raw, key)) {
      consumed.add(key);
      const v = raw[key];
      if (typeof v === "string" || typeof v === "number") {
        extractedEnigma[key] = v;
      }
    }
  }
  const enigmaSignals =
    Object.keys(extractedEnigma).length > 0 ? extractedEnigma : undefined;

  // Mark nested container keys consumed if we already read their values cleanly,
  // unless they contain extra keys (for simplicity, preserve any remaining top-level keys)
  markKeysConsumed(raw, ["firstName", "lastName", "fullName", "jobTitle", "companyName", "companyDomain", "linkedinUrl", "phoneScore", "confidenceScore", "emailStatus", "signalReason"], consumed);

  // Preserve ALL remaining unmapped keys in rawExtraFields so zero context is lost
  const rawExtraFields: Record<string, unknown> = {
    ...(existingAiContext?.rawExtraFields ?? {}),
  };
  for (const [key, val] of Object.entries(raw)) {
    if (consumed.has(key)) continue;
    if (val === undefined || val === null || val === "") continue;
    rawExtraFields[key] = val;
  }

  const aiContext: AiProspectingContext = {
    ...(platform ? { sourcePlatform: platform } : existingAiContext?.sourcePlatform ? { sourcePlatform: existingAiContext.sourcePlatform } : {}),
    ...(aiResearchSummary ? { aiResearchSummary } : {}),
    ...(aiIcebreaker ? { aiIcebreaker } : {}),
    ...(buyingSignals ? { buyingSignals } : {}),
    ...(painPoints ? { painPoints } : {}),
    ...(techStack ? { techStack } : {}),
    ...(intentScore !== undefined ? { intentScore } : {}),
    ...(recommendedAngle ? { recommendedAngle } : {}),
    ...(enigmaSignals ? { enigmaSignals } : {}),
    ...(Object.keys(rawExtraFields).length > 0 ? { rawExtraFields } : {}),
  };

  const rawNormalizedTitle = raw.normalizedTitle ?? raw.normalized_title;
  const rawSeniority = asNonEmptyString(raw.seniority) as SeniorityLevel | undefined;
  const rawDepartment = asNonEmptyString(raw.department) as DepartmentFunction | undefined;
  const rawFieldConfidences = (raw.fieldConfidences ?? raw.field_confidences) as
    | Record<string, number>
    | undefined;

  return {
    firstName,
    lastName,
    fullName,
    email,
    ...(emailStatus ? { emailStatus } : {}),
    phone,
    ...(phoneScore !== undefined ? { phoneScore } : {}),
    jobTitle,
    ...(rawNormalizedTitle !== undefined
      ? { normalizedTitle: rawNormalizedTitle as string | null }
      : {}),
    ...(rawSeniority && VALID_SENIORITIES.has(rawSeniority)
      ? { seniority: rawSeniority }
      : {}),
    ...(rawDepartment && VALID_DEPARTMENTS.has(rawDepartment)
      ? { department: rawDepartment }
      : {}),
    companyName,
    companyDomain,
    linkedinUrl,
    ...(confidenceScore !== undefined ? { confidenceScore } : {}),
    source,
    ...(platform ? { platform } : {}),
    ...(asNonEmptyString(raw.verifiedAt ?? raw.verified_at)
      ? { verifiedAt: asNonEmptyString(raw.verifiedAt ?? raw.verified_at) }
      : {}),
    ...(signalReason ? { signalReason } : {}),
    ...(Object.keys(aiContext).length > 0 ? { aiContext } : {}),
    ...(rawFieldConfidences ? { fieldConfidences: rawFieldConfidences } : {}),
    ...(Array.isArray(raw.attempts) ? { attempts: raw.attempts as IngestLeadInput["attempts"] } : {}),
  };
}
