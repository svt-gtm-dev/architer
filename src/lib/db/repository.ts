import crypto from "node:crypto";
import type {
  AiProspectingContext,
  AuditLogAction,
  AuditLogEntry,
  CrmSchemaContract,
  CrmSyncBundle,
  CrmTarget,
  EnrichmentAttempt,
  FieldProvenance,
  GovernanceRuleConfig,
  IngestLeadInput,
  IngestPayload,
  IngestResult,
  LeadStatus,
  SdrFeedback,
  SdrFlagType,
  StagedLead,
  SuppressionEntry,
  SuppressionMatchType,
  SuppressionReason,
} from "@/types/architer";
import {
  buildCrmSyncBundle,
  DEFAULT_CRM_CONTRACTS,
  parameterizeLeadForCrm,
} from "@/lib/governance/crm-builders";
import { applyFieldUpdates } from "@/lib/governance/diff-engine";
import {
  buildCrmPayload,
  computeCompositeConfidence,
  evaluatePromotionGates,
} from "@/lib/governance/gate-engine";
import {
  extractDomainFromEmail,
  normalizeDomain,
  normalizeEmail,
  normalizeName,
  normalizeTitle,
} from "@/lib/governance/normalize";
import { adaptVendorPayload } from "@/lib/governance/source-adapters";
import { createSeedState, type DemoStoreState } from "./seed-data";
import { getStorageMode, getSupabaseServerClient, isSupabaseConfigured } from "./supabase";
import {
  fetchAllFromSupabase,
  insertAttemptsInSupabase,
  insertAuditLogsInSupabase,
  resolveSupabaseWorkspaceId,
  upsertLeadInSupabase,
} from "./supabase-adapter";

declare global {
  var __architerDemoStore: DemoStoreState | undefined;
}

function getDemoStore(): DemoStoreState {
  if (!globalThis.__architerDemoStore) {
    globalThis.__architerDemoStore = createSeedState();
  }
  return globalThis.__architerDemoStore;
}

export function resetDemoStore(now?: Date): DemoStoreState {
  globalThis.__architerDemoStore = createSeedState(now);
  return globalThis.__architerDemoStore;
}

function makeUuid(): string {
  return crypto.randomUUID();
}

function makeAuditEntry(params: {
  leadId?: string | null;
  leadEmail?: string | null;
  action: AuditLogAction;
  actor: string;
  summary: string;
  diff?: Record<string, { before: unknown; after: unknown }>;
  createdAt?: string;
}): AuditLogEntry {
  return {
    id: makeUuid(),
    leadId: params.leadId ?? null,
    leadEmail: params.leadEmail ?? null,
    action: params.action,
    actor: params.actor,
    summary: params.summary,
    ...(params.diff ? { diff: params.diff } : {}),
    createdAt: params.createdAt ?? new Date().toISOString(),
  };
}

async function loadWorkspaceData(): Promise<{
  workspaceId: string | null;
  leads: StagedLead[];
  rules: GovernanceRuleConfig;
  suppressionEntries: SuppressionEntry[];
  auditLogs: AuditLogEntry[];
  feedback: SdrFeedback[];
}> {
  if (isSupabaseConfigured()) {
    const data = await fetchAllFromSupabase();
    return {
      workspaceId: data.workspaceId,
      leads: data.leads,
      rules: data.rules,
      suppressionEntries: data.suppressionEntries,
      auditLogs: data.auditLogs,
      feedback: data.feedback,
    };
  }
  const store = getDemoStore();
  return {
    workspaceId: null,
    leads: store.leads,
    rules: store.rules,
    suppressionEntries: store.suppressionEntries,
    auditLogs: store.auditLogs,
    feedback: store.feedback,
  };
}

function countByStatus(leads: StagedLead[]): Record<LeadStatus | "all", number> {
  const counts: Record<LeadStatus | "all", number> = {
    all: leads.length,
    staged: 0,
    quarantined: 0,
    crm_ready: 0,
    promoted: 0,
    stale: 0,
    suppressed: 0,
  };
  for (const lead of leads) {
    counts[lead.status] = (counts[lead.status] ?? 0) + 1;
  }
  return counts;
}

export async function getOverviewData() {
  const { leads, rules, auditLogs } = await loadWorkspaceData();
  const counts = countByStatus(leads);

  const crmBloatPrevented =
    counts.quarantined + counts.stale + counts.suppressed;

  let skippedCachedCount = 0;
  for (const lead of leads) {
    for (const attempt of lead.attempts) {
      if (attempt.outcome === "skipped_cached") {
        skippedCachedCount += 1;
      }
    }
  }
  const blockedAuditCount = auditLogs.filter(
    (a) => a.action === "overwrite_blocked" || a.action === "suppressed"
  ).length;
  const creditsSaved = skippedCachedCount * 2 + blockedAuditCount;
  const estMonthlySavingsUsd = crmBloatPrevented * 18 + creditsSaved * 3;

  const passedNormalization = leads.filter(
    (l) => Boolean(l.companyDomain) && Boolean(l.normalizedTitle)
  ).length;

  return {
    storageMode: getStorageMode(),
    targetCrm: rules.targetCrm,
    kpis: {
      totalStaged: leads.length,
      crmReady: counts.crm_ready,
      promoted: counts.promoted,
      quarantined: counts.quarantined,
      stale: counts.stale,
      suppressed: counts.suppressed,
      crmBloatPrevented,
      estMonthlySavingsUsd,
      creditsSaved,
    },
    funnel: {
      totalIngested: leads.length,
      passedNormalization,
      passedGates: counts.crm_ready + counts.promoted,
      promotedToCrm: counts.promoted,
      quarantined: counts.quarantined,
      suppressed: counts.suppressed,
    },
    recentAudit: [...auditLogs]
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 12),
    rules,
  };
}

