import type {
  CrmApiRequestStep,
  CrmNoteConfig,
  CrmSchemaContract,
  CrmSyncBundle,
  CrmTarget,
  StagedLead,
} from "../types/architer.js";

const DEFAULT_NOTE_CONFIG: CrmNoteConfig = {
  enabled: true,
  titleTemplate: "[Architer AI Context] {{platform}} — {{fullName}}",
  includeAiSummary: true,
  includeIcebreaker: true,
  includeSignals: true,
  includeTechStack: true,
  includeProvenance: true,
  includeRawExtraFields: true,
};

function cloneNoteConfig(): CrmNoteConfig {
  return { ...DEFAULT_NOTE_CONFIG };
}

export const DEFAULT_CRM_CONTRACTS: Record<CrmTarget, CrmSchemaContract> = {
  hubspot: {
    crm: "hubspot",
    objectType: "contacts",
    fieldMappings: [
      { architerField: "email", crmProperty: "email", required: true },
      { architerField: "firstName", crmProperty: "firstname", required: true },
      { architerField: "lastName", crmProperty: "lastname", required: true },
      { architerField: "phone", crmProperty: "phone", required: false },
      { architerField: "normalizedTitle", crmProperty: "jobtitle", required: false },
      { architerField: "companyName", crmProperty: "company", required: false },
      { architerField: "companyDomain", crmProperty: "website", required: false },
      { architerField: "linkedinUrl", crmProperty: "hs_linkedin_url", required: false },
      {
        architerField: "hsLeadStatus",
        crmProperty: "hs_lead_status",
        required: false,
        defaultValue: "OPEN",
        allowedValues: [
          "NEW",
          "OPEN",
          "IN_PROGRESS",
          "OPEN_DEAL",
          "UNQUALIFIED",
          "ATTEMPTED_TO_CONTACT",
          "CONNECTED",
          "BAD_TIMING",
        ],
      },
    ],
    noteConfig: cloneNoteConfig(),
  },
  salesforce: {
    crm: "salesforce",
    objectType: "Lead",
    fieldMappings: [
      { architerField: "email", crmProperty: "Email", required: true },
      { architerField: "firstName", crmProperty: "FirstName", required: false },
      { architerField: "lastName", crmProperty: "LastName", required: true },
      { architerField: "phone", crmProperty: "Phone", required: false },
      { architerField: "normalizedTitle", crmProperty: "Title", required: false },
      { architerField: "companyName", crmProperty: "Company", required: true },
      { architerField: "companyDomain", crmProperty: "Website", required: false },
      {
        architerField: "leadSource",
        crmProperty: "LeadSource",
        required: false,
        defaultValue: "Architer Staging DB",
      },
    ],
    noteConfig: cloneNoteConfig(),
  },
  pipedrive: {
    crm: "pipedrive",
    objectType: "persons",
    fieldMappings: [
      { architerField: "fullName", crmProperty: "name", required: true },
      { architerField: "email", crmProperty: "email", required: true },
      { architerField: "phone", crmProperty: "phone", required: false },
      { architerField: "normalizedTitle", crmProperty: "job_title", required: false },
      { architerField: "companyName", crmProperty: "org_name", required: false },
    ],
    noteConfig: cloneNoteConfig(),
  },
  attio: {
    crm: "attio",
    objectType: "people",
    fieldMappings: [
      { architerField: "email", crmProperty: "email_addresses", required: true },
      { architerField: "firstName", crmProperty: "first_name", required: false },
      { architerField: "lastName", crmProperty: "last_name", required: false },
      { architerField: "fullName", crmProperty: "full_name", required: true },
      { architerField: "normalizedTitle", crmProperty: "job_title", required: false },
      { architerField: "phone", crmProperty: "phone_numbers", required: false },
      { architerField: "linkedinUrl", crmProperty: "linkedin", required: false },
      { architerField: "companyDomain", crmProperty: "company_domain", required: false },
    ],
    noteConfig: cloneNoteConfig(),
  },
  zoho: {
    crm: "zoho",
    objectType: "Leads",
    fieldMappings: [
      { architerField: "email", crmProperty: "Email", required: true },
      { architerField: "firstName", crmProperty: "First_Name", required: false },
      { architerField: "lastName", crmProperty: "Last_Name", required: true },
      { architerField: "phone", crmProperty: "Phone", required: false },
      { architerField: "normalizedTitle", crmProperty: "Designation", required: false },
      { architerField: "companyName", crmProperty: "Company", required: true },
      {
        architerField: "leadSource",
        crmProperty: "Lead_Source",
        required: false,
        defaultValue: "Architer Staging DB",
      },
    ],
    noteConfig: cloneNoteConfig(),
  },
};

