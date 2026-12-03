-- Architer GTM Lead Staging & Governance DB Seed Data
-- File: supabase/seed.sql
-- Idempotent seed matching 0001_architer_schema.sql + 0002_ai_governance_crm_schema.sql

begin;

-- ---------------------------------------------------------------------------
-- 1. Workspace & Governance Rules
-- ---------------------------------------------------------------------------
insert into public.workspaces (id, name, slug, created_by)
values (
  '11111111-1111-4111-8111-111111111101',
  'Architer Demo GTM',
  'architer-demo-gtm',
  null
)
on conflict (id) do nothing;

insert into public.governance_rules (
  id,
  workspace_id,
  require_verified_email,
  block_catch_all_emails,
  min_phone_score,
  min_confidence_score,
  max_freshness_days,
  aging_threshold_days,
  block_suppressed_domains,
  require_normalized_title,
  target_crm,
  field_policies
)
values (
  '22222222-2222-4222-8222-222222222201',
  '11111111-1111-4111-8111-111111111101',
  true,
  true,
  60,
  75,
  90,
  45,
  true,
  true,
  'hubspot',
  '{
    "email": "highest_confidence",
    "phone": "protect_human_verified",
    "job_title": "protect_human_verified",
    "normalized_title": "source_priority",
    "company_name": "never_overwrite_blank",
    "linkedin_url": "never_overwrite_blank"
  }'::jsonb
)
on conflict (workspace_id) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Suppression Entries (Customer, Opt-Out, Competitor, Hard Bounce)
-- ---------------------------------------------------------------------------
insert into public.suppression_entries (id, workspace_id, match_type, match_value, reason, source)
values
  (
    '33333333-3333-4333-8333-333333333301',
    '11111111-1111-4111-8111-111111111101',
    'domain',
    'linearops.io',
    'existing_customer',
    'hubspot_active_accounts'
  ),
  (
    '33333333-3333-4333-8333-333333333302',
    '11111111-1111-4111-8111-111111111101',
    'domain',
    'claycompetitor.ai',
    'competitor',
    'revops_do_not_contact'
  ),
  (
    '33333333-3333-4333-8333-333333333303',
    '11111111-1111-4111-8111-111111111101',
    'email',
    'marcus.chen@latticegrid.com',
    'opt_out',
    'smartlead_unsubscribe'
  ),
  (
    '33333333-3333-4333-8333-333333333304',
    '11111111-1111-4111-8111-111111111101',
    'email',
    'bounced.exec@oldcorp.io',
    'hard_bounce',
    'instantly_bounce_webhook'
  ),
  (
    '33333333-3333-4333-8333-333333333305',
    '11111111-1111-4111-8111-111111111101',
    'domain',
    'acme-customer.io',
    'existing_customer',
    'hubspot_active_accounts'
  )
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 3. Staged Leads (Across crm_ready, promoted, quarantined, stale, suppressed, staged)
-- ---------------------------------------------------------------------------
insert into public.staged_leads (
  id,
  workspace_id,
  first_name,
  last_name,
  full_name,
  email,
  email_status,
  phone,
  phone_score,
  job_title,
  normalized_title,
  seniority,
  department,
  company_name,
  company_domain,
  linkedin_url,
  confidence_score,
  status,
  freshness_state,
  last_verified_at,
  gate_results,
  signal_reason,
  source_platform,
  ai_context,
  crm_target,
  promoted_at
)
values
  -- Lead 1: CRM Ready (Human-locked direct dial, verified email, fresh)
  (
    '44444444-4444-4444-8444-444444444401',
    '11111111-1111-4111-8111-111111111101',
    'Elena',
    'Rostova',
    'Elena Rostova',
    'elena.rostova@lattice.com',
    'verified',
    '+1-415-890-4412',
    96,
    'VP of Revenue Operations & GTM Systems',
    'VP Revenue Operations',
    'vp',
    'revenue_gtm',
    'Lattice',
    'lattice.com',
    'https://linkedin.com/in/elena-rostova-revops',
    94,
    'crm_ready',
    'fresh',
    now() - interval '6 days',
    '[
      {"ruleKey":"verified_email","label":"Verified Email","passed":true,"severity":"blocker","reason":"ZeroBounce + LeadMagic verified deliverable"},
      {"ruleKey":"catch_all_guard","label":"Catch-All Guard","passed":true,"severity":"blocker","reason":"Domain MX is non-catch-all"},
      {"ruleKey":"min_phone_score","label":"Phone Score >= 60","passed":true,"severity":"blocker","reason":"Human-verified direct dial (96/100)"},
      {"ruleKey":"min_confidence","label":"Confidence >= 75","passed":true,"severity":"blocker","reason":"Composite lead confidence 94/100"},
      {"ruleKey":"freshness_ttl","label":"Freshness <= 90d","passed":true,"severity":"blocker","reason":"Verified 6 days ago"},
      {"ruleKey":"suppression_check","label":"Suppression Guard","passed":true,"severity":"blocker","reason":"No customer or opt-out match"}
    ]'::jsonb,
    'Hiring 2 Senior GTM Engineers (Greenhouse signal)',
    'clay',
    '{
      "sourcePlatform": "clay",
      "aiResearchSummary": "Lattice está escalando su equipo de ingeniería GTM con dos vacantes activas para automatizar enriquecimiento en cascada y gobernanza antes de sincronizar con HubSpot.",
      "aiIcebreaker": "Vi en Greenhouse que están sumando 2 Senior GTM Engineers en Lattice; justo ahí suele aparecer la fricción entre waterfalls de Clay y campos verificados por SDRs.",
      "buyingSignals": [
        "2 vacantes activas de Senior GTM Engineer en Greenhouse",
        "Expansión de automatizaciones RevOps sobre HubSpot Enterprise",
        "Incremento de tráfico en flujos de inbound scoring"
      ],
      "painPoints": [
        "Sobrescritura de teléfonos directos verificados por SDRs",
        "Falta de memoria negativa para evitar re-consultar proveedores sin cobertura"
      ],
      "techStack": ["HubSpot", "Clay", "Snowflake", "LeadMagic", "Gong"],
      "intentScore": 94,
      "recommendedAngle": "Protección de campos bloqueados por humanos y staging previo antes de crear contactos en HubSpot.",
      "enigmaSignals": {
        "estimated_headcount_growth_yoy": 18,
        "gtm_open_roles": 4
      }
    }'::jsonb,
    null,
    null
  ),
  -- Lead 2: CRM Ready (High intent, fresh, ready for HubSpot promotion)
  (
    '44444444-4444-4444-8444-444444444402',
    '11111111-1111-4111-8111-111111111101',
    'Jordan',
    'Vance',
    'Jordan Vance',
    'jvance@stackwarden.dev',
    'verified',
    '+1-650-412-9908',
    84,
    'Head of Growth Engineering',
    'Head of Growth Engineering',
    'director',
    'engineering',
    'StackWarden',
    'stackwarden.dev',
    'https://linkedin.com/in/jordanvance-growth',
    89,
    'crm_ready',
    'fresh',
    now() - interval '12 days',
    '[
      {"ruleKey":"verified_email","label":"Verified Email","passed":true,"severity":"blocker","reason":"Prospeo SMTP verified"},
      {"ruleKey":"catch_all_guard","label":"Catch-All Guard","passed":true,"severity":"blocker","reason":"Not catch-all"},
      {"ruleKey":"min_phone_score","label":"Phone Score >= 60","passed":true,"severity":"blocker","reason":"Direct dial score 84/100"},
      {"ruleKey":"min_confidence","label":"Confidence >= 75","passed":true,"severity":"blocker","reason":"Composite score 89/100"},
      {"ruleKey":"freshness_ttl","label":"Freshness <= 90d","passed":true,"severity":"blocker","reason":"Verified 12 days ago"},
      {"ruleKey":"suppression_check","label":"Suppression Guard","passed":true,"severity":"blocker","reason":"Clean domain"}
    ]'::jsonb,
    'Series B announced ($28M) + Clay job mention',
    'common_room',
    '{
      "sourcePlatform": "common_room",
      "aiResearchSummary": "Tras cerrar su Serie B de $28M, StackWarden centraliza señales de producto y comunidad en Common Room para alimentar su máquina outbound dirigida a líderes de ingeniería.",
      "aiIcebreaker": "Felicidades por la Serie B de $28M en StackWarden; notamos cómo están conectando señales de comunidad con flujos outbound técnicos.",
      "buyingSignals": [
        "Ronda Serie B reciente de $28M",
        "Actividad de miembros del equipo en repositorios GitHub y comunidad RevOps",
        "Mención explícita de Clay en descripción de vacante de Growth"
      ],
      "painPoints": [
        "Ruido de cuentas con señales PLG que aún no cumplen umbrales de confianza",
        "Normalización inconsistente de títulos técnicos hacia buyer personas"
      ],
      "techStack": ["Common Room", "HubSpot", "FullEnrich", "Segment", "PostHog"],
      "intentScore": 89,
      "recommendedAngle": "Convertir señales de comunidad y producto en registros gobernados con contexto IA adjunto en notas del CRM."
    }'::jsonb,
    null,
    null
  ),
  -- Lead 3: Promoted to HubSpot (Human-locked dial protected from overwrite)
  (
    '44444444-4444-4444-8444-444444444403',
    '11111111-1111-4111-8111-111111111101',
    'Priya',
    'Natarajan',
    'Priya Natarajan',
    'priya@quorumcloud.com',
    'verified',
    '+1-212-555-0184',
    98,
    'Chief Revenue Officer',
    'Chief Revenue Officer',
    'c_level',
    'executive',
    'QuorumCloud',
    'quorumcloud.com',
    'https://linkedin.com/in/priya-natarajan-cro',
    97,
    'promoted',
    'fresh',
    now() - interval '4 days',
    '[
      {"ruleKey":"verified_email","label":"Verified Email","passed":true,"severity":"blocker","reason":"Verified corporate email"},
      {"ruleKey":"catch_all_guard","label":"Catch-All Guard","passed":true,"severity":"blocker","reason":"Non-catch-all"},
      {"ruleKey":"min_phone_score","label":"Phone Score >= 60","passed":true,"severity":"blocker","reason":"SDR-verified direct mobile (98/100)"},
      {"ruleKey":"min_confidence","label":"Confidence >= 75","passed":true,"severity":"blocker","reason":"Composite score 97/100"},
      {"ruleKey":"freshness_ttl","label":"Freshness <= 90d","passed":true,"severity":"blocker","reason":"Verified 4 days ago"},
      {"ruleKey":"suppression_check","label":"Suppression Guard","passed":true,"severity":"blocker","reason":"Clean domain"}
    ]'::jsonb,
    'Replaced VP Sales; evaluating outbound stack',
    'lemlist',
    '{
      "sourcePlatform": "lemlist",
      "aiResearchSummary": "QuorumCloud renovó liderazgo comercial y evalúa consolidar secuencias multicanal en lemlist sin contaminar su instancia principal de HubSpot con datos no verificados.",
      "aiIcebreaker": "Priya, con la transición de liderazgo en ventas en QuorumCloud, normalmente el mayor reto es escalar secuencias en lemlist sin ensuciar el CRM.",
      "buyingSignals": [
        "Cambio reciente en dirección de ventas (nuevo VP Sales)",
        "Evaluación activa de stack outbound multicanal",
        "Teléfono móvil directo confirmado en llamada en vivo por SDR"
      ],
      "painPoints": [
        "Sincronizaciones automáticas de Apollo pisando móviles verificados por SDRs",
        "Falta de trazabilidad sobre qué proveedor aportó cada dato en el CRM"
      ],
      "techStack": ["HubSpot", "lemlist", "Prospeo", "Gong"],
      "intentScore": 97,
      "recommendedAngle": "Auditar linaje campo por campo y blindar móviles confirmados por SDRs antes de sincronizar campañas outbound."
    }'::jsonb,
    'hubspot',
    now() - interval '3 days'
  ),
  -- Lead 4: Promoted to Salesforce (Aging at 52 days, still above 90d TTL)
  (
    '44444444-4444-4444-8444-444444444404',
    '11111111-1111-4111-8111-111111111101',
    'Henrik',
    'Lindqvist',
    'Henrik Lindqvist',
    'henrik.lindqvist@nordicfin.eu',
    'verified',
    '+46-70-812-3391',
    79,
    'Director of Sales Operations',
    'Director Sales Operations',
    'director',
    'operations',
    'NordicFin',
    'nordicfin.eu',
    'https://linkedin.com/in/henriklindqvist',
    82,
    'promoted',
    'aging',
    now() - interval '52 days',
    '[
      {"ruleKey":"verified_email","label":"Verified Email","passed":true,"severity":"blocker","reason":"Verified EU corporate email"},
      {"ruleKey":"catch_all_guard","label":"Catch-All Guard","passed":true,"severity":"blocker","reason":"Non-catch-all"},
      {"ruleKey":"min_phone_score","label":"Phone Score >= 60","passed":true,"severity":"blocker","reason":"Phone score 79/100"},
      {"ruleKey":"min_confidence","label":"Confidence >= 75","passed":true,"severity":"blocker","reason":"Composite score 82/100"},
      {"ruleKey":"freshness_ttl","label":"Freshness <= 90d","passed":true,"severity":"warning","reason":"Aging (52 days since verification)"},
      {"ruleKey":"suppression_check","label":"Suppression Guard","passed":true,"severity":"blocker","reason":"Clean domain"}
    ]'::jsonb,
    'Expanded EMEA SDR pod (+12 seats)',
    'enigma',
    '{
      "sourcePlatform": "enigma",
      "aiResearchSummary": "NordicFin amplió su equipo SDR en EMEA (+12 plazas) y muestra fuerte tracción transaccional según señales comerciales y de volumen operativo detectadas por Enigma.",
      "aiIcebreaker": "Henrik, con la expansión de 12 nuevos SDRs en EMEA y el crecimiento operativo de NordicFin, mantener la frescura de datos en Salesforce es crítico.",
      "buyingSignals": [
        "Expansión de pod SDR en EMEA (+12 asientos)",
        "Crecimiento interanual sostenido en volumen comercial reportado por Enigma",
        "Apertura de nuevas entidades operativas en países nórdicos"
      ],
      "painPoints": [
        "Decaimiento temporal de registros promovidos a Salesforce tras 45 días",
        "Falta de contexto financiero y operativo en las notas del Lead en Salesforce"
      ],
      "techStack": ["Salesforce", "Enigma", "Outreach", "Snowflake"],
      "intentScore": 82,
      "recommendedAngle": "Inyectar señales de crecimiento de Enigma en ContentNote de Salesforce y programar re-verificación antes del umbral de 90 días.",
      "enigmaSignals": {
        "monthly_card_volume_usd": 4200000,
        "yoy_revenue_growth_pct": 34,
        "operating_locations": 7,
        "kyb_verification_tier": "tier_1_verified"
      }
    }'::jsonb,
    'salesforce',
    now() - interval '49 days'
  ),
  -- Lead 5: Quarantined (Catch-all email + low phone score)
  (
    '44444444-4444-4444-8444-444444444405',
    '11111111-1111-4111-8111-111111111101',
    'Camila',
    'Mendoza',
    'Camila Mendoza',
    'cmendoza@vervepay.io',
    'catch_all',
    '+1-305-555-0199',
    38,
    'GTM Systems Lead & RevOps Ninja',
    'Manager Revenue Operations',
    'manager',
    'revenue_gtm',
    'VervePay',
    'vervepay.io',
    'https://linkedin.com/in/camilamendoza-revops',
    58,
    'quarantined',
    'fresh',
    now() - interval '9 days',
    '[
      {"ruleKey":"verified_email","label":"Verified Email","passed":false,"severity":"blocker","reason":"Email status is catch_all (unconfirmed mailbox)"},
      {"ruleKey":"catch_all_guard","label":"Catch-All Guard","passed":false,"severity":"blocker","reason":"Workspace blocks catch-all promotion"},
      {"ruleKey":"min_phone_score","label":"Phone Score >= 60","passed":false,"severity":"blocker","reason":"Switchboard line scored 38/100"},
      {"ruleKey":"min_confidence","label":"Confidence >= 75","passed":false,"severity":"blocker","reason":"Composite score 58/100 < 75"}
    ]'::jsonb,
    'Visited pricing page 3x in 48h',
    'common_room',
    '{
      "sourcePlatform": "common_room",
      "aiResearchSummary": "VervePay registró 3 visitas de alta intención en la página de precios en 48 horas, pero el dominio usa catch-all y el teléfono capturado corresponde a un conmutador.",
      "aiIcebreaker": "Camila, vimos interés reciente de VervePay en automatizar sistemas GTM; estamos validando canales directos antes de enviar documentación técnica.",
      "buyingSignals": [
        "3 visitas a página de precios en últimas 48 horas",
        "Evaluación activa de arquitectura RevOps en fintech de pagos"
      ],
      "painPoints": [
        "Dominio catch-all impide confirmar entregabilidad SMTP estándar",
        "Línea telefónica actual es centralita general (score 38/100)"
      ],
      "techStack": ["Common Room", "HubSpot", "Findymail", "Stripe"],
      "intentScore": 76,
      "recommendedAngle": "Retener en cuarentena sin gastar asientos CRM hasta obtener verificación secundaria o móvil directo.",
      "enigmaSignals": {
        "merchant_segment": "B2B Payments",
        "yoy_revenue_growth_pct": 27
      }
    }'::jsonb,
    null,
    null
  ),
  -- Lead 6: Quarantined (Missing normalized title & dead number flagged by SDR)
  (
    '44444444-4444-4444-8444-444444444406',
    '11111111-1111-4111-8111-111111111101',
    'Trevor',
    'Kowalski',
    'Trevor Kowalski',
    'tkowalski@freightloom.com',
    'verified',
    '+1-312-555-0140',
    22,
    'Builder of Pipelines @ FreightLoom',
    '',
    'unknown',
    'other',
    'FreightLoom',
    'freightloom.com',
    'https://linkedin.com/in/trevorkowalski',
    61,
    'quarantined',
    'fresh',
    now() - interval '15 days',
    '[
      {"ruleKey":"verified_email","label":"Verified Email","passed":true,"severity":"blocker","reason":"Verified email"},
      {"ruleKey":"min_phone_score","label":"Phone Score >= 60","passed":false,"severity":"blocker","reason":"Phone flagged dead_number by SDR (score 22)"},
      {"ruleKey":"normalized_title","label":"Normalized Title Required","passed":false,"severity":"blocker","reason":"Raw title failed seniority/department normalization"}
    ]'::jsonb,
    'Imported from LinkedIn event attendee scrape',
    'trigify',
    '{
      "sourcePlatform": "trigify",
      "aiResearchSummary": "Lead capturado vía Trigify por interacción social en evento logístico de LinkedIn; requiere normalización de cargo creativo y reemplazo de teléfono desconectado.",
      "aiIcebreaker": "Trevor, vi tu participación en el hilo sobre automatización comercial en logística; ¿cómo están estandarizando sus listas de eventos?",
      "buyingSignals": [
        "Interacción en evento B2B de logística capturada por Trigify",
        "Email corporativo verificado y activo"
      ],
      "painPoints": [
        "Cargo no estándar en LinkedIn bloquea enrutamiento por seniority",
        "Número telefónico marcado como dead_number por SDR"
      ],
      "techStack": ["Trigify", "Pipedrive", "LinkedIn Sales Navigator"],
      "intentScore": 61,
      "recommendedAngle": "Normalizar cargo mediante reglas IA y re-enriquecer teléfono directo antes de habilitar secuencia de llamadas."
    }'::jsonb,
    null,
    null
  ),
  -- Lead 7: Stale (118 days since verification -> auto time-decayed)
  (
    '44444444-4444-4444-8444-444444444407',
    '11111111-1111-4111-8111-111111111101',
    'Hannah',
    'Alvarez',
    'Hannah Alvarez',
    'hannah.alvarez@beaconbio.com',
    'verified',
    '+1-617-555-0172',
    71,
    'VP of Commercial Operations',
    'VP Commercial Operations',
    'vp',
    'operations',
    'BeaconBio',
    'beaconbio.com',
    'https://linkedin.com/in/hannah-alvarez-bio',
    49,
    'stale',
    'stale',
    now() - interval '118 days',
    '[
      {"ruleKey":"freshness_ttl","label":"Freshness <= 90d","passed":false,"severity":"blocker","reason":"Last verified 118 days ago (exceeds 90d TTL); queued for re-verification"},
      {"ruleKey":"min_confidence","label":"Confidence >= 75","passed":false,"severity":"blocker","reason":"Time-decayed confidence 49/100"}
    ]'::jsonb,
    'Held in Architer staging as Not-Now list (saved HubSpot contact slot)',
    'apollo',
    '{
      "sourcePlatform": "apollo",
      "aiResearchSummary": "Contacto importado desde Apollo hace 118 días; permanece retenido en staging sin consumir cupo de contactos en HubSpot tras alerta SDR de posible cambio de rol.",
      "aiIcebreaker": "Hannah, seguimos el crecimiento comercial de BeaconBio; queríamos confirmar quién lidera ahora operaciones comerciales tras tu transición.",
      "buyingSignals": [
        "Cuenta objetivo en biotecnología comercial",
        "Retención preventiva en staging ahorró costo de asiento en HubSpot"
      ],
      "painPoints": [
        "Datos vencidos (>90 días TTL) con posible salida de la empresa",
        "Decaimiento de confianza compuesta a 49/100"
      ],
      "techStack": ["Apollo", "HubSpot", "Veeva"],
      "intentScore": 45,
      "recommendedAngle": "Ejecutar re-verificación de empleo en LinkedIn antes de reactivar o promover al CRM."
    }'::jsonb,
    null,
    null
  ),
  -- Lead 8: Suppressed (Existing Customer Domain Collision - LinearOps)
  (
    '44444444-4444-4444-8444-444444444408',
    '11111111-1111-4111-8111-111111111101',
    'Noah',
    'Sterling',
    'Noah Sterling',
    'noah.sterling@linearops.io',
    'verified',
    '+1-415-555-0128',
    88,
    'Director of Product Marketing',
    'Director Product Marketing',
    'director',
    'marketing',
    'LinearOps',
    'linearops.io',
    'https://linkedin.com/in/noah-sterling',
    91,
    'suppressed',
    'fresh',
    now() - interval '3 days',
    '[
      {"ruleKey":"suppression_check","label":"Suppression Guard","passed":false,"severity":"blocker","reason":"Blocked: domain linearops.io matched existing_customer suppression entry"}
    ]'::jsonb,
    'Clay webhook ingested from G2 intent feed; blocked before AI SDR sequence',
    'clay',
    '{
      "sourcePlatform": "clay",
      "aiResearchSummary": "Webhook de Clay originado por intención en G2, bloqueado automáticamente por la guarda de supresión al coincidir el dominio linearops.io con un cliente activo.",
      "aiIcebreaker": "No contactar vía outbound frío: cuenta activa en cartera de clientes (redirigir señal de G2 a Customer Success).",
      "buyingSignals": [
        "Señal de comparación en categoría G2 capturada vía Clay",
        "Colisión detectada contra lista de clientes activos en HubSpot"
      ],
      "painPoints": [
        "Riesgo de contactar en frío a clientes existentes desde secuencias AI SDR"
      ],
      "techStack": ["Clay", "HubSpot", "G2"],
      "intentScore": 91,
      "recommendedAngle": "Bloquear promoción outbound y derivar alerta de expansión al Account Manager."
    }'::jsonb,
    null,
    null
  ),
  -- Lead 9: Suppressed (Email Opt-Out)
  (
    '44444444-4444-4444-8444-444444444409',
    '11111111-1111-4111-8111-111111111101',
    'Marcus',
    'Chen',
    'Marcus Chen',
    'marcus.chen@latticegrid.com',
    'verified',
    null,
    0,
    'Head of Demand Generation',
    'Head of Demand Generation',
    'director',
    'marketing',
    'LatticeGrid',
    'latticegrid.com',
    'https://linkedin.com/in/marcus-chen-demand',
    80,
    'suppressed',
    'fresh',
    now() - interval '20 days',
    '[
      {"ruleKey":"suppression_check","label":"Suppression Guard","passed":false,"severity":"blocker","reason":"Blocked: email matched opt_out suppression list"}
    ]'::jsonb,
    'Re-submitted via webinar import; deduplicated and suppressed',
    'instantly',
    '{
      "sourcePlatform": "instantly",
      "aiResearchSummary": "Registro reingresado desde lista de webinar e Instantly, deduplicado y bloqueado automáticamente por registro previo de opt-out en secuencias.",
      "aiIcebreaker": "No contactar: baja voluntaria registrada previamente en campaña outbound.",
      "buyingSignals": [
        "Reingreso por importación de webinar de demanda"
      ],
      "painPoints": [
        "Riesgo de incumplimiento por re-enrolamiento tras opt-out en Instantly/Smartlead"
      ],
      "techStack": ["Instantly", "Smartlead", "Attio"],
      "intentScore": 40,
      "recommendedAngle": "Mantener en estado suppressed y auditar bloqueo para cumplimiento."
    }'::jsonb,
    null,
    null
  ),
  -- Lead 10: Staged (Freshly ingested, awaiting waterfall enrichment completion)
  (
    '44444444-4444-4444-8444-444444444410',
    '11111111-1111-4111-8111-111111111101',
    'Sofia',
    'Bauer',
    'Sofia Bauer',
    'sofia.bauer@kinetixdata.de',
    'unverified',
    null,
    0,
    'VP of Data & Analytics',
    'VP Data & Analytics',
    'vp',
    'engineering',
    'KinetixData',
    'kinetixdata.de',
    'https://linkedin.com/in/sofiabauer-data',
    66,
    'staged',
    'fresh',
    now() - interval '1 day',
    '[
      {"ruleKey":"verified_email","label":"Verified Email","passed":false,"severity":"blocker","reason":"Email verification queued"},
      {"ruleKey":"min_phone_score","label":"Phone Score >= 60","passed":false,"severity":"blocker","reason":"Direct dial lookup pending"}
    ]'::jsonb,
    'Technographic signal: added Snowflake + dbt',
    'apollo',
    '{
      "sourcePlatform": "apollo",
      "aiResearchSummary": "KinetixData incorporó Snowflake y dbt recientemente en su stack analítico en Alemania; el lead permanece en staging mientras finaliza la verificación de email y teléfono.",
      "aiIcebreaker": "Sofia, vimos que KinetixData acaba de sumar Snowflake y dbt; ¿cómo gobiernan hoy la calidad de datos antes de activar pipelines?",
      "buyingSignals": [
        "Adopción tecnográfica reciente de Snowflake y dbt",
        "Cargo VP Data & Analytics alineado con ICP de gobernanza de datos"
      ],
      "painPoints": [
        "Email aún sin verificación SMTP definitiva",
        "Límite de tasa 429 en búsqueda de móvil alemán vía Kaspr"
      ],
      "techStack": ["Apollo", "Snowflake", "dbt", "Kaspr", "Attio"],
      "intentScore": 74,
      "recommendedAngle": "Completar verificación de email europeo y teléfono en cascada antes de promover a Attio."
    }'::jsonb,
    null,
    null
  )
