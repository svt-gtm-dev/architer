# Architer CRM Notes API & 14 Prospecting Platforms Contract

Architer separates **canonical CRM schema fields** from **high-context AI prospecting intelligence**. Instead of creating dozens of vendor-specific custom properties in your CRM (`clay_research_v2`, `enigma_card_vol`, `trigify_post_text`), Architer enforces a strict `CrmSchemaContract` for contact/lead properties and attaches rich AI research, icebreakers, buying signals, pain points, tech stack, and field provenance as a native **CRM Note** via each CRM's official REST API.

---

## 1. Canonical CRM Sync Contract (`CrmSyncBundle`)

Every CRM promotion evaluates `GovernanceRuleConfig.crmSchemaContract` (`CrmSchemaContract`) and produces a `CrmSyncBundle`:

| Field | Type | Description |
| --- | --- | --- |
| `crm` | `"hubspot" \| "salesforce" \| "pipedrive" \| "attio" \| "zoho"` | Target CRM system. |
| `mappedFields` | `Record<string, unknown>` | Strict property payload validated against `fieldMappings` (`required`, `defaultValue`, `allowedValues`). |
| `noteTitle` | `string` | Rendered from `CrmNoteConfig.titleTemplate`. |
| `noteFormat` | `"html" \| "markdown" \| "text"` | Native note body format expected by the target CRM API. |
| `noteBody` | `string` | Structured note body assembled according to `CrmNoteConfig` flags (`includeAiSummary`, `includeIcebreaker`, `includeSignals`, `includeTechStack`, `includeProvenance`, `includeRawExtraFields`). |
| `requests` | `CrmApiRequestStep[]` | Ordered HTTP execution plan (`POST` / `PATCH`) to upsert the Contact/Lead and create/link the Note. |
| `schemaWarnings` | `string[]` | Non-blocking or pre-flight contract warnings (missing required mapped fields, disallowed enum values, or fallback defaults). |

---

## 2. Official CRM Contact/Lead + Note API Specifications

### 2.1 HubSpot CRM v3 (`hubspot`)

HubSpot uses **CRM Objects v3** with HTML-formatted `hs_note_body` and inline v3 associations linking the Note to a Contact (`associationTypeId: 202`).

- **Step 1 — Upsert / Create Contact**
  - **Method & Endpoint:** `POST https://api.hubapi.com/crm/v3/objects/contacts` (or `PATCH https://api.hubapi.com/crm/v3/objects/contacts/{contactId}`)
  - **Headers:** `Authorization: Bearer <HUBSPOT_ACCESS_TOKEN>`, `Content-Type: application/json`
  - **Payload:**
    ```json
    {
      "properties": {
        "email": "elena.rostova@lattice.com",
        "firstname": "Elena",
        "lastname": "Rostova",
        "phone": "+1-415-890-4412",
        "jobtitle": "VP Revenue Operations",
        "company": "Lattice",
        "hs_lead_status": "OPEN"
      }
    }
    ```
- **Step 2 — Create & Associate Note (`associationTypeId: 202`)**
  - **Method & Endpoint:** `POST https://api.hubapi.com/crm/v3/objects/notes`
  - **Note Format:** `html`
  - **Payload:**
    ```json
    {
      "properties": {
        "hs_timestamp": "2026-12-03T05:00:00.000Z",
        "hs_note_body": "<h3>[Architer AI Context] Clay — Elena Rostova</h3><p><strong>Resumen IA:</strong> ...</p><ul><li>...</li></ul>"
      },
      "associations": [
        {
          "to": { "id": "<hubspot_contact_id>" },
          "types": [
            {
              "associationCategory": "HUBSPOT_DEFINED",
              "associationTypeId": 202
            }
          ]
        }
      ]
    }
    ```
  - **Association Reference:** `HUBSPOT_DEFINED` `associationTypeId: 202` is the official HubSpot v3 engagement association type for **Note -> Contact**.

---

### 2.2 Salesforce REST API (`salesforce`)

Salesforce Lightning Enhanced Notes use a two-step pattern: create a **`ContentNote`** with **Base64-encoded UTF-8 HTML** in `Content`, then link the resulting `ContentDocumentId` to the `Lead` (or `Contact`) via **`ContentDocumentLink`**.

