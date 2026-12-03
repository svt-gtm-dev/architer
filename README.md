# Architer v2

**Plataforma de Data Governance AI-Native previa al CRM para GTM Engineers, RevOps y SDRs.**

Architer actúa como capa de *staging*, normalización y control de calidad antes de **HubSpot**, **Salesforce**, **Pipedrive**, **Attio** y **Zoho CRM**. Evita la proliferación de propiedades basura en el CRM, protege los datos verificados por humanos (`lockedByHuman`), bloquea clientes/competidores/bounces en un firewall de supresión y separa el **esquema canónico del CRM** de la **inteligencia IA de prospección** (investigación, icebreakers y señales de compra), que se adjunta como Nota nativa oficial del CRM destino.

---

## Capacidades principales

1. **Normalización, deduplicación canónica y linaje por campo**
   - Normaliza `email_canonical`, `company_domain`, `normalized_title`, `seniority` y `department`.
   - Protege campos verificados manualmente (`lockedByHuman`) mediante políticas por campo (`protect_human_verified`, `never_overwrite_blank`, `highest_confidence`, `source_priority`) y registra bloqueos en el ledger inmutable `audit_logs`.
2. **Memoria negativa y frescura temporal**
   - `enrichment_attempts` evita gastar créditos repetidos ante consultas `not_found` recientes (`skipped_cached`).
   - Evalúa `last_verified_at` frente a umbrales configurables (`fresh`, `aging`, `stale`).
3. **Gates de promoción y firewall de supresión**
   - Evalúa reglas deterministas (`require_verified_email`, `block_catch_all_emails`, `min_phone_score`, `min_confidence_score`, `require_normalized_title`, `max_freshness_days`, `block_suppressed_domains`) antes de habilitar `crm_ready`.
   - Bloquea `existing_customer`, `opt_out`, `competitor` y `hard_bounce` antes de cualquier sincronización o secuencia outbound.
4. **Cero proliferación de propiedades CRM (Esquema estricto + Notas IA)**
   - Solo los campos autorizados en `CrmSchemaContract` viajan como propiedades del Contact/Lead/Person.
   - Todo el contexto IA (`AiProspectingContext`) se renderiza en una Nota oficial del CRM destino.

---

## 14 Conectores de Prospección

Architer normaliza webhooks y payloads de **14 plataformas** sin perder señales de compra, icebreakers, stack tecnológico ni investigación IA (almacenados en `staged_leads.ai_context` + `source_platform`):

| Categoría | Conectores soportados (`platform` ID) | Contexto IA preservado |
| --- | --- | --- |
| **Enriquecimiento & Agentes IA** (`enrichment_ai`) | **Clay** (`clay`), **Enigma** (`enigma`), **Cargo** (`cargo`), **Persana AI** (`persana`) | `aiResearchSummary`, `aiIcebreaker`, `enigmaSignals` (KYB, volumen transaccional, crecimiento YoY), `buyingSignals`, `painPoints`, `techStack`, `recommendedAngle` |
| **Bases de datos B2B** (`b2b_database`) | **Apollo.io** (`apollo`), **Lusha** (`lusha`) | `techStack`, `painPoints`, `intentScore`, `buyingSignals`, teléfonos directos verificados |
| **Outbound IA y Multicanal** (`outbound_ai`) | **Lemlist** (`lemlist`), **Instantly** (`instantly`), **Smartlead** (`smartlead`), **Amplemarket** (`amplemarket`), **HeyReach** (`heyreach`) | `aiIcebreaker`, `aiResearchSummary`, `recommendedAngle`, `painPoints`, `buyingSignals`, contexto de campaña |
| **Señales de compra** (`buying_signals`) | **Common Room** (`common_room`), **Trigify** (`trigify`), **RB2B** (`rb2b`) | `buyingSignals`, `intentScore`, `aiResearchSummary`, `aiIcebreaker`, interacciones sociales y visitas web |

Cualquier clave adicional no mapeada se conserva en `aiContext.rawExtraFields` para incluirse opcionalmente en la Nota IA del CRM.

---

## Parametrización de Esquema CRM + Notas IA oficiales

Cada promoción genera un `CrmSyncBundle` validado contra `GovernanceRuleConfig.crmSchemaContract` (`fieldMappings` + `noteConfig`) con las peticiones HTTP ordenadas (`requests[]`) para el CRM activo:

| CRM | Objeto destino | API oficial de Nota IA | Formato | Mecanismo de vinculación |
| --- | --- | --- | --- | --- |
| **HubSpot** | `POST /crm/v3/objects/contacts` | `POST /crm/v3/objects/notes` | `html` | Asociación inline `HUBSPOT_DEFINED` con `associationTypeId: 202` |
| **Salesforce** | `POST /services/data/v60.0/sobjects/Lead` | `ContentNote` + `ContentDocumentLink` | `html` (UTF-8 Base64) | `ContentDocumentLink` (`ContentDocumentId` → `LinkedEntityId`, `ShareType: "V"`) |
| **Pipedrive** | `POST /v1/persons` | `POST /v1/notes` | `html` | Campo `person_id` en el payload de la nota |
| **Attio** | `POST /v2/objects/people/records` | `POST /v2/notes` | `markdown` | `parent_object: "people"` y `parent_record_id` |
| **Zoho CRM** | `POST /crm/v6/Leads/upsert` | `POST /crm/v6/Leads/{id}/Notes` | `text` | Ruta `/crm/v6/Leads/{id}/Notes` sobre el Lead creado |