on conflict do nothing;

-- Idempotent enrichment update for already-seeded live databases
with enrichment_seed (id, source_platform, ai_context) as (
  values
    (
      '44444444-4444-4444-8444-444444444401'::uuid,
      'clay',
      '{
        "sourcePlatform": "clay",
        "aiResearchSummary": "Lattice está escalando su equipo de ingeniería GTM con dos vacantes activas para automatizar enriquecimiento en cascada y gobernanza antes de sincronizar con HubSpot.",
        "aiIcebreaker": "Vi en Greenhouse que están sumando 2 Senior GTM Engineers en Lattice; justo ahí suele aparecer la fricción entre waterfalls de Clay y campos verificados por SDRs.",
        "buyingSignals": [
          "2 vacantes activas de Senior GTM Engineer en Greenhouse",
          "Expansión de automatizaciones RevOps sobre HubSpot Enterprise",
          "Incremento de tráfico en flujos de inbound scoring"
        ],
        "painPoints": [
          "Sobrescritura de teléfonos directos verificados por SDRs",
          "Falta de memoria negativa para evitar re-consultar proveedores sin cobertura"
        ],
        "techStack": ["HubSpot", "Clay", "Snowflake", "LeadMagic", "Gong"],
        "intentScore": 94,
        "recommendedAngle": "Protección de campos bloqueados por humanos y staging previo antes de crear contactos en HubSpot.",
        "enigmaSignals": {
          "estimated_headcount_growth_yoy": 18,
          "gtm_open_roles": 4
        }
      }'::jsonb
    ),
    (
      '44444444-4444-4444-8444-444444444402'::uuid,
      'common_room',
      '{
        "sourcePlatform": "common_room",
        "aiResearchSummary": "Tras cerrar su Serie B de $28M, StackWarden centraliza señales de producto y comunidad en Common Room para alimentar su máquina outbound dirigida a líderes de ingeniería.",
        "aiIcebreaker": "Felicidades por la Serie B de $28M en StackWarden; notamos cómo están conectando señales de comunidad con flujos outbound técnicos.",
        "buyingSignals": [
          "Ronda Serie B reciente de $28M",
          "Actividad de miembros del equipo en repositorios GitHub y comunidad RevOps",
          "Mención explícita de Clay en descripción de vacante de Growth"
        ],
        "painPoints": [
          "Ruido de cuentas con señales PLG que aún no cumplen umbrales de confianza",
          "Normalización inconsistente de títulos técnicos hacia buyer personas"
        ],
        "techStack": ["Common Room", "HubSpot", "FullEnrich", "Segment", "PostHog"],
        "intentScore": 89,
        "recommendedAngle": "Convertir señales de comunidad y producto en registros gobernados con contexto IA adjunto en notas del CRM."
      }'::jsonb
    ),
    (
      '44444444-4444-4444-8444-444444444403'::uuid,
      'lemlist',
      '{
        "sourcePlatform": "lemlist",
        "aiResearchSummary": "QuorumCloud renovó liderazgo comercial y evalúa consolidar secuencias multicanal en lemlist sin contaminar su instancia principal de HubSpot con datos no verificados.",
        "aiIcebreaker": "Priya, con la transición de liderazgo en ventas en QuorumCloud, normalmente el mayor reto es escalar secuencias en lemlist sin ensuciar el CRM.",
        "buyingSignals": [
          "Cambio reciente en dirección de ventas (nuevo VP Sales)",
          "Evaluación activa de stack outbound multicanal",
          "Teléfono móvil directo confirmado en llamada en vivo por SDR"
        ],
        "painPoints": [
          "Sincronizaciones automáticas de Apollo pisando móviles verificados por SDRs",
          "Falta de trazabilidad sobre qué proveedor aportó cada dato en el CRM"
        ],
        "techStack": ["HubSpot", "lemlist", "Prospeo", "Gong"],
        "intentScore": 97,
        "recommendedAngle": "Auditar linaje campo por campo y blindar móviles confirmados por SDRs antes de sincronizar campañas outbound."
      }'::jsonb
    ),
    (
      '44444444-4444-4444-8444-444444444404'::uuid,
      'enigma',
      '{
        "sourcePlatform": "enigma",
        "aiResearchSummary": "NordicFin amplió su equipo SDR en EMEA (+12 plazas) y muestra fuerte tracción transaccional según señales comerciales y de volumen operativo detectadas por Enigma.",
        "aiIcebreaker": "Henrik, con la expansión de 12 nuevos SDRs en EMEA y el crecimiento operativo de NordicFin, mantener la frescura de datos en Salesforce es crítico.",
        "buyingSignals": [
          "Expansión de pod SDR en EMEA (+12 asientos)",
          "Crecimiento interanual sostenido en volumen comercial reportado por Enigma",
          "Apertura de nuevas entidades operativas en países nórdicos"
        ],
        "painPoints": [
          "Decaimiento temporal de registros promovidos a Salesforce tras 45 días",
          "Falta de contexto financiero y operativo en las notas del Lead en Salesforce"
        ],
        "techStack": ["Salesforce", "Enigma", "Outreach", "Snowflake"],
        "intentScore": 82,
        "recommendedAngle": "Inyectar señales de crecimiento de Enigma en ContentNote de Salesforce y programar re-verificación antes del umbral de 90 días.",
        "enigmaSignals": {
          "monthly_card_volume_usd": 4200000,
          "yoy_revenue_growth_pct": 34,
          "operating_locations": 7,
          "kyb_verification_tier": "tier_1_verified"
        }
      }'::jsonb
    ),
    (
      '44444444-4444-4444-8444-444444444405'::uuid,
      'common_room',
      '{
        "sourcePlatform": "common_room",
        "aiResearchSummary": "VervePay registró 3 visitas de alta intención en la página de precios en 48 horas, pero el dominio usa catch-all y el teléfono capturado corresponde a un conmutador.",
        "aiIcebreaker": "Camila, vimos interés reciente de VervePay en automatizar sistemas GTM; estamos validando canales directos antes de enviar documentación técnica.",
        "buyingSignals": [
          "3 visitas a página de precios en últimas 48 horas",
          "Evaluación activa de arquitectura RevOps en fintech de pagos"
        ],
        "painPoints": [
          "Dominio catch-all impide confirmar entregabilidad SMTP estándar",
          "Línea telefónica actual es centralita general (score 38/100)"
        ],
        "techStack": ["Common Room", "HubSpot", "Findymail", "Stripe"],
        "intentScore": 76,
        "recommendedAngle": "Retener en cuarentena sin gastar asientos CRM hasta obtener verificación secundaria o móvil directo.",
        "enigmaSignals": {
          "merchant_segment": "B2B Payments",
          "yoy_revenue_growth_pct": 27
        }
      }'::jsonb
    ),
    (
      '44444444-4444-4444-8444-444444444406'::uuid,
      'trigify',
      '{
        "sourcePlatform": "trigify",
        "aiResearchSummary": "Lead capturado vía Trigify por interacción social en evento logístico de LinkedIn; requiere normalización de cargo creativo y reemplazo de teléfono desconectado.",
        "aiIcebreaker": "Trevor, vi tu participación en el hilo sobre automatización comercial en logística; ¿cómo están estandarizando sus listas de eventos?",
        "buyingSignals": [
          "Interacción en evento B2B de logística capturada por Trigify",
          "Email corporativo verificado y activo"
        ],
        "painPoints": [
          "Cargo no estándar en LinkedIn bloquea enrutamiento por seniority",
          "Número telefónico marcado como dead_number por SDR"
        ],
        "techStack": ["Trigify", "Pipedrive", "LinkedIn Sales Navigator"],
        "intentScore": 61,
        "recommendedAngle": "Normalizar cargo mediante reglas IA y re-enriquecer teléfono directo antes de habilitar secuencia de llamadas."
      }'::jsonb
    ),
    (
      '44444444-4444-4444-8444-444444444407'::uuid,
      'apollo',
      '{
        "sourcePlatform": "apollo",
        "aiResearchSummary": "Contacto importado desde Apollo hace 118 días; permanece retenido en staging sin consumir cupo de contactos en HubSpot tras alerta SDR de posible cambio de rol.",
        "aiIcebreaker": "Hannah, seguimos el crecimiento comercial de BeaconBio; queríamos confirmar quién lidera ahora operaciones comerciales tras tu transición.",
        "buyingSignals": [
          "Cuenta objetivo en biotecnología comercial",
          "Retención preventiva en staging ahorró costo de asiento en HubSpot"
        ],
        "painPoints": [
          "Datos vencidos (>90 días TTL) con posible salida de la empresa",
          "Decaimiento de confianza compuesta a 49/100"
        ],
        "techStack": ["Apollo", "HubSpot", "Veeva"],
        "intentScore": 45,
        "recommendedAngle": "Ejecutar re-verificación de empleo en LinkedIn antes de reactivar o promover al CRM."
      }'::jsonb
    ),
    (
      '44444444-4444-4444-8444-444444444408'::uuid,
      'clay',
      '{
        "sourcePlatform": "clay",
        "aiResearchSummary": "Webhook de Clay originado por intención en G2, bloqueado automáticamente por la guarda de supresión al coincidir el dominio linearops.io con un cliente activo.",
        "aiIcebreaker": "No contactar vía outbound frío: cuenta activa en cartera de clientes (redirigir señal de G2 a Customer Success).",
        "buyingSignals": [
          "Señal de comparación en categoría G2 capturada vía Clay",
          "Colisión detectada contra lista de clientes activos en HubSpot"
        ],
        "painPoints": [
          "Riesgo de contactar en frío a clientes existentes desde secuencias AI SDR"
        ],
        "techStack": ["Clay", "HubSpot", "G2"],
        "intentScore": 91,
        "recommendedAngle": "Bloquear promoción outbound y derivar alerta de expansión al Account Manager."
      }'::jsonb
    ),
    (
      '44444444-4444-4444-8444-444444444409'::uuid,
      'instantly',
      '{
        "sourcePlatform": "instantly",
        "aiResearchSummary": "Registro reingresado desde lista de webinar e Instantly, deduplicado y bloqueado automáticamente por registro previo de opt-out en secuencias.",
        "aiIcebreaker": "No contactar: baja voluntaria registrada previamente en campaña outbound.",
        "buyingSignals": [
          "Reingreso por importación de webinar de demanda"
        ],
        "painPoints": [
          "Riesgo de incumplimiento por re-enrolamiento tras opt-out en Instantly/Smartlead"
        ],
        "techStack": ["Instantly", "Smartlead", "Attio"],
        "intentScore": 40,
        "recommendedAngle": "Mantener en estado suppressed y auditar bloqueo para cumplimiento."
      }'::jsonb
    ),
    (
      '44444444-4444-4444-8444-444444444410'::uuid,
      'apollo',
      '{
        "sourcePlatform": "apollo",
        "aiResearchSummary": "KinetixData incorporó Snowflake y dbt recientemente en su stack analítico en Alemania; el lead permanece en staging mientras finaliza la verificación de email y teléfono.",
        "aiIcebreaker": "Sofia, vimos que KinetixData acaba de sumar Snowflake y dbt; ¿cómo gobiernan hoy la calidad de datos antes de activar pipelines?",
        "buyingSignals": [
          "Adopción tecnográfica reciente de Snowflake y dbt",
          "Cargo VP Data & Analytics alineado con ICP de gobernanza de datos"
        ],
        "painPoints": [
          "Email aún sin verificación SMTP definitiva",
          "Límite de tasa 429 en búsqueda de móvil alemán vía Kaspr"
        ],
        "techStack": ["Apollo", "Snowflake", "dbt", "Kaspr", "Attio"],
        "intentScore": 74,
        "recommendedAngle": "Completar verificación de email europeo y teléfono en cascada antes de promover a Attio."
      }'::jsonb
    )
)
update public.staged_leads sl
set
  source_platform = coalesce(sl.source_platform, es.source_platform),
  ai_context = case
    when sl.ai_context = '{}'::jsonb then es.ai_context
    else sl.ai_context
  end