- **Step 1 — Create / Upsert Lead**
  - **Method & Endpoint:** `POST https://yourInstance.salesforce.com/services/data/v60.0/sobjects/Lead` (or `PATCH .../sobjects/Lead/Email/{email}`)
  - **Headers:** `Authorization: Bearer <SALESFORCE_ACCESS_TOKEN>`, `Content-Type: application/json`
  - **Payload:**
    ```json
    {
      "Email": "henrik.lindqvist@nordicfin.eu",
      "FirstName": "Henrik",
      "LastName": "Lindqvist",
      "Phone": "+46-70-812-3391",
      "Title": "Director Sales Operations",
      "Company": "NordicFin",
      "LeadSource": "Architer Staging DB"
    }
    ```
- **Step 2 — Create `ContentNote` (Base64 Content)**
  - **Method & Endpoint:** `POST https://yourInstance.salesforce.com/services/data/v60.0/sobjects/ContentNote`
  - **Note Format:** `html` (UTF-8 HTML encoded as Base64 in `Content`)
  - **Payload:**
    ```json
    {
      "Title": "[Architer AI Context] Enigma — Henrik Lindqvist",
      "Content": "PHA+PHN0cm9uZz5SZXN1bWVuIElBOjwvc3Ryb25nPiBOb3JkaWNGaW4gYW1wbGnDsyBzdSBlcXVpcG8gU0RSIGVuIEVNRUEuLi48L3A+"
    }
    ```
- **Step 3 — Link Note via `ContentDocumentLink`**
  - **Method & Endpoint:** `POST https://yourInstance.salesforce.com/services/data/v60.0/sobjects/ContentDocumentLink`
  - **Payload:**
    ```json
    {
      "ContentDocumentId": "<content_note_id>",
      "LinkedEntityId": "<salesforce_lead_id>",
      "ShareType": "V",
      "Visibility": "AllUsers"
    }
    ```
  - **Reference:** `ShareType: "V"` grants Viewer permission to users who can view the `LinkedEntityId` record; `ContentNote.Content` must be valid Base64-encoded HTML (escaped `&`, `<`, `>` entities inside paragraphs if untrusted text).

---

### 2.3 Pipedrive REST API v1 (`pipedrive`)

Pipedrive attaches HTML/text notes directly to a `person_id` (and optionally `org_id` or `deal_id`) in a single call to `/v1/notes`.

- **Step 1 — Create / Update Person**
  - **Method & Endpoint:** `POST https://api.pipedrive.com/v1/persons` (or `PUT /v1/persons/{id}`)
  - **Headers:** `x-api-token: <PIPEDRIVE_API_TOKEN>`, `Content-Type: application/json`
  - **Payload:**
    ```json
    {
      "name": "Trevor Kowalski",
      "email": [{ "value": "tkowalski@freightloom.com", "primary": true, "label": "work" }],
      "phone": [{ "value": "+1-312-555-0140", "primary": true, "label": "work" }]
    }
    ```
- **Step 2 — Create Note on Person**
  - **Method & Endpoint:** `POST https://api.pipedrive.com/v1/notes`
  - **Note Format:** `html`
  - **Payload:**
    ```json
    {
      "content": "<b>[Architer AI Context] Trigify</b><br><p>Resumen IA: ...</p>",
      "person_id": 1042,
      "pinned_to_person_flag": 1
    }
    ```

---

### 2.4 Attio REST API v2 (`attio`)

Attio natively supports **Markdown** notes on any parent object (`people` or `companies`) via `POST /v2/notes`.

- **Step 1 — Assert / Upsert Person**
  - **Method & Endpoint:** `POST https://api.attio.com/v2/objects/people/records` (or `PUT /v2/objects/people/records?matching_attribute=email_addresses`)
  - **Headers:** `Authorization: Bearer <ATTIO_API_KEY>`, `Content-Type: application/json`
  - **Payload:**
    ```json
    {
      "data": {
        "values": {
          "email_addresses": [{ "email_address": "sofia.bauer@kinetixdata.de" }],
          "name": [{ "first_name": "Sofia", "last_name": "Bauer", "full_name": "Sofia Bauer" }],
          "job_title": [{ "value": "VP Data & Analytics" }]
        }
      }
    }
    ```