export async function listLeads(filters?: {
  status?: string | null;
  q?: string | null;
  freshness?: string | null;
  emailStatus?: string | null;
}) {
  const { leads } = await loadWorkspaceData();
  const counts = countByStatus(leads);

  let filtered = [...leads];
  const status = filters?.status?.trim().toLowerCase();
  if (status && status !== "all") {
    const statuses = status.split(",").map((s) => s.trim());
    filtered = filtered.filter((l) => statuses.includes(l.status));
  }

  const freshness = filters?.freshness?.trim().toLowerCase();
  if (freshness && freshness !== "all") {
    filtered = filtered.filter((l) => l.freshnessState === freshness);
  }

  const emailStatus = filters?.emailStatus?.trim().toLowerCase();
  if (emailStatus && emailStatus !== "all") {
    filtered = filtered.filter((l) => l.emailStatus === emailStatus);
  }

  const q = filters?.q?.trim().toLowerCase();
  if (q) {
    filtered = filtered.filter((l) =>
      [
        l.fullName,
        l.email ?? "",
        l.companyName,
        l.companyDomain ?? "",
        l.jobTitle,
        l.normalizedTitle ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }

  filtered.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  return {
    leads: filtered,
    total: filtered.length,
    counts,
  };
}

function resolveActiveContract(
  rules: GovernanceRuleConfig,
  overrideCrm?: CrmTarget
): CrmSchemaContract {
  const target = overrideCrm ?? rules.targetCrm;
  if (rules.crmSchemaContract && rules.crmSchemaContract.crm === target) {
    return rules.crmSchemaContract;
  }
  return DEFAULT_CRM_CONTRACTS[target] ?? DEFAULT_CRM_CONTRACTS.hubspot;
}

function mergeStringArrays(a?: string[], b?: string[]): string[] | undefined {
  const merged = Array.from(new Set([...(a ?? []), ...(b ?? [])].filter(Boolean)));
  return merged.length > 0 ? merged : undefined;
}

function mergeAiContext(
  existing?: AiProspectingContext,
  incoming?: AiProspectingContext,
  platformOverride?: string | null
): AiProspectingContext | undefined {
  if (!existing && !incoming && !platformOverride) return undefined;
  const buyingSignals = mergeStringArrays(
    existing?.buyingSignals,
    incoming?.buyingSignals
  );
  const painPoints = mergeStringArrays(existing?.painPoints, incoming?.painPoints);
  const techStack = mergeStringArrays(existing?.techStack, incoming?.techStack);
  const enigmaSignals =
    existing?.enigmaSignals || incoming?.enigmaSignals
      ? { ...(existing?.enigmaSignals ?? {}), ...(incoming?.enigmaSignals ?? {}) }
      : undefined;
  const rawExtraFields =
    existing?.rawExtraFields || incoming?.rawExtraFields
      ? { ...(existing?.rawExtraFields ?? {}), ...(incoming?.rawExtraFields ?? {}) }
      : undefined;

  const sourcePlatform =
    platformOverride ?? incoming?.sourcePlatform ?? existing?.sourcePlatform;
  const aiResearchSummary =
    incoming?.aiResearchSummary ?? existing?.aiResearchSummary;
  const aiIcebreaker = incoming?.aiIcebreaker ?? existing?.aiIcebreaker;
  const intentScore = incoming?.intentScore ?? existing?.intentScore;
  const recommendedAngle =
    incoming?.recommendedAngle ?? existing?.recommendedAngle;

  const merged: AiProspectingContext = {
    ...(sourcePlatform ? { sourcePlatform } : {}),
    ...(aiResearchSummary ? { aiResearchSummary } : {}),
    ...(aiIcebreaker ? { aiIcebreaker } : {}),
    ...(buyingSignals ? { buyingSignals } : {}),
    ...(painPoints ? { painPoints } : {}),
    ...(techStack ? { techStack } : {}),
    ...(intentScore !== undefined ? { intentScore } : {}),
    ...(recommendedAngle ? { recommendedAngle } : {}),
    ...(enigmaSignals ? { enigmaSignals } : {}),
    ...(rawExtraFields ? { rawExtraFields } : {}),
  };

  return Object.keys(merged).length > 0 ? merged : undefined;
}

export async function getLeadDetail(id: string, previewCrm?: CrmTarget) {
  const { leads, auditLogs, feedback, rules } = await loadWorkspaceData();
  const lead = leads.find((l) => l.id === id);
  if (!lead) return null;

  const leadAuditLogs = auditLogs
    .filter((a) => a.leadId === id)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const leadFeedback = feedback
    .filter((f) => f.leadId === id)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const contract = resolveActiveContract(rules, previewCrm);
  const crmBundle = buildCrmSyncBundle(lead, contract);

  return {
    lead,
    auditLogs: leadAuditLogs,
    feedback: leadFeedback,
    targetCrm: rules.targetCrm,
    crmBundle,
  };
}

export async function ingestLeads(
  input: IngestLeadInput | IngestPayload,
  options?: { dryRun?: boolean; platformHint?: string }
): Promise<{
  dryRun: boolean;
  results: IngestResult[];
  summary: {
    total: number;
    created: number;
    updated: number;
    dedupedNoop: number;
    suppressed: number;
    overwritesBlocked: number;
  };
}> {
  const dryRun = Boolean(options?.dryRun);
  const nowIso = new Date().toISOString();
  const payloadItems: IngestLeadInput[] =
    "leads" in input && Array.isArray(input.leads)
      ? input.leads.map((item) => ({
          ...item,
          source: item.source || input.source || "webhook",
          ...(options?.platformHint && !item.platform
            ? { platform: options.platformHint }
            : {}),
        }))
      : [
          {
            ...(input as IngestLeadInput),
            ...(options?.platformHint && !(input as IngestLeadInput).platform
              ? { platform: options.platformHint }
              : {}),
          },
        ];

  const { workspaceId, leads: loadedLeads, rules, suppressionEntries, auditLogs } =
    await loadWorkspaceData();
  const leads = dryRun ? [...loadedLeads] : loadedLeads;
  const useSupabase = !dryRun && isSupabaseConfigured();
  const activeContract = resolveActiveContract(rules);

  const results: IngestResult[] = [];
  let created = 0;
  let updated = 0;
  let dedupedNoop = 0;
  let suppressed = 0;
  let overwritesBlocked = 0;

  for (const rawItem of payloadItems) {
    const item: IngestLeadInput = rawItem.rawPayload
      ? {
          ...adaptVendorPayload(rawItem.rawPayload, rawItem.platform ?? options?.platformHint),
          ...rawItem,
          aiContext: mergeAiContext(
            adaptVendorPayload(rawItem.rawPayload, rawItem.platform ?? options?.platformHint)
              .aiContext,
            rawItem.aiContext,
            rawItem.platform ?? options?.platformHint
          ),
        }
      : rawItem;

    const source = (item.source || "webhook").trim();
    const incomingPlatform =
      item.platform ?? item.aiContext?.sourcePlatform ?? null;
    const verifiedAt = item.verifiedAt || nowIso;

    const normalizedEmail = normalizeEmail(item.email);
    const normalizedDomain =
      normalizeDomain(item.companyDomain) ??
      extractDomainFromEmail(normalizedEmail);

    const normFirst = normalizeName(item.firstName);
    const normLast = normalizeName(item.lastName);
    let normFull = normalizeName(item.fullName);
    if (!normFull) {
      normFull = [normFirst, normLast].filter(Boolean).join(" ");
    }
    const splitParts = normFull ? normFull.split(" ") : [];
    const finalFirst = normFirst || splitParts[0] || "";
    const finalLast =
      normLast || (splitParts.length > 1 ? splitParts.slice(1).join(" ") : "");

    const rawTitle = (item.jobTitle ?? "").trim();
    const titleInfo = normalizeTitle(rawTitle);
    const normalizedTitle =
      item.normalizedTitle !== undefined
        ? item.normalizedTitle
        : titleInfo.normalizedTitle;
    const seniority = item.seniority ?? titleInfo.seniority;
    const department = item.department ?? titleInfo.department;
    const normalizedCompanyName = normalizeName(item.companyName);

    // Deduplicate: email canonical first, then fullName + companyDomain
    const existingIdx = leads.findIndex((existing) => {
      if (normalizedEmail && existing.email?.toLowerCase() === normalizedEmail) {
        return true;
      }
      if (
        normFull &&
        normalizedDomain &&
        existing.fullName.toLowerCase() === normFull.toLowerCase() &&
        existing.companyDomain === normalizedDomain
      ) {
        return true;
      }
      return false;
    });

    const newAuditEntries: AuditLogEntry[] = [];

    if (existingIdx !== -1) {
      const existingLead = leads[existingIdx];
      const incomingFields: Partial<StagedLead> = {};
      if (finalFirst) incomingFields.firstName = finalFirst;
      if (finalLast) incomingFields.lastName = finalLast;
      if (normFull) incomingFields.fullName = normFull;
      if (normalizedEmail) incomingFields.email = normalizedEmail;
      if (item.emailStatus) incomingFields.emailStatus = item.emailStatus;
      if (item.phone && item.phone.trim()) incomingFields.phone = item.phone.trim();
      if (item.phoneScore !== undefined) {
        // Only update phoneScore if phone is not locked or source is sdr_manual
        if (!existingLead.fieldProvenance.phone?.lockedByHuman || source === "sdr_manual") {
          incomingFields.phoneScore = item.phoneScore;
        }
      }
      if (rawTitle) {
        incomingFields.jobTitle = rawTitle;
        incomingFields.normalizedTitle = normalizedTitle;
        incomingFields.seniority = seniority;
        incomingFields.department = department;
      }
      if (normalizedCompanyName) incomingFields.companyName = normalizedCompanyName;
      if (normalizedDomain) incomingFields.companyDomain = normalizedDomain;
      if (item.linkedinUrl && item.linkedinUrl.trim()) {
        incomingFields.linkedinUrl = item.linkedinUrl.trim();
      }
      if (item.signalReason && item.signalReason.trim()) {
        incomingFields.signalReason = item.signalReason.trim();
      }

      const incomingConfidence = item.confidenceScore ?? 80;
      const diffRes = applyFieldUpdates(
        existingLead,
        incomingFields,
        source,
        incomingConfidence,
        rules.fieldPolicies,
        item.fieldConfidences,
        nowIso
      );

      const newAttempts: EnrichmentAttempt[] = (item.attempts ?? []).map((a) => ({
        ...a,
        id: makeUuid(),
        leadId: existingLead.id,
      }));

      const fieldsUpdated = Object.keys(diffRes.changedDiff);
      const shouldUpdateVerifiedAt =
        fieldsUpdated.length > 0 ||
        (diffRes.blockedOverwrites.length === 0 &&
          Date.parse(verifiedAt) > Date.parse(existingLead.lastVerifiedAt));

      const mergedAiContext = mergeAiContext(
        existingLead.aiContext,
        item.aiContext,
        incomingPlatform
      );
      const nextSourcePlatform =
        incomingPlatform ?? existingLead.sourcePlatform ?? null;

      const candidateLead: StagedLead = {
        ...existingLead,
        ...diffRes.updatedFields,
        fieldProvenance: diffRes.fieldProvenance,
        attempts: [...newAttempts, ...existingLead.attempts],
        ...(nextSourcePlatform ? { sourcePlatform: nextSourcePlatform } : {}),
        ...(mergedAiContext ? { aiContext: mergedAiContext } : {}),
        lastVerifiedAt: shouldUpdateVerifiedAt
          ? verifiedAt
          : existingLead.lastVerifiedAt,
        updatedAt: nowIso,
      };

      // Recompute confidence if incoming confidence wasn't blocked and fields updated
      if (item.confidenceScore !== undefined && fieldsUpdated.length > 0) {
        candidateLead.confidenceScore = item.confidenceScore;
      }

      const evalRes = evaluatePromotionGates(
        candidateLead,
        rules,
        suppressionEntries
      );
      const mapped = parameterizeLeadForCrm(candidateLead, activeContract);

      const finalLead: StagedLead = {
        ...candidateLead,
        status: evalRes.status,
        freshnessState: evalRes.freshnessState,
        confidenceScore: evalRes.confidenceScore,
        gateResults: evalRes.gateResults,
        crmMappedFields: mapped.mappedFields,
      };

      leads[existingIdx] = finalLead;

      if (diffRes.blockedOverwrites.length > 0) {
        overwritesBlocked += diffRes.blockedOverwrites.length;
        const blockedDiff: Record<string, { before: unknown; after: unknown }> = {};
        for (const blk of diffRes.blockedOverwrites) {
          const prevVal = (existingLead as unknown as Record<string, unknown>)[blk.field];
          const attemptedVal = (incomingFields as Record<string, unknown>)[blk.field];
          blockedDiff[blk.field] = {
            before: prevVal ?? null,
            after: `${String(attemptedVal)} (rejected: ${blk.reason})`,
          };
        }
        newAuditEntries.push(
          makeAuditEntry({
            leadId: finalLead.id,
            leadEmail: finalLead.email,
            action: "overwrite_blocked",
            actor: source,
            summary: `Blocked ${diffRes.blockedOverwrites.length} overwrite(s) on ${finalLead.fullName} (${diffRes.blockedOverwrites.map((b) => b.field).join(", ")}).`,
            diff: blockedDiff,
            createdAt: nowIso,
          })
        );
      }

      if (fieldsUpdated.length > 0) {
        newAuditEntries.push(
          makeAuditEntry({
            leadId: finalLead.id,
            leadEmail: finalLead.email,
            action: "field_updated",
            actor: source,
            summary: `Updated ${fieldsUpdated.join(", ")} on ${finalLead.fullName} from ${source}.`,
            diff: diffRes.changedDiff,
            createdAt: nowIso,
          })
        );
      }

      if (evalRes.status === "suppressed" && existingLead.status !== "suppressed") {
        newAuditEntries.push(
          makeAuditEntry({
            leadId: finalLead.id,
            leadEmail: finalLead.email,
            action: "suppressed",
            actor: "architer_suppression_guard",
            summary: `Suppressed ${finalLead.fullName} (${finalLead.email ?? finalLead.companyDomain}) on ingest.`,
            diff: {
              status: { before: existingLead.status, after: "suppressed" },
            },
            createdAt: nowIso,
          })
        );
      } else if (
        fieldsUpdated.length === 0 &&
        diffRes.blockedOverwrites.length === 0
      ) {
        newAuditEntries.push(
          makeAuditEntry({
            leadId: finalLead.id,
            leadEmail: finalLead.email,
            action: "ingested",
            actor: source,
            summary: `Deduplicated no-op ingest for ${finalLead.fullName} from ${source}.`,
            createdAt: nowIso,
          })
        );
      }

      let action: IngestResult["action"];
      if (evalRes.status === "suppressed") {
        action = "suppressed";
        suppressed += 1;
      } else if (fieldsUpdated.length > 0) {
        action = "updated";
        updated += 1;
      } else {
        action = "deduped_noop";
        dedupedNoop += 1;
      }

      if (useSupabase && workspaceId) {
        await upsertLeadInSupabase(workspaceId, finalLead);
        await insertAttemptsInSupabase(workspaceId, newAttempts);
        await insertAuditLogsInSupabase(workspaceId, newAuditEntries);
      } else if (!dryRun) {
        auditLogs.unshift(...newAuditEntries);
      }

      results.push({
        action,
        fieldsUpdated,
        overwritesBlocked: diffRes.blockedOverwrites,
        lead: finalLead,
        auditEntries: newAuditEntries,
      });
    } else {
      // Create new lead
      const leadId = makeUuid();
      const emailStatus = item.emailStatus ?? (normalizedEmail ? "unverified" : "invalid");
      const phone = item.phone?.trim() || null;
      const phoneScore = item.phoneScore ?? (phone ? 70 : 0);
      const linkedinUrl = item.linkedinUrl?.trim() || null;

      const fieldProvenance: Record<string, FieldProvenance> = {};
      const baseConf = item.confidenceScore ?? 85;
      const provEntries: Array<[string, string | null, number]> = [
        ["email", normalizedEmail, item.fieldConfidences?.email ?? baseConf],
        ["phone", phone, item.fieldConfidences?.phone ?? phoneScore],
        ["jobTitle", rawTitle || null, item.fieldConfidences?.jobTitle ?? baseConf],
        [
          "companyDomain",
          normalizedDomain,
          item.fieldConfidences?.companyDomain ?? baseConf,
        ],
        ["linkedinUrl", linkedinUrl, item.fieldConfidences?.linkedinUrl ?? baseConf],
      ];
      for (const [f, val, conf] of provEntries) {
        if (val) {
          fieldProvenance[f] = {
            field: f,
            value: val,
            source,
            confidence: conf,
            verifiedAt,
            lockedByHuman: source === "sdr_manual",
          };
        }
      }

      const newAttempts: EnrichmentAttempt[] = (item.attempts ?? []).map((a) => ({
        ...a,
        id: makeUuid(),
        leadId,
      }));

      const confidenceScore =
        item.confidenceScore ??
        computeCompositeConfidence({
          email: normalizedEmail,
          emailStatus,
          phone,
          phoneScore,
          normalizedTitle,
          seniority,
          companyDomain: normalizedDomain,
          linkedinUrl,
        });

      const initialAiContext = mergeAiContext(
        undefined,
        item.aiContext,
        incomingPlatform
      );

      const draftLead: StagedLead = {
        id: leadId,
        firstName: finalFirst,
        lastName: finalLast,
        fullName: normFull || normalizedEmail || "Unknown Lead",
        email: normalizedEmail,
        emailStatus,
        phone,
        phoneScore,
        jobTitle: rawTitle,
        normalizedTitle,
        seniority,
        department,
        companyName: normalizedCompanyName || normalizedDomain || "",
        companyDomain: normalizedDomain,
        linkedinUrl,
        confidenceScore,
        status: "staged",
        freshnessState: "fresh",
        lastVerifiedAt: verifiedAt,
        fieldProvenance,
        attempts: newAttempts,
        gateResults: [],
        ...(item.signalReason ? { signalReason: item.signalReason } : {}),
        ...(incomingPlatform ? { sourcePlatform: incomingPlatform } : {}),
        ...(initialAiContext ? { aiContext: initialAiContext } : {}),
        crmTarget: null,
        promotedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const evalRes = evaluatePromotionGates(draftLead, rules, suppressionEntries);
      const mapped = parameterizeLeadForCrm(draftLead, activeContract);
      const finalLead: StagedLead = {
        ...draftLead,
        status: evalRes.status,
        freshnessState: evalRes.freshnessState,
        confidenceScore: evalRes.confidenceScore,
        gateResults: evalRes.gateResults,
        crmMappedFields: mapped.mappedFields,
      };

      leads.unshift(finalLead);

      newAuditEntries.push(
        makeAuditEntry({
          leadId: finalLead.id,
          leadEmail: finalLead.email,
          action: "ingested",
          actor: source,
          summary: `Ingested ${finalLead.fullName} (${finalLead.companyDomain ?? "no domain"}) -> ${finalLead.status}.`,
          diff: {
            status: { before: null, after: finalLead.status },
            companyDomain: { before: item.companyDomain ?? null, after: normalizedDomain },
            normalizedTitle: { before: rawTitle || null, after: normalizedTitle },
          },
          createdAt: nowIso,
        })
      );

      if (finalLead.status === "suppressed") {
        newAuditEntries.push(
          makeAuditEntry({
            leadId: finalLead.id,
            leadEmail: finalLead.email,
            action: "suppressed",
            actor: "architer_suppression_guard",
            summary: `Blocked ${finalLead.fullName} at ingestion firewall (${finalLead.gateResults.find((g) => g.ruleKey === "suppression_check")?.reason ?? "suppressed"}).`,
            createdAt: nowIso,
          })
        );
        suppressed += 1;
      } else {
        if (finalLead.status === "quarantined") {
          newAuditEntries.push(
            makeAuditEntry({
              leadId: finalLead.id,
              leadEmail: finalLead.email,
              action: "quarantined",
              actor: "architer_gate_engine",
              summary: `Quarantined ${finalLead.fullName}: failed ${finalLead.gateResults.filter((g) => !g.passed).map((g) => g.label).join(", ")}.`,
              createdAt: nowIso,
            })
          );
        }
        created += 1;
      }

      if (useSupabase && workspaceId) {
        await upsertLeadInSupabase(workspaceId, finalLead);
        await insertAttemptsInSupabase(workspaceId, newAttempts);
        await insertAuditLogsInSupabase(workspaceId, newAuditEntries);
      } else if (!dryRun) {
        auditLogs.unshift(...newAuditEntries);
      }

      results.push({
        action: finalLead.status === "suppressed" ? "suppressed" : "created",
        fieldsUpdated: [
          "fullName",
          ...(normalizedEmail ? ["email"] : []),
          ...(phone ? ["phone"] : []),
          ...(normalizedDomain ? ["companyDomain"] : []),
          ...(normalizedTitle ? ["normalizedTitle"] : []),
        ],
        overwritesBlocked: [],
        lead: finalLead,
        auditEntries: newAuditEntries,
      });
    }
  }

  return {
    dryRun,
    results,
    summary: {
      total: payloadItems.length,
      created,
      updated,
      dedupedNoop,
      suppressed,
      overwritesBlocked,
    },
  };
}

export async function promoteLead(
  id: string,
  requestedCrm?: CrmTarget,
  actor = "revops_admin"
): Promise<
  | { ok: false; statusCode: 404 | 422; error: string; gateResults?: StagedLead["gateResults"] }
  | {
      ok: true;
      lead: StagedLead;
      crmPayload: Record<string, unknown>;
      crmBundle: CrmSyncBundle;
      targetCrm: CrmTarget;
      auditEntry: AuditLogEntry;
    }
> {
  const { workspaceId, leads, rules, suppressionEntries, auditLogs } =
    await loadWorkspaceData();
  const idx = leads.findIndex((l) => l.id === id);
  if (idx === -1) {
    return { ok: false, statusCode: 404, error: "Lead not found" };
  }

  const existingLead = leads[idx];
  const targetCrm = requestedCrm ?? rules.targetCrm;
  const effectiveContract = resolveActiveContract(rules, targetCrm);
  const evalRes = evaluatePromotionGates(
    existingLead,
    { ...rules, targetCrm, crmSchemaContract: effectiveContract },
    suppressionEntries
  );

  const hasBlockerFailure = evalRes.gateResults.some(
    (g) => g.severity === "blocker" && !g.passed
  );

  if (evalRes.status === "suppressed" || evalRes.status === "stale" || hasBlockerFailure) {
    // Persist updated gate status if changed
    const updatedLead: StagedLead = {
      ...existingLead,
      status: evalRes.status,
      freshnessState: evalRes.freshnessState,
      gateResults: evalRes.gateResults,
      updatedAt: new Date().toISOString(),
    };
    leads[idx] = updatedLead;
    if (isSupabaseConfigured() && workspaceId) {
      await upsertLeadInSupabase(workspaceId, updatedLead);
    }
    return {
      ok: false,
      statusCode: 422,
      error:
        evalRes.status === "suppressed"
          ? "Promotion blocked: lead matches Suppression Firewall"
          : `Promotion blocked: lead failed governance gate(s) (${evalRes.status})`,
      gateResults: evalRes.gateResults,
    };
  }

  const nowIso = new Date().toISOString();
  const crmBundle = buildCrmSyncBundle(existingLead, effectiveContract);
  const promotedLead: StagedLead = {
    ...existingLead,
    status: "promoted",
    freshnessState: evalRes.freshnessState,
    confidenceScore: evalRes.confidenceScore,
    gateResults: evalRes.gateResults,
    crmMappedFields: crmBundle.mappedFields,
    crmTarget: targetCrm,
    promotedAt: nowIso,
    updatedAt: nowIso,
  };

  leads[idx] = promotedLead;
  const crmPayload = buildCrmPayload(promotedLead, targetCrm, effectiveContract);

  const auditEntry = makeAuditEntry({
    leadId: promotedLead.id,
    leadEmail: promotedLead.email,
    action: "promoted_crm",
    actor,
    summary: `Promoted ${promotedLead.fullName} to ${targetCrm.toUpperCase()} after passing all governance gates.`,
    diff: {
      status: { before: existingLead.status, after: "promoted" },
      crmTarget: { before: existingLead.crmTarget ?? null, after: targetCrm },
    },
    createdAt: nowIso,
  });

  if (isSupabaseConfigured() && workspaceId) {
    await upsertLeadInSupabase(workspaceId, promotedLead);
    await insertAuditLogsInSupabase(workspaceId, [auditEntry]);
    const client = await getSupabaseServerClient();
    if (client) {
      const { error: promoErr } = await client.from("crm_promotions").insert({
        id: makeUuid(),
        workspace_id: workspaceId,
        lead_id: promotedLead.id,
        crm_target: targetCrm,
        promotion_status: "succeeded",
        payload_snapshot: crmPayload,
        gate_snapshot: Array.isArray(evalRes.gateResults)
          ? evalRes.gateResults
          : [],
        promoted_by: actor.trim() || "revops_admin",
        promoted_at: nowIso,
      });
      if (promoErr) throw promoErr;
    }
  } else {
    auditLogs.unshift(auditEntry);
    getDemoStore().promotions.unshift({
      id: makeUuid(),
      leadId: promotedLead.id,
      crmTarget: targetCrm,
      payloadSnapshot: crmPayload,
      promotedBy: actor,
      promotedAt: nowIso,
    });
  }

  return {
    ok: true,
    lead: promotedLead,
    crmPayload,
    crmBundle,
    targetCrm,
    auditEntry,
  };
}

export async function lockLeadField(
  id: string,
  input: {
    field: string;
    locked: boolean;
    value?: string | null;
    lockedBy?: string;
  }
): Promise<{ lead: StagedLead; auditEntry: AuditLogEntry } | null> {
  const { workspaceId, leads, rules, suppressionEntries, auditLogs } =
    await loadWorkspaceData();
  const idx = leads.findIndex((l) => l.id === id);
  if (idx === -1) return null;

  const existingLead = leads[idx];
  const nowIso = new Date().toISOString();
  const actor = input.lockedBy?.trim() || "Human Reviewer";
  const field = input.field.trim();
  const existingProv = existingLead.fieldProvenance[field];
  const previousValue =
    (existingLead as unknown as Record<string, unknown>)[field] ??
    existingProv?.value ??
    null;

  const nextValue =
    input.value !== undefined && input.value !== null && input.value.trim() !== ""
      ? input.value.trim()
      : (previousValue as string | null);

  const updatedLead: StagedLead = {
    ...existingLead,
    ...(input.value !== undefined && input.value !== null && input.value.trim() !== ""
      ? { [field]: nextValue }
      : {}),
    fieldProvenance: {
      ...existingLead.fieldProvenance,
      [field]: {
        field,
        value: nextValue,
        source: input.value ? "sdr_manual" : (existingProv?.source ?? "sdr_manual"),
        confidence: input.locked ? 99 : (existingProv?.confidence ?? 85),
        verifiedAt: nowIso,
        lockedByHuman: input.locked,
        ...(input.locked ? { lockedBy: actor } : {}),
      },
    },
    updatedAt: nowIso,
  };

  if (field === "phone" && nextValue && input.locked) {
    updatedLead.phoneScore = Math.max(updatedLead.phoneScore, 96);
    updatedLead.lastVerifiedAt = nowIso;
  }

  const evalRes = evaluatePromotionGates(updatedLead, rules, suppressionEntries);
  updatedLead.status = evalRes.status;
  updatedLead.freshnessState = evalRes.freshnessState;
  updatedLead.confidenceScore = evalRes.confidenceScore;
  updatedLead.gateResults = evalRes.gateResults;

  leads[idx] = updatedLead;

  const auditEntry = makeAuditEntry({
    leadId: updatedLead.id,
    leadEmail: updatedLead.email,
    action: "field_locked",
    actor,
    summary: input.locked
      ? `Locked field "${field}" on ${updatedLead.fullName} (Human Verified).`
      : `Unlocked field "${field}" on ${updatedLead.fullName}.`,
    diff: {
      [`${field}.lockedByHuman`]: {
        before: existingProv?.lockedByHuman ?? false,
        after: input.locked,
      },
      ...(nextValue !== previousValue
        ? { [field]: { before: previousValue, after: nextValue } }
        : {}),
    },
    createdAt: nowIso,
  });

  if (isSupabaseConfigured() && workspaceId) {
    await upsertLeadInSupabase(workspaceId, updatedLead);
    await insertAuditLogsInSupabase(workspaceId, [auditEntry]);
  } else {
    auditLogs.unshift(auditEntry);
  }

  return { lead: updatedLead, auditEntry };
}

export async function submitSdrFeedback(
  id: string,
  input: {
    flagType: SdrFlagType;
    note: string;
    reportedBy?: string;
    newPhone?: string;
  }
): Promise<{
  lead: StagedLead;
  feedback: SdrFeedback;
  auditEntry: AuditLogEntry;
  suppressionAdded?: SuppressionEntry;
} | null> {
  const { workspaceId, leads, rules, suppressionEntries, auditLogs, feedback } =
    await loadWorkspaceData();
  const idx = leads.findIndex((l) => l.id === id);
  if (idx === -1) return null;

  const existingLead = leads[idx];
  const nowIso = new Date().toISOString();
  const actor = input.reportedBy?.trim() || "SDR Rep";

  const fbEntry: SdrFeedback = {
    id: makeUuid(),
    leadId: existingLead.id,
    flagType: input.flagType,
    note: input.note.trim(),
    reportedBy: actor,
    resolved: input.flagType === "verified_direct_dial",
    createdAt: nowIso,
  };

  let nextLead: StagedLead = { ...existingLead, updatedAt: nowIso };
  let suppressionAdded: SuppressionEntry | undefined;
  const extraAuditEntries: AuditLogEntry[] = [];

  if (input.flagType === "left_company") {
    const staleDate = new Date(
      Date.now() - (rules.maxFreshnessDays + 15) * 24 * 60 * 60 * 1000
    ).toISOString();
    nextLead.lastVerifiedAt = staleDate;
    const evalRes = evaluatePromotionGates(nextLead, rules, suppressionEntries);
    nextLead = {
      ...nextLead,
      status: "stale",
      freshnessState: "stale",
      gateResults: evalRes.gateResults,
    };
  } else if (input.flagType === "existing_customer") {
    const matchType: SuppressionMatchType = existingLead.companyDomain
      ? "domain"
      : "email";
    const matchValue = (
      existingLead.companyDomain ??
      existingLead.email ??
      ""
    )
      .trim()
      .toLowerCase();

    if (matchValue) {
      const existingSup = suppressionEntries.find(
        (s) => s.matchType === matchType && s.matchValue === matchValue
      );
      if (!existingSup) {
        suppressionAdded = {
          id: makeUuid(),
          matchType,
          matchValue,
          reason: "existing_customer",
          source: `sdr_feedback:${actor}`,
          createdAt: nowIso,
        };
        suppressionEntries.unshift(suppressionAdded);

        if (isSupabaseConfigured() && workspaceId) {
          const client = await getSupabaseServerClient();
          if (client) {
            const { error: supErr } = await client
              .from("suppression_entries")
              .upsert(
                {
                  id: suppressionAdded.id,
                  workspace_id: workspaceId,
                  match_type: suppressionAdded.matchType,
                  match_value: suppressionAdded.matchValue,
                  reason: suppressionAdded.reason,
                  source: suppressionAdded.source,
                  created_at: suppressionAdded.createdAt,
                },
                { onConflict: "workspace_id,match_type,match_value" }
              );
            if (supErr) throw supErr;
          }
        }
      }
    }

    const evalRes = evaluatePromotionGates(nextLead, rules, suppressionEntries);
    nextLead = {
      ...nextLead,
      status: "suppressed",
      freshnessState: evalRes.freshnessState,
      gateResults: evalRes.gateResults,
    };
    extraAuditEntries.push(
      makeAuditEntry({
        leadId: nextLead.id,
        leadEmail: nextLead.email,
        action: "suppressed",
        actor,
        summary: `Suppressed ${nextLead.fullName} after SDR flagged existing_customer.`,
        diff: { status: { before: existingLead.status, after: "suppressed" } },
        createdAt: nowIso,
      })
    );
  } else if (input.flagType === "dead_number") {
    const prevProv = nextLead.fieldProvenance.phone;
    nextLead.phoneScore = 0;
    if (prevProv) {
      nextLead.fieldProvenance = {
        ...nextLead.fieldProvenance,
        phone: {
          ...prevProv,
          confidence: 0,
          lockedByHuman: false,
          verifiedAt: nowIso,
        },
      };
    }
    const evalRes = evaluatePromotionGates(nextLead, rules, suppressionEntries);
    nextLead = {
      ...nextLead,
      status: "quarantined",
      freshnessState: evalRes.freshnessState,
      gateResults: evalRes.gateResults,
    };
  } else if (input.flagType === "wrong_icp") {
    const evalRes = evaluatePromotionGates(nextLead, rules, suppressionEntries);
    nextLead = {
      ...nextLead,
      status: "quarantined",
      freshnessState: evalRes.freshnessState,
      gateResults: [
        {
          ruleKey: "sdr_icp_check",
          label: "SDR ICP Fit Check",
          passed: false,
          severity: "blocker",
          reason: input.note.trim() || "Flagged as wrong ICP by SDR",
        },
        ...evalRes.gateResults,
      ],
    };
  } else if (input.flagType === "verified_direct_dial") {
    const phoneVal = input.newPhone?.trim() || nextLead.phone;
    nextLead.phone = phoneVal;
    nextLead.phoneScore = 98;
    nextLead.lastVerifiedAt = nowIso;
    nextLead.fieldProvenance = {
      ...nextLead.fieldProvenance,
      phone: {
        field: "phone",
        value: phoneVal,
        source: "sdr_manual",
        confidence: 99,
        verifiedAt: nowIso,
        lockedByHuman: true,
        lockedBy: actor,
      },
    };
    const evalRes = evaluatePromotionGates(nextLead, rules, suppressionEntries);
    nextLead = {
      ...nextLead,
      status: evalRes.status,
      freshnessState: evalRes.freshnessState,
      confidenceScore: Math.max(evalRes.confidenceScore, 90),
      gateResults: evalRes.gateResults,
    };
  }

  leads[idx] = nextLead;
  feedback.unshift(fbEntry);

  const auditEntry = makeAuditEntry({
    leadId: nextLead.id,
    leadEmail: nextLead.email,
    action: "sdr_flagged",
    actor,
    summary: `SDR flagged "${input.flagType}" on ${nextLead.fullName}: ${input.note.trim() || "No note"}. Routed status ${existingLead.status} -> ${nextLead.status}.`,
    diff: {
      status: { before: existingLead.status, after: nextLead.status },
      ...(existingLead.phone !== nextLead.phone
        ? { phone: { before: existingLead.phone, after: nextLead.phone } }
        : {}),
      ...(existingLead.phoneScore !== nextLead.phoneScore
        ? { phoneScore: { before: existingLead.phoneScore, after: nextLead.phoneScore } }
        : {}),
    },
    createdAt: nowIso,
  });

  if (isSupabaseConfigured() && workspaceId) {
    await upsertLeadInSupabase(workspaceId, nextLead);
    await insertAuditLogsInSupabase(workspaceId, [auditEntry, ...extraAuditEntries]);
    const client = await getSupabaseServerClient();
    if (client) {
      const { error: fbErr } = await client.from("sdr_feedback").insert({
        id: fbEntry.id,
        workspace_id: workspaceId,
        lead_id: fbEntry.leadId,
        flag_type: fbEntry.flagType,
        note: fbEntry.note,
        reported_by: fbEntry.reportedBy.trim() || "SDR Rep",
        resolved: fbEntry.resolved,
        resolved_at: fbEntry.resolved ? nowIso : null,
        created_at: fbEntry.createdAt,
      });
      if (fbErr) throw fbErr;
    }
  } else {
    auditLogs.unshift(...extraAuditEntries, auditEntry);
  }

  return {
    lead: nextLead,
    feedback: fbEntry,
    auditEntry,
    ...(suppressionAdded ? { suppressionAdded } : {}),
  };
}

export async function getGovernanceRules() {
  const { rules } = await loadWorkspaceData();
  return { rules };
}

export async function getCrmSchema() {
  const { rules } = await loadWorkspaceData();
  const contract = resolveActiveContract(rules);
  const availableCrms: CrmTarget[] = [
    "hubspot",
    "salesforce",
    "pipedrive",
    "attio",
    "zoho",
  ];
  return {
    contract,
    availableCrms,
    defaults: DEFAULT_CRM_CONTRACTS,
  };
}

export async function updateCrmSchema(
  input: { presetCrm?: CrmTarget; contract?: CrmSchemaContract },
  actor = "revops_admin"
) {
  const nextContract: CrmSchemaContract = input.contract
    ? input.contract
    : DEFAULT_CRM_CONTRACTS[input.presetCrm ?? "hubspot"];
  const { rules, auditEntry } = await updateGovernanceRules(
    {
      targetCrm: nextContract.crm,
      crmSchemaContract: nextContract,
    },
    actor
  );
  return {
    contract: resolveActiveContract(rules),
    auditEntry,
  };
}

export async function updateGovernanceRules(
  patch: Partial<GovernanceRuleConfig>,
  actor = "revops_admin"
) {
  const { workspaceId, rules, auditLogs } = await loadWorkspaceData();
  const nowIso = new Date().toISOString();

  const before = { ...rules, fieldPolicies: { ...rules.fieldPolicies } };
  const resolvedTargetCrm = patch.targetCrm ?? rules.targetCrm;
  const resolvedContract =
    patch.crmSchemaContract ??
    (patch.targetCrm && rules.crmSchemaContract?.crm !== patch.targetCrm
      ? DEFAULT_CRM_CONTRACTS[patch.targetCrm]
      : rules.crmSchemaContract ?? DEFAULT_CRM_CONTRACTS[resolvedTargetCrm]);

  const nextRules: GovernanceRuleConfig = {
    ...rules,
    ...patch,
    targetCrm: resolvedTargetCrm,
    crmSchemaContract: resolvedContract,
    fieldPolicies: {
      ...rules.fieldPolicies,
      ...(patch.fieldPolicies ?? {}),
    },
  };

  const diff: Record<string, { before: unknown; after: unknown }> = {};
  for (const key of Object.keys(nextRules) as Array<keyof GovernanceRuleConfig>) {
    if (JSON.stringify(before[key]) !== JSON.stringify(nextRules[key])) {
      diff[key] = { before: before[key], after: nextRules[key] };
    }
  }

  const auditEntry = makeAuditEntry({
    action: "rule_updated",
    actor,
    summary: `Updated workspace governance rules (${Object.keys(diff).join(", ") || "no changes"}).`,
    diff,
    createdAt: nowIso,
  });

  if (isSupabaseConfigured() && workspaceId) {
    const client = await getSupabaseServerClient();
    if (client) {
      const maxFreshnessDays = Math.max(1, Math.round(nextRules.maxFreshnessDays));
      const agingThresholdDays = Math.max(
        1,
        Math.min(maxFreshnessDays, Math.round(nextRules.agingThresholdDays))
      );
      const { error: rulesErr } = await client
        .from("governance_rules")
        .upsert(
          {
            workspace_id: workspaceId,
            require_verified_email: Boolean(nextRules.requireVerifiedEmail),
            block_catch_all_emails: Boolean(nextRules.blockCatchAllEmails),
            min_phone_score: Math.max(
              0,
              Math.min(100, Math.round(nextRules.minPhoneScore))
            ),
            min_confidence_score: Math.max(
              0,
              Math.min(100, Math.round(nextRules.minConfidenceScore))
            ),
            max_freshness_days: maxFreshnessDays,
            aging_threshold_days: agingThresholdDays,
            block_suppressed_domains: Boolean(nextRules.blockSuppressedDomains),
            require_normalized_title: Boolean(nextRules.requireNormalizedTitle),
            target_crm: nextRules.targetCrm,
            field_policies: nextRules.fieldPolicies,
            crm_schema_contract:
              nextRules.crmSchemaContract ??
              DEFAULT_CRM_CONTRACTS[nextRules.targetCrm],
          },
          { onConflict: "workspace_id" }
        );
      if (rulesErr) throw rulesErr;
    }
    await insertAuditLogsInSupabase(workspaceId, [auditEntry]);
  } else {
    getDemoStore().rules = nextRules;
    auditLogs.unshift(auditEntry);
  }

  return { rules: nextRules, auditEntry };
}

export async function evaluateAllLeads(actor = "architer_gate_engine") {
  const { workspaceId, leads, rules, suppressionEntries, auditLogs } =
    await loadWorkspaceData();
  const nowIso = new Date().toISOString();
  const transitions: Array<{
    leadId: string;
    fullName: string;
    email: string | null;
    before: LeadStatus;
    after: LeadStatus;
  }> = [];
  const newAuditEntries: AuditLogEntry[] = [];

  for (let i = 0; i < leads.length; i++) {
    const lead = leads[i];
    const evalRes = evaluatePromotionGates(lead, rules, suppressionEntries);
    const statusChanged = evalRes.status !== lead.status;

    const updatedLead: StagedLead = {
      ...lead,
      status: evalRes.status,
      freshnessState: evalRes.freshnessState,
      confidenceScore: evalRes.confidenceScore,
      gateResults: evalRes.gateResults,
      updatedAt: statusChanged ? nowIso : lead.updatedAt,
    };
    leads[i] = updatedLead;

    if (statusChanged) {
      transitions.push({
        leadId: lead.id,
        fullName: lead.fullName,
        email: lead.email,
        before: lead.status,
        after: evalRes.status,
      });

      const entry = makeAuditEntry({
        leadId: lead.id,
        leadEmail: lead.email,
        action: "gate_evaluated",
        actor,
        summary: `Re-evaluated ${lead.fullName}: ${lead.status} -> ${evalRes.status}.`,
        diff: { status: { before: lead.status, after: evalRes.status } },
        createdAt: nowIso,
      });
      newAuditEntries.push(entry);
    }

    if (isSupabaseConfigured() && workspaceId && statusChanged) {
      await upsertLeadInSupabase(workspaceId, updatedLead);
    }
  }

  if (newAuditEntries.length > 0) {
    if (isSupabaseConfigured() && workspaceId) {
      await insertAuditLogsInSupabase(workspaceId, newAuditEntries);
    } else {
      auditLogs.unshift(...newAuditEntries);
    }
  }

  const counts = countByStatus(leads);

  return {
    evaluated: leads.length,
    transitions,
    summary: {
      totalEvaluated: leads.length,
      transitionsCount: transitions.length,
      counts,
    },
  };
}

export async function listSuppressionEntries() {
  const { suppressionEntries } = await loadWorkspaceData();
  return { entries: suppressionEntries };
}

export async function addSuppressionEntry(input: {
  matchType: SuppressionMatchType;
  matchValue: string;
  reason: SuppressionReason;
  source?: string;
}) {
  const { workspaceId, leads, rules, suppressionEntries, auditLogs } =
    await loadWorkspaceData();
  const nowIso = new Date().toISOString();

  const normalizedValue =
    input.matchType === "domain"
      ? (normalizeDomain(input.matchValue) ?? input.matchValue.trim().toLowerCase())
      : (normalizeEmail(input.matchValue) ?? input.matchValue.trim().toLowerCase());

  const existing = suppressionEntries.find(
    (e) => e.matchType === input.matchType && e.matchValue === normalizedValue
  );

  const entry: SuppressionEntry = existing ?? {
    id: makeUuid(),
    matchType: input.matchType,
    matchValue: normalizedValue,
    reason: input.reason,
    source: input.source?.trim() || "manual",
    createdAt: nowIso,
  };

  if (!existing) {
    suppressionEntries.unshift(entry);
    if (isSupabaseConfigured() && workspaceId) {
      const client = await getSupabaseServerClient();
      if (client) {
        const { error: supErr } = await client
          .from("suppression_entries")
          .upsert(
            {
              id: entry.id,
              workspace_id: workspaceId,
              match_type: entry.matchType,
              match_value: entry.matchValue,
              reason: entry.reason,
              source: entry.source,
              created_at: entry.createdAt,
            },
            { onConflict: "workspace_id,match_type,match_value" }
          );
        if (supErr) throw supErr;
      }
    }
  }

  // Sweep matching leads immediately
  let suppressedLeadsCount = 0;
  const sweepAudits: AuditLogEntry[] = [];

  for (let i = 0; i < leads.length; i++) {
    const lead = leads[i];
    const evalRes = evaluatePromotionGates(lead, rules, suppressionEntries);
    if (evalRes.status === "suppressed" && lead.status !== "suppressed") {
      suppressedLeadsCount += 1;
      const updatedLead: StagedLead = {
        ...lead,
        status: "suppressed",
        freshnessState: evalRes.freshnessState,
        gateResults: evalRes.gateResults,
        updatedAt: nowIso,
      };
      leads[i] = updatedLead;
      const audit = makeAuditEntry({
        leadId: lead.id,
        leadEmail: lead.email,
        action: "suppressed",
        actor: entry.source,
        summary: `Suppressed ${lead.fullName} after adding ${entry.matchType} rule "${entry.matchValue}" (${entry.reason}).`,
        diff: { status: { before: lead.status, after: "suppressed" } },
        createdAt: nowIso,
      });
      sweepAudits.push(audit);
      if (isSupabaseConfigured() && workspaceId) {
        await upsertLeadInSupabase(workspaceId, updatedLead);
      }
    }
  }

  if (sweepAudits.length > 0) {
    if (isSupabaseConfigured() && workspaceId) {
      await insertAuditLogsInSupabase(workspaceId, sweepAudits);
    } else {
      auditLogs.unshift(...sweepAudits);
    }
  }

  return { entry, suppressedLeadsCount };
}

export async function deleteSuppressionEntry(id: string) {
  if (isSupabaseConfigured()) {
    const client = await getSupabaseServerClient();
    const workspaceId = await resolveSupabaseWorkspaceId();
    if (client) {
      const { data, error } = await client
        .from("suppression_entries")
        .delete()
        .eq("id", id)
        .eq("workspace_id", workspaceId)
        .select("id");
      if (error) throw error;
      return { deleted: (data?.length ?? 0) > 0 };
    }
  }

  const store = getDemoStore();
  const idx = store.suppressionEntries.findIndex((e) => e.id === id);
  if (idx === -1) return { deleted: false };
  store.suppressionEntries.splice(idx, 1);
  return { deleted: true };
}

export async function listAuditLogs(filters?: {
  action?: string | null;
  q?: string | null;
}) {
  const { auditLogs } = await loadWorkspaceData();
  let logs = [...auditLogs];

  const action = filters?.action?.trim().toLowerCase();
  if (action && action !== "all") {
    logs = logs.filter((l) => l.action === action);
  }

  const q = filters?.q?.trim().toLowerCase();
  if (q) {
    logs = logs.filter((l) =>
      [l.summary, l.actor, l.leadEmail ?? "", l.action]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }

  logs.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  return { logs };
}