function isEmptyVal(val: unknown): boolean {
  if (val === undefined || val === null) return true;
  if (typeof val === "string" && val.trim() === "") return true;
  return false;
}

function resolveArchiterFieldValue(
  lead: Partial<StagedLead>,
  architerField: string
): unknown {
  const key = architerField.trim();
  const record = lead as Record<string, unknown>;

  if (key === "companyDomain" || key === "website" || key === "companyWebsite") {
    if (!lead.companyDomain) return null;
    if (key === "website" || key === "companyWebsite") {
      return lead.companyDomain.startsWith("http")
        ? lead.companyDomain
        : `https://${lead.companyDomain}`;
    }
    return lead.companyDomain;
  }

  if (key === "displayTitle") {
    return lead.normalizedTitle || lead.jobTitle || null;
  }

  if (key === "leadSource") {
    return lead.sourcePlatform
      ? `Architer (${lead.sourcePlatform})`
      : "Architer Staging DB";
  }

  const direct = record[key];
  if (!isEmptyVal(direct)) {
    return direct;
  }

  // Fallback for jobTitle -> normalizedTitle if normalizedTitle was requested and jobTitle exists?
  // Note: if normalizedTitle is explicitly mapped and missing, keep null so contract catches missing normalizedTitle if required,
  // unless normalizedTitle is not required (for optional jobtitle mapping, fall back to raw jobTitle).
  if (key === "normalizedTitle" && !isEmptyVal(lead.jobTitle)) {
    return lead.normalizedTitle ?? null;
  }

  return null;
}

/**
 * Parameterizes and validates a StagedLead against a CrmSchemaContract.
 */