- **Step 2 — Create Markdown Note**
  - **Method & Endpoint:** `POST https://api.attio.com/v2/notes`
  - **Note Format:** `markdown`
  - **Payload:**
    ```json
    {
      "data": {
        "parent_object": "people",
        "parent_record_id": "<attio_person_record_id>",
        "title": "[Architer AI Context] Apollo — Sofia Bauer",
        "format": "markdown",
        "content": "## Resumen IA\nKinetixData incorporó Snowflake y dbt...\n\n### Señales de compra\n- Adopción tecnográfica reciente"
      }
    }
    ```

---

### 2.5 Zoho CRM REST API v6 (`zoho`)

Zoho CRM v6 uses `/crm/v6/Leads/upsert` for deduplicated lead creation and `/crm/v6/Leads/{id}/Notes` for attaching structured plain-text notes.

- **Step 1 — Upsert Lead**
  - **Method & Endpoint:** `POST https://www.zohoapis.com/crm/v6/Leads/upsert`
  - **Headers:** `Authorization: Zoho-oauthtoken <ZOHO_ACCESS_TOKEN>`, `Content-Type: application/json`
  - **Payload:**
    ```json
    {
      "data": [
        {
          "Email": "jvance@stackwarden.dev",
          "First_Name": "Jordan",
          "Last_Name": "Vance",
          "Phone": "+1-650-412-9908",
          "Designation": "Head of Growth Engineering",
          "Company": "StackWarden",
          "Lead_Source": "Architer Staging DB"
        }
      ],
      "duplicate_check_fields": ["Email"]
    }
    ```
- **Step 2 — Create Note on Lead**
  - **Method & Endpoint:** `POST https://www.zohoapis.com/crm/v6/Leads/{zoho_lead_id}/Notes`
  - **Note Format:** `text`
  - **Payload:**
    ```json
    {
      "data": [
        {
          "Note_Title": "[Architer AI Context] Common Room — Jordan Vance",
          "Note_Content": "Resumen IA: Tras cerrar su Serie B de $28M...\nIcebreaker: ...\nSenales de compra:\n- Ronda Serie B reciente de $28M"
        }
      ]
    }
    ```

---

## 3. Summary Comparison of CRM Note Contracts

| CRM | Target Endpoint (Record) | Note Endpoint | `noteFormat` | Linking Mechanism |
| --- | --- | --- | --- | --- |
| **HubSpot** | `POST /crm/v3/objects/contacts` | `POST /crm/v3/objects/notes` | `html` | `associations[].types[].associationTypeId = 202` (`HUBSPOT_DEFINED`) |
| **Salesforce** | `POST /services/data/v60.0/sobjects/Lead` | `POST .../sobjects/ContentNote` + `.../ContentDocumentLink` | `html` (Base64) | `ContentDocumentLink` (`ContentDocumentId` -> `LinkedEntityId`, `ShareType: "V"`) |
| **Pipedrive** | `POST /v1/persons` | `POST /v1/notes` | `html` | `person_id` in note payload |
| **Attio** | `POST /v2/objects/people/records` | `POST /v2/notes` | `markdown` | `parent_object: "people"`, `parent_record_id` |
| **Zoho CRM** | `POST /crm/v6/Leads/upsert` | `POST /crm/v6/Leads/{id}/Notes` | `text` | Path parameter `/Leads/{id}/Notes` |

---

## 4. The 14 Supported Prospecting Platforms

Architer normalizes webhooks and API exports from **14 prospecting platforms** across 4 `ProspectingCategory` groups (`enrichment_ai`, `b2b_database`, `outbound_ai`, `buying_signals`). Non-canonical AI outputs are mapped into `AiProspectingContext` (`staged_leads.ai_context`) and `source_platform`, preserving `rawExtraFields` for CRM Note rendering.