Consulta la especificación completa de payloads, headers y contratos en [docs/crm-notes-api.md](docs/crm-notes-api.md).

---

## CLI AI-Native (`bin/architer.mjs`)

Architer incluye un CLI nativo (`bin/architer.mjs`, ejecutable vía `npx architer` o `node ./bin/architer.mjs`) compatible con **Claude Code**, **OpenAI Codex** y **Antigravity**. Soporta `--json` para salidas deterministas legibles por agentes y `--url <url>` para apuntar a entornos locales o desplegados.

```bash
# Configurar instrucciones nativas para tu agente IA
node ./bin/architer.mjs agent-setup --target claude-code   # Genera reglas para CLAUDE.md
node ./bin/architer.mjs agent-setup --target codex         # Genera reglas para AGENTS.md
node ./bin/architer.mjs agent-setup --target antigravity   # Genera skill SKILL.md

# Inspección del workspace, conectores y contrato CRM
node ./bin/architer.mjs status --json
node ./bin/architer.mjs sources --json
node ./bin/architer.mjs schema show --json
node ./bin/architer.mjs schema set --crm salesforce --json

# Operación sobre leads, ingesta dry-run, gates y promoción CRM
node ./bin/architer.mjs leads list --status crm_ready --json
node ./bin/architer.mjs leads get <leadId> --crm hubspot --json
node ./bin/architer.mjs ingest --source clay --file ./payload.json --dry-run --json
node ./bin/architer.mjs gates eval --json
node ./bin/architer.mjs promote <leadId> --crm hubspot --dry-run --json
```

Variables de entorno del CLI:
- `ARCHITER_API_URL`: URL base de la instancia (por defecto `http://localhost:3000`).
- `ARCHITER_API_KEY` (o `ARCHITER_INGEST_API_KEY`): clave opcional enviada en el header `x-architer-key`.
- `VERCEL_BYPASS_TOKEN`: token opcional para `x-vercel-protection-bypass`.

Consulta la guía completa de comandos y flujos para agentes en [docs/cli-and-agents.md](docs/cli-and-agents.md).

---

## Estructura UI minimalista en español

La interfaz web en Next.js se organiza en cuatro vistas principales:

- `/` — **Resumen**: KPIs del pipeline de gobernanza, embudo por estado y modo de almacenamiento (`supabase` o `demo`).
- `/leads` — **Leads**: tabla de staging y cuarentena con cajón de detalle, linaje por campo (`lockedByHuman`), `aiContext`, vista previa de `CrmSyncBundle` y promoción CRM.
- `/conectores` — **Conectores y CLI**: catálogo interactivo de los 14 conectores de prospección, simulador de ingesta (`dry-run` / live) y generador de configuración para Claude Code, Codex y Antigravity.
- `/gobernanza` — **Gobernanza y CRM**: parametrización del `CrmSchemaContract` (mapeo de campos, valores permitidos y opciones de Notas IA), reglas de gates, matriz de sobrescritura y firewall de supresión.

---

## Desarrollo local y Supabase

Architer funciona de inmediato en **modo demo** con datos en memoria o conectado a **Supabase Postgres** con RLS habilitado.

```bash
# 1. Instalar dependencias
npm install

# 2. Ejecutar suite de pruebas (Vitest)
npm test

# 3. Verificación de tipos, lint y build de producción
npx tsc --noEmit
npm run lint
npm run build

# 4. Iniciar servidor de desarrollo (http://localhost:3000)
npm run dev
```

### Configuración con Supabase

1. Copia `.env.example` a `.env.local` y completa tus credenciales (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ARCHITER_INGEST_API_KEY`).
2. Ejecuta las migraciones y el seed idempotente en tu proyecto Supabase:
   - `supabase/migrations/0001_architer_schema.sql`
   - `supabase/migrations/0002_ai_governance_crm_schema.sql`
   - `supabase/seed.sql`

---

## Documentación adicional

- [docs/crm-notes-api.md](docs/crm-notes-api.md) — Especificación oficial de APIs CRM, Notas IA y catálogo de conectores.
- [docs/cli-and-agents.md](docs/cli-and-agents.md) — Integración del CLI con Claude Code, OpenAI Codex y Antigravity.
- [docs/architecture.md](docs/architecture.md) — Arquitectura técnica del motor de gobernanza.
- [docs/linkedin-validation.md](docs/linkedin-validation.md) — Validación de problemas reales con GTM Engineers, RevOps y SDRs.