from enrichment_seed es
where sl.id = es.id
  and (sl.source_platform is null or sl.ai_context = '{}'::jsonb);

-- ---------------------------------------------------------------------------
-- 4. Field Provenance (Includes Human-Locked Direct Dials)
-- ---------------------------------------------------------------------------
insert into public.field_provenance (
  id,
  workspace_id,
  lead_id,
  field_name,
  field_value,
  source,
  confidence,
  verified_at,
  locked_by_human,
  locked_by
)
values
  -- Elena Rostova: Human-locked phone + Clay/LeadMagic email
  (
    '55555555-5555-4555-8555-555555555501',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444401',
    'phone',
    '+1-415-890-4412',
    'sdr_verified_call',
    99,
    now() - interval '6 days',
    true,
    'Devon Brooks (SDR)'
  ),
  (
    '55555555-5555-4555-8555-555555555502',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444401',
    'email',
    'elena.rostova@lattice.com',
    'clay_leadmagic',
    95,
    now() - interval '6 days',
    false,
    null
  ),
  (
    '55555555-5555-4555-8555-555555555503',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444401',
    'job_title',
    'VP of Revenue Operations & GTM Systems',
    'linkedin_sales_nav',
    94,
    now() - interval '6 days',
    true,
    'Maya Lin (AE)'
  ),
  -- Priya Natarajan: Human-locked mobile phone that blocked an Apollo overwrite
  (
    '55555555-5555-4555-8555-555555555504',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444403',
    'phone',
    '+1-212-555-0184',
    'sdr_verified_call',
    99,
    now() - interval '4 days',
    true,
    'Devon Brooks (SDR)'
  ),
  (
    '55555555-5555-4555-8555-555555555505',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444403',
    'email',
    'priya@quorumcloud.com',
    'clay_prospeo',
    96,
    now() - interval '4 days',
    false,
    null
  ),
  -- Jordan Vance
  (
    '55555555-5555-4555-8555-555555555506',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444402',
    'phone',
    '+1-650-412-9908',
    'fullenrich_waterfall',
    84,
    now() - interval '12 days',
    false,
    null
  ),
  (
    '55555555-5555-4555-8555-555555555507',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444402',
    'email',
    'jvance@stackwarden.dev',
    'clay_prospeo',
    92,
    now() - interval '12 days',
    false,
    null
  )