| # | Platform ID | Name | Category (`ProspectingCategory`) | Primary AI / Signal Fields | Typical Incoming Payload Keys |
| --- | --- | --- | --- | --- | --- |
| 1 | `clay` | **Clay** | `enrichment_ai` | `aiResearchSummary`, `aiIcebreaker`, `techStack`, `recommendedAngle` | `claygent_summary`, `icebreaker`, `waterfall_email`, `company_tech_stack`, `signal_reason` |
| 2 | `enigma` | **Enigma** | `enrichment_ai` | `enigmaSignals` (`monthly_card_volume_usd`, `yoy_revenue_growth_pct`, `operating_locations`, `kyb_verification_tier`), `aiResearchSummary` | `enigma_id`, `card_volume_monthly`, `revenue_growth_yoy`, `locations_count`, `kyb_status` |
| 3 | `fullenrich` | **FullEnrich** | `enrichment_ai` | `aiResearchSummary`, `buyingSignals` | `contact.emails`, `contact.phones`, `waterfall_provider`, `enrichment_confidence` |
| 4 | `prospeo` | **Prospeo** | `enrichment_ai` | `aiResearchSummary`, `techStack` | `email.status`, `email.email`, `person.job_title`, `company.domain`, `smtp_verified` |
| 5 | `apollo` | **Apollo.io** | `b2b_database` | `techStack`, `painPoints`, `intentScore` | `person.email`, `person.title`, `organization.primary_domain`, `technologies`, `intent_strength` |
| 6 | `zoominfo` | **ZoomInfo** | `b2b_database` | `buyingSignals`, `techStack`, `intentScore` | `contactEmail`, `directPhone`, `jobTitle`, `companyDomain`, `intentTopics`, `scoops` |
| 7 | `cognism` | **Cognism** | `b2b_database` | `aiResearchSummary`, `buyingSignals` | `email`, `mobilePhone` (`diamond_verified`), `role`, `accountDomain`, `hiringSignals` |
| 8 | `lusha` | **Lusha** | `b2b_database` | `painPoints`, `techStack` | `workEmail`, `directDial`, `seniority`, `department`, `companyTechnologies` |
| 9 | `lemlist` | **lemlist** | `outbound_ai` | `aiIcebreaker`, `recommendedAngle`, `painPoints` | `email`, `icebreaker`, `custom_variable_1`, `campaign_id`, `ai_personalization` |
| 10 | `instantly` | **Instantly.ai** | `outbound_ai` | `aiIcebreaker`, `recommendedAngle`, `intentScore` | `email`, `first_name`, `personalization`, `campaign_name`, `reply_sentiment` |
| 11 | `smartlead` | **Smartlead** | `outbound_ai` | `aiIcebreaker`, `painPoints`, `recommendedAngle` | `to_email`, `custom_fields`, `lead_category`, `ai_opener`, `unsubscribe_event` |
| 12 | `common_room` | **Common Room** | `buying_signals` | `buyingSignals`, `intentScore`, `aiResearchSummary` | `member.email`, `signals`, `activity_score`, `pricing_page_views`, `github_activity` |
| 13 | `trigify` | **Trigify** | `buying_signals` | `buyingSignals`, `aiIcebreaker`, `recommendedAngle` | `linkedin_url`, `post_interaction`, `event_attendee`, `keyword_match`, `engagement_type` |
| 14 | `rb2b` | **RB2B** | `buying_signals` | `buyingSignals`, `intentScore`, `aiResearchSummary` | `Business Email`, `LinkedIn URL`, `Captured URL`, `Seen At`, `Page Views` |

### How Platform Normalization Works on Ingest

1. **Identity & Canonical Fields:** Email (`email_canonical`), phone, job title (`normalized_title`, `seniority`, `department`), domain, and LinkedIn URL are normalized into `public.staged_leads`.
2. **AI Context Extraction:** Platform-specific AI summaries, icebreakers, buying signals, pain points, tech stack, intent scores, and Enigma business signals are mapped into `AiProspectingContext` (`staged_leads.ai_context`) with `source_platform` set to the platform ID.
3. **Zero Schema Bloat:** Any unrecognized keys in `rawPayload` are stored in `aiContext.rawExtraFields` and surfaced inside CRM Notes when `CrmNoteConfig.includeRawExtraFields` is enabled—never as unapproved CRM properties.