export function parameterizeLeadForCrm(
  lead: StagedLead,
  contract: CrmSchemaContract
): {
  mappedFields: Record<string, unknown>;
  missingRequired: string[];
  invalidPicklists: string[];
} {
  const mappedFields: Record<string, unknown> = {};
  const missingRequired: string[] = [];
  const invalidPicklists: string[] = [];

  for (const mapping of contract.fieldMappings) {
    let val = resolveArchiterFieldValue(lead, mapping.architerField);

    // For optional title mappings, allow falling back to raw jobTitle if normalizedTitle is absent
    if (
      isEmptyVal(val) &&
      !mapping.required &&
      mapping.architerField === "normalizedTitle" &&
      !isEmptyVal(lead.jobTitle)
    ) {
      val = lead.jobTitle;
    }

    if (isEmptyVal(val) && !isEmptyVal(mapping.defaultValue)) {
      val = mapping.defaultValue;
    }

    if (isEmptyVal(val)) {
      if (mapping.required) {
        missingRequired.push(mapping.crmProperty);
      }
      continue;
    }

    // Format domain as URL for HubSpot website / Salesforce Website when mapping companyDomain
    if (
      mapping.architerField === "companyDomain" &&
      (mapping.crmProperty === "website" || mapping.crmProperty === "Website") &&
      typeof val === "string" &&
      !val.startsWith("http")
    ) {
      val = `https://${val}`;
    }

    if (mapping.allowedValues && mapping.allowedValues.length > 0) {
      const strVal = String(val);
      if (!mapping.allowedValues.includes(strVal)) {
        invalidPicklists.push(
          `${mapping.crmProperty}: "${strVal}" (permitidos: ${mapping.allowedValues.join(", ")})`
        );
      }
    }

    mappedFields[mapping.crmProperty] = val;
  }

  return {
    mappedFields,
    missingRequired,
    invalidPicklists,
  };
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface NoteSection {
  title: string;
  paragraphs: string[];
  bullets: string[];
}

function buildNoteSections(
  lead: StagedLead,
  contract: CrmSchemaContract
): NoteSection[] {
  const cfg = contract.noteConfig;
  const ai = lead.aiContext ?? {};
  const sections: NoteSection[] = [];

  // 1. Resumen de Investigación IA
  if (cfg.includeAiSummary) {
    const paragraphs: string[] = [];
    if (ai.aiResearchSummary) paragraphs.push(ai.aiResearchSummary);
    if (lead.signalReason) paragraphs.push(`Disparador: ${lead.signalReason}`);
    if (paragraphs.length > 0) {
      sections.push({
        title: "Resumen de Investigación IA",
        paragraphs,
        bullets: [],
      });
    }
  }

  // 2. Señales de Compra
  if (cfg.includeSignals) {
    const bullets: string[] = [];
    if (ai.intentScore !== undefined) {
      bullets.push(`Score de intención: ${ai.intentScore}/100`);
    }
    if (ai.buyingSignals?.length) {
      for (const s of ai.buyingSignals) bullets.push(s);
    }
    if (ai.painPoints?.length) {
      for (const p of ai.painPoints) bullets.push(`Dolor detectado: ${p}`);
    }
    if (ai.enigmaSignals && Object.keys(ai.enigmaSignals).length > 0) {
      for (const [k, v] of Object.entries(ai.enigmaSignals)) {
        bullets.push(`Enigma (${k}): ${String(v)}`);
      }
    }
    if (bullets.length > 0) {
      sections.push({
        title: "Señales de Compra",
        paragraphs: [],
        bullets,
      });
    }
  }

  // 3. Icebreaker / Ángulo Recomendado
  if (cfg.includeIcebreaker) {
    const paragraphs: string[] = [];
    if (ai.aiIcebreaker) paragraphs.push(`Icebreaker: ${ai.aiIcebreaker}`);
    if (ai.recommendedAngle) {
      paragraphs.push(`Ángulo recomendado: ${ai.recommendedAngle}`);
    }
    if (paragraphs.length > 0) {
      sections.push({
        title: "Icebreaker / Ángulo Recomendado",
        paragraphs,
        bullets: [],
      });
    }
  }

  // 4. Stack Tecnológico
  if (cfg.includeTechStack && ai.techStack && ai.techStack.length > 0) {
    sections.push({
      title: "Stack Tecnológico",
      paragraphs: [ai.techStack.join(", ")],
      bullets: [],
    });
  }

  // 5. Linaje y Confianza de Datos
  if (cfg.includeProvenance) {
    const bullets: string[] = [
      `Plataforma origen: ${lead.sourcePlatform ?? ai.sourcePlatform ?? "webhook"}`,
      `Confianza compuesta: ${lead.confidenceScore}/100`,
      `Email (${lead.emailStatus}): ${lead.email ?? "N/A"}`,
      `Teléfono (score ${lead.phoneScore}/100): ${lead.phone ?? "N/A"}`,
      `Frescura: ${lead.freshnessState} (verificado ${lead.lastVerifiedAt})`,
    ];
    const provEntries = Object.values(lead.fieldProvenance ?? {});
    for (const prov of provEntries) {
      bullets.push(
        `Campo ${prov.field}: fuente=${prov.source}, confianza=${prov.confidence}/100${
          prov.lockedByHuman
            ? ` [BLOQUEADO POR HUMANO${prov.lockedBy ? `: ${prov.lockedBy}` : ""}]`
            : ""
        }`
      );
    }
    sections.push({
      title: "Linaje y Confianza de Datos",
      paragraphs: [],
      bullets,
    });
  }

  // 6. Contexto Adicional de Prospección
  if (
    cfg.includeRawExtraFields &&
    ai.rawExtraFields &&
    Object.keys(ai.rawExtraFields).length > 0
  ) {
    const bullets = Object.entries(ai.rawExtraFields).map(([k, v]) => {
      const formatted =
        typeof v === "string" || typeof v === "number" || typeof v === "boolean"
          ? String(v)
          : JSON.stringify(v);
      return `${k}: ${formatted}`;
    });
    sections.push({
      title: "Contexto Adicional de Prospección",
      paragraphs: [],
      bullets,
    });
  }

  return sections;
}

export function renderNoteTitle(
  lead: StagedLead,
  contract: CrmSchemaContract
): string {
  const platform =
    lead.sourcePlatform ?? lead.aiContext?.sourcePlatform ?? "Architer";
  return contract.noteConfig.titleTemplate
    .replace(/\{\{platform\}\}/g, platform)
    .replace(/\{\{fullName\}\}/g, lead.fullName || lead.email || "Lead")
    .replace(/\{\{companyName\}\}/g, lead.companyName || "")
    .replace(/\{\{crm\}\}/g, contract.crm.toUpperCase());
}

/**
 * Compiles structured Spanish CRM Note content in html, markdown, or text format.
 */
export function compileCrmNoteBody(
  lead: StagedLead,
  contract: CrmSchemaContract,
  format: "html" | "markdown" | "text"
): string {
  const sections = buildNoteSections(lead, contract);
  const title = renderNoteTitle(lead, contract);

  if (format === "html") {
    const parts: string[] = [`<h3>${escapeHtml(title)}</h3>`];
    for (const sec of sections) {
      parts.push(`<h4>${escapeHtml(sec.title)}</h4>`);
      for (const p of sec.paragraphs) {
        parts.push(`<p>${escapeHtml(p)}</p>`);
      }
      if (sec.bullets.length > 0) {
        const items = sec.bullets
          .map((b) => `<li>${escapeHtml(b)}</li>`)
          .join("");
        parts.push(`<ul>${items}</ul>`);
      }
    }
    return parts.join("\n");
  }

  if (format === "markdown") {
    const parts: string[] = [`# ${title}`];
    for (const sec of sections) {
      parts.push(`\n## ${sec.title}`);
      for (const p of sec.paragraphs) {
        parts.push(p);
      }
      if (sec.bullets.length > 0) {
        for (const b of sec.bullets) {
          parts.push(`- ${b}`);
        }
      }
    }
    return parts.join("\n");
  }

  // Plain text
  const parts: string[] = [title];
  for (const sec of sections) {
    parts.push(`\n${sec.title.toUpperCase()}:`);
    for (const p of sec.paragraphs) {
      parts.push(p);
    }
    for (const b of sec.bullets) {
      parts.push(`- ${b}`);
    }
  }
  return parts.join("\n");
}

function getNoteFormatForCrm(crm: CrmTarget): "html" | "markdown" | "text" {
  switch (crm) {
    case "attio":
      return "markdown";
    case "zoho":
      return "text";
    case "hubspot":
    case "salesforce":
    case "pipedrive":
    default:
      return "html";
  }
}

function buildAttioValuesPayload(
  lead: StagedLead,
  mappedFields: Record<string, unknown>
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  if (mappedFields.email_addresses) {
    values.email_addresses = [{ email_address: mappedFields.email_addresses }];
  }
  if (mappedFields.first_name || mappedFields.last_name || mappedFields.full_name) {
    values.name = [
      {
        first_name: mappedFields.first_name ?? lead.firstName,
        last_name: mappedFields.last_name ?? lead.lastName,
        full_name: mappedFields.full_name ?? lead.fullName,
      },
    ];
  }
  if (mappedFields.job_title) {
    values.job_title = [{ value: mappedFields.job_title }];
  }
  if (mappedFields.phone_numbers) {
    values.phone_numbers = [{ original_phone_number: mappedFields.phone_numbers }];
  }
  if (mappedFields.linkedin) {
    values.linkedin = [{ value: mappedFields.linkedin }];
  }
  if (mappedFields.company_domain) {
    values.company_domain = [{ domain: mappedFields.company_domain }];
  }

  // Pass through any additional custom mapped attributes
  const standardKeys = new Set([
    "email_addresses",
    "first_name",
    "last_name",
    "full_name",
    "job_title",
    "phone_numbers",
    "linkedin",
    "company_domain",
  ]);
  for (const [k, v] of Object.entries(mappedFields)) {
    if (!standardKeys.has(k)) {
      values[k] = [{ value: v }];
    }
  }
  return values;
}

function buildPipedrivePersonPayload(
  mappedFields: Record<string, unknown>
): Record<string, unknown> {
  const payload: Record<string, unknown> = { ...mappedFields };
  if (typeof mappedFields.email === "string") {
    payload.email = [
      { value: mappedFields.email, primary: true, label: "work" },
    ];
  }
  if (typeof mappedFields.phone === "string") {
    payload.phone = [
      { value: mappedFields.phone, primary: true, label: "work" },
    ];
  }
  return payload;
}

/**
 * Builds the full multi-step CrmSyncBundle (validated mappedFields, compiled CRM Note,
 * and official multi-step HTTP requests) for HubSpot, Salesforce, Pipedrive, Attio, or Zoho.
 */
export function buildCrmSyncBundle(
  lead: StagedLead,
  contract: CrmSchemaContract
): CrmSyncBundle {
  const { mappedFields, missingRequired, invalidPicklists } =
    parameterizeLeadForCrm(lead, contract);

  const schemaWarnings: string[] = [];
  if (missingRequired.length > 0) {
    schemaWarnings.push(
      `Campos requeridos faltantes: ${missingRequired.join(", ")}`
    );
  }
  if (invalidPicklists.length > 0) {
    schemaWarnings.push(
      `Valores fuera de catálogo (picklist): ${invalidPicklists.join("; ")}`
    );
  }

  const noteTitle = renderNoteTitle(lead, contract);
  const noteFormat = getNoteFormatForCrm(contract.crm);
  const noteBody = contract.noteConfig.enabled
    ? compileCrmNoteBody(lead, contract, noteFormat)
    : "";

  const requests: CrmApiRequestStep[] = [];
  const nowIso = new Date().toISOString();

  if (contract.crm === "hubspot") {
    requests.push({
      step: 1,
      label: "Crear contacto en HubSpot CRM v3",
      method: "POST",
      endpoint: "https://api.hubapi.com/crm/v3/objects/contacts",
      headers: {
        Authorization: "Bearer <HUBSPOT_ACCESS_TOKEN>",
        "Content-Type": "application/json",
      },
      body: {
        properties: mappedFields,
      },
    });
    if (contract.noteConfig.enabled) {
      requests.push({
        step: 2,
        label: "Crear y asociar Nota IA al contacto (associationTypeId: 202)",
        method: "POST",
        endpoint: "https://api.hubapi.com/crm/v3/objects/notes",
        headers: {
          Authorization: "Bearer <HUBSPOT_ACCESS_TOKEN>",
          "Content-Type": "application/json",
        },
        body: {
          properties: {
            hs_timestamp: nowIso,
            hs_note_body: noteBody,
          },
          associations: [
            {
              to: { id: "{{contactId}}" },
              types: [
                {
                  associationCategory: "HUBSPOT_DEFINED",
                  associationTypeId: 202,
                },
              ],
            },
          ],
        },
      });
    }
  } else if (contract.crm === "salesforce") {
    requests.push({
      step: 1,
      label: "Crear Lead en Salesforce REST API v61.0",
      method: "POST",
      endpoint: "/services/data/v61.0/sobjects/Lead",
      headers: {
        Authorization: "Bearer <SALESFORCE_ACCESS_TOKEN>",
        "Content-Type": "application/json",
      },
      body: mappedFields,
    });
    if (contract.noteConfig.enabled) {
      const base64Content = Buffer.from(noteBody, "utf8").toString("base64");
      requests.push({
        step: 2,
        label: "Crear ContentNote HTML en Base64",
        method: "POST",
        endpoint: "/services/data/v61.0/sobjects/ContentNote",
        headers: {
          Authorization: "Bearer <SALESFORCE_ACCESS_TOKEN>",
          "Content-Type": "application/json",
        },
        body: {
          Title: noteTitle,
          Content: base64Content,
        },
      });
      requests.push({
        step: 3,
        label: "Vincular ContentNote al Lead mediante ContentDocumentLink",
        method: "POST",
        endpoint: "/services/data/v61.0/sobjects/ContentDocumentLink",
        headers: {
          Authorization: "Bearer <SALESFORCE_ACCESS_TOKEN>",
          "Content-Type": "application/json",
        },
        body: {
          ContentDocumentId: "{{contentNoteId}}",
          LinkedEntityId: "{{leadId}}",
          ShareType: "V",
          Visibility: "AllUsers",
        },
      });
    }
  } else if (contract.crm === "pipedrive") {
    requests.push({
      step: 1,
      label: "Crear Persona en Pipedrive v1",
      method: "POST",
      endpoint: "https://api.pipedrive.com/v1/persons",
      headers: {
        "x-api-token": "<PIPEDRIVE_API_TOKEN>",
        "Content-Type": "application/json",
      },
      body: buildPipedrivePersonPayload(mappedFields),
    });
    if (contract.noteConfig.enabled) {
      requests.push({
        step: 2,
        label: "Adjuntar Nota HTML fijada a la Persona",
        method: "POST",
        endpoint: "https://api.pipedrive.com/v1/notes",
        headers: {
          "x-api-token": "<PIPEDRIVE_API_TOKEN>",
          "Content-Type": "application/json",
        },
        body: {
          content: noteBody,
          person_id: "{{personId}}",
          pinned_to_person_flag: 1,
        },
      });
    }
  } else if (contract.crm === "attio") {
    requests.push({
      step: 1,
      label: "Crear registro de Persona en Attio v2",
      method: "POST",
      endpoint: "https://api.attio.com/v2/objects/people/records",
      headers: {
        Authorization: "Bearer <ATTIO_API_KEY>",
        "Content-Type": "application/json",
      },
      body: {
        data: {
          values: buildAttioValuesPayload(lead, mappedFields),
        },
      },
    });
    if (contract.noteConfig.enabled) {
      requests.push({
        step: 2,
        label: "Crear Nota Markdown en Attio v2",
        method: "POST",
        endpoint: "https://api.attio.com/v2/notes",
        headers: {
          Authorization: "Bearer <ATTIO_API_KEY>",
          "Content-Type": "application/json",
        },
        body: {
          data: {
            parent_object: "people",
            parent_record_id: "{{recordId}}",
            title: noteTitle,
            format: "markdown",
            content: noteBody,
          },
        },
      });
    }
  } else if (contract.crm === "zoho") {
    requests.push({
      step: 1,
      label: "Crear Lead en Zoho CRM v6",
      method: "POST",
      endpoint: "https://www.zohoapis.com/crm/v6/Leads",
      headers: {
        Authorization: "Zoho-oauthtoken <ZOHO_ACCESS_TOKEN>",
        "Content-Type": "application/json",
      },
      body: {
        data: [mappedFields],
      },
    });
    if (contract.noteConfig.enabled) {
      requests.push({
        step: 2,
        label: "Crear Nota de texto en el Lead de Zoho CRM v6",
        method: "POST",
        endpoint: "https://www.zohoapis.com/crm/v6/Leads/{{leadId}}/Notes",
        headers: {
          Authorization: "Zoho-oauthtoken <ZOHO_ACCESS_TOKEN>",
          "Content-Type": "application/json",
        },
        body: {
          data: [
            {
              Note_Title: noteTitle,
              Note_Content: noteBody,
              Parent_Id: "{{leadId}}",
              se_module: "Leads",
            },
          ],
        },
      });
    }
  }

  return {
    crm: contract.crm,
    mappedFields,
    noteTitle,
    noteFormat,
    noteBody,
    requests,
    schemaWarnings,
  };
}