on conflict (lead_id, field_name) do nothing;

-- ---------------------------------------------------------------------------
-- 5. Enrichment Attempts (Includes Negative Memory / Credit Savings)
-- ---------------------------------------------------------------------------
insert into public.enrichment_attempts (
  id,
  workspace_id,
  lead_id,
  provider,
  field_target,
  outcome,
  credits_cost,
  note,
  attempted_at
)
values
  (
    '66666666-6666-4666-8666-666666666601',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444401',
    'apollo',
    'phone',
    'not_found',
    1.0000,
    'No direct dial returned in US directory',
    now() - interval '14 days'
  ),
  (
    '66666666-6666-4666-8666-666666666602',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444401',
    'apollo',
    'phone',
    'skipped_cached',
    0.0000,
    'Negative memory hit: Apollo returned not_found 8d ago (<30d TTL); skipped paid re-query',
    now() - interval '6 days'
  ),
  (
    '66666666-6666-4666-8666-666666666603',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444405',
    'findymail',
    'email',
    'not_found',
    1.0000,
    'Domain vervepay.io is catch-all; SMTP probe inconclusive',
    now() - interval '9 days'
  ),
  (
    '66666666-6666-4666-8666-666666666604',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444405',
    'prospeo',
    'email',
    'not_found',
    1.0000,
    'Catch-all server rejected verification handshake',
    now() - interval '8 days'
  ),
  (
    '66666666-6666-4666-8666-666666666605',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444405',
    'findymail',
    'email',
    'skipped_cached',
    0.0000,
    'Negative memory hit: skipped redundant Findymail retry within 30d window',
    now() - interval '2 days'
  ),
  (
    '66666666-6666-4666-8666-666666666606',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444402',
    'fullenrich',
    'phone',
    'found',
    2.5000,
    'Returned verified mobile +1-650-412-9908',
    now() - interval '12 days'
  ),
  (
    '66666666-6666-4666-8666-666666666607',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444410',
    'kaspr',
    'phone',
    'error',
    0.0000,
    'Provider 429 rate limit during DE mobile lookup',
    now() - interval '1 day'
  )
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 6. SDR Feedback Loop
-- ---------------------------------------------------------------------------
insert into public.sdr_feedback (
  id,
  workspace_id,
  lead_id,
  flag_type,
  note,
  reported_by,
  resolved,
  resolved_at,
  created_at
)
values
  (
    '77777777-7777-4777-8777-777777777701',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444403',
    'verified_direct_dial',
    'Spoke directly with Priya on +1-212-555-0184; confirmed mobile and locked field.',
    'Devon Brooks (SDR)',
    true,
    now() - interval '4 days',
    now() - interval '4 days'
  ),
  (
    '77777777-7777-4777-8777-777777777702',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444406',
    'dead_number',
    'Disconnected IVR loop on +1-312-555-0140; quarantined for re-enrichment.',
    'Chloe Park (SDR)',
    false,
    null,
    now() - interval '2 days'
  ),
  (
    '77777777-7777-4777-8777-777777777703',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444407',
    'left_company',
    'LinkedIn shows Hannah moved to advisory role; holding in stale state pending verification.',
    'Devon Brooks (SDR)',
    false,
    null,
    now() - interval '1 day'
  )
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 7. CRM Promotions Outbox History
-- ---------------------------------------------------------------------------
insert into public.crm_promotions (
  id,
  workspace_id,
  lead_id,
  crm_target,
  external_crm_id,
  promotion_status,
  payload_snapshot,
  gate_snapshot,
  promoted_by,
  promoted_at
)
values
  (
    '88888888-8888-4888-8888-888888888801',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444403',
    'hubspot',
    'hs_contact_9842103',
    'succeeded',
    '{"email":"priya@quorumcloud.com","phone":"+1-212-555-0184","title":"Chief Revenue Officer","company":"QuorumCloud","architer_confidence":97}'::jsonb,
    '[{"ruleKey":"verified_email","passed":true},{"ruleKey":"min_phone_score","passed":true},{"ruleKey":"min_confidence","passed":true}]'::jsonb,
    'alex.rivera@architer.dev',
    now() - interval '3 days'
  ),
  (
    '88888888-8888-4888-8888-888888888802',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444404',
    'salesforce',
    '003Dn000009xK2QIAU',
    'succeeded',
    '{"Email":"henrik.lindqvist@nordicfin.eu","Phone":"+46-70-812-3391","Title":"Director Sales Operations","Company":"NordicFin"}'::jsonb,
    '[{"ruleKey":"verified_email","passed":true},{"ruleKey":"min_phone_score","passed":true}]'::jsonb,
    'governance_autopilot',
    now() - interval '49 days'
  )
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 8. Audit Logs (Append-Only Diff & Governance Ledger)
-- ---------------------------------------------------------------------------
insert into public.audit_logs (
  id,
  workspace_id,
  lead_id,
  lead_email,
  action,
  actor,
  summary,
  diff,
  created_at
)
values
  (
    '99999999-9999-4999-8999-999999999901',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444403',
    'priya@quorumcloud.com',
    'field_locked',
    'Devon Brooks (SDR)',
    'Locked phone field after live conversation with Priya Natarajan.',
    '{"phone":{"before":"+1-212-555-0100","after":"+1-212-555-0184"},"locked_by_human":{"before":false,"after":true}}'::jsonb,
    now() - interval '4 days'
  ),
  (
    '99999999-9999-4999-8999-999999999902',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444403',
    'priya@quorumcloud.com',
    'overwrite_blocked',
    'clay_webhook:apollo_sync',
    'Blocked Apollo waterfall from overwriting human-locked direct dial (+1-212-555-0184) with generic HQ switchboard (+1-212-555-0100).',
    '{"phone":{"before":"+1-212-555-0184","after":"+1-212-555-0100 (rejected)"}}'::jsonb,
    now() - interval '3 days 12 hours'
  ),
  (
    '99999999-9999-4999-8999-999999999903',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444403',
    'priya@quorumcloud.com',
    'promoted_crm',
    'alex.rivera@architer.dev',
    'Promoted Priya Natarajan to HubSpot (hs_contact_9842103) after passing 6/6 governance gates.',
    '{"status":{"before":"crm_ready","after":"promoted"}}'::jsonb,
    now() - interval '3 days'
  ),
  (
    '99999999-9999-4999-8999-999999999904',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444408',
    'noah.sterling@linearops.io',
    'suppressed',
    'architer_suppression_guard',
    'Suppressed Noah Sterling on ingest: domain linearops.io is an active customer in HubSpot.',
    '{"status":{"before":"staged","after":"suppressed"}}'::jsonb,
    now() - interval '3 days'
  ),
  (
    '99999999-9999-4999-8999-999999999905',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444405',
    'cmendoza@vervepay.io',
    'quarantined',
    'architer_gate_engine',
    'Quarantined Camila Mendoza: catch-all email + switchboard phone (38/100) failed CRM promotion gates.',
    '{"status":{"before":"staged","after":"quarantined"}}'::jsonb,
    now() - interval '9 days'
  ),
  (
    '99999999-9999-4999-8999-999999999906',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444406',
    'tkowalski@freightloom.com',
    'sdr_flagged',
    'Chloe Park (SDR)',
    'SDR flagged dead_number (+1-312-555-0140); lead moved to quarantine.',
    '{"phone_score":{"before":65,"after":22},"status":{"before":"crm_ready","after":"quarantined"}}'::jsonb,
    now() - interval '2 days'
  ),
  (
    '99999999-9999-4999-8999-999999999907',
    '11111111-1111-4111-8111-111111111101',
    '44444444-4444-4444-8444-444444444401',
    'elena.rostova@lattice.com',
    'gate_evaluated',
    'architer_gate_engine',
    'Evaluated promotion gates for Elena Rostova: 6/6 passed -> crm_ready.',
    '{"status":{"before":"staged","after":"crm_ready"}}'::jsonb,
    now() - interval '6 days'
  )
on conflict (id) do nothing;

commit;
