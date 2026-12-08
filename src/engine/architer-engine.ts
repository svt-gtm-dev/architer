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
  ProspectingPlatformInfo,
  SdrFeedback,
  SdrFlagType,
  StagedLead,
  SuppressionEntry,
  SuppressionMatchType,
  SuppressionReason,
} from "../types/architer.js";
import {
  buildCrmSyncBundle,
  DEFAULT_CRM_CONTRACTS,
  parameterizeLeadForCrm,
} from "../governance/crm-builders.js";
import { applyFieldUpdates } from "../governance/diff-engine.js";
import {
  computeCompositeConfidence,
  evaluatePromotionGates,
} from "../governance/gate-engine.js";
import {
  extractDomainFromEmail,
  normalizeDomain,
  normalizeEmail,
  normalizeName,
  normalizeTitle,
} from "../governance/normalize.js";
import {
  adaptVendorPayload,
  PROSPECTING_PLATFORMS,
} from "../governance/source-adapters.js";
import { FileStore, type VaultState, type VaultStore } from "../store/file-store.js";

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

function mergeAiContext(
  existing: AiProspectingContext | undefined,
  incoming: AiProspectingContext | undefined,
  platform: string | null
): AiProspectingContext | undefined {
  if (!existing && !incoming) return undefined;
  const uniq = (arr?: string[]) =>
    arr && arr.length > 0 ? Array.from(new Set(arr.filter(Boolean))) : undefined;

  return {
    sourcePlatform:
      incoming?.sourcePlatform ??
      platform ??
      existing?.sourcePlatform ??
      undefined,
    aiResearchSummary:
      incoming?.aiResearchSummary ?? existing?.aiResearchSummary,
    aiIcebreaker: incoming?.aiIcebreaker ?? existing?.aiIcebreaker,
    buyingSignals: uniq([
      ...(existing?.buyingSignals ?? []),
      ...(incoming?.buyingSignals ?? []),
    ]),
    painPoints: uniq([
      ...(existing?.painPoints ?? []),
      ...(incoming?.painPoints ?? []),
    ]),
    techStack: uniq([
      ...(existing?.techStack ?? []),
      ...(incoming?.techStack ?? []),
    ]),
    intentScore: incoming?.intentScore ?? existing?.intentScore,
    recommendedAngle: incoming?.recommendedAngle ?? existing?.recommendedAngle,
    enigmaSignals:
      existing?.enigmaSignals || incoming?.enigmaSignals
        ? {
            ...(existing?.enigmaSignals ?? {}),
            ...(incoming?.enigmaSignals ?? {}),
          }
        : undefined,
    rawExtraFields:
      existing?.rawExtraFields || incoming?.rawExtraFields
        ? {
            ...(existing?.rawExtraFields ?? {}),
            ...(incoming?.rawExtraFields ?? {}),
          }
        : undefined,
  };
}

function resolveContract(rules: GovernanceRuleConfig): CrmSchemaContract {
  const candidate = rules.crmSchemaContract;
  if (candidate && candidate.crm === rules.targetCrm) {
    return candidate;
  }
  return DEFAULT_CRM_CONTRACTS[rules.targetCrm] ?? DEFAULT_CRM_CONTRACTS.hubspot;
}

export interface ArchiterEngineOptions {
  vaultPath?: string;
  store?: VaultStore;
}

export class ArchiterEngine {
  public readonly store: VaultStore;

  constructor(options?: ArchiterEngineOptions) {
    this.store = options?.store ?? new FileStore(options?.vaultPath);
  }

  public init(options?: { seed?: boolean; force?: boolean; now?: Date }) {
    const state = this.store.init(options);
    return {
      vaultPath: this.store.location,
      seeded: Boolean(options?.seed),
      totalLeads: state.leads.length,
      targetCrm: state.rules.targetCrm,
    };
  }

  private loadState(): VaultState {
    return this.store.load();
  }

  private saveState(state: VaultState): void {
    this.store.save(state);
  }

  public getOverview() {
    const { leads, rules, auditLogs } = this.loadState();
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
      storageMode: "local_vault" as const,
      vaultPath: this.store.location,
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
      recentAudit: auditLogs.slice(0, 10),
      rules,
    };
  }

  public listLeads(filters?: {
    status?: string;
    q?: string;
    freshness?: string;
    emailStatus?: string;
    sourcePlatform?: string;
  }) {
    const { leads } = this.loadState();
    const counts = countByStatus(leads);

    let filtered = leads;
    if (filters?.status && filters.status !== "all") {
      filtered = filtered.filter((l) => l.status === filters.status);
    }
    if (filters?.freshness && filters.freshness !== "all") {
      filtered = filtered.filter((l) => l.freshnessState === filters.freshness);
    }
    if (filters?.emailStatus && filters.emailStatus !== "all") {
      filtered = filtered.filter((l) => l.emailStatus === filters.emailStatus);
    }
    if (filters?.sourcePlatform && filters.sourcePlatform !== "all") {
      filtered = filtered.filter(
        (l) => l.sourcePlatform === filters.sourcePlatform
      );
    }
    if (filters?.q && filters.q.trim()) {
      const q = filters.q.trim().toLowerCase();
      filtered = filtered.filter(
        (l) =>
          l.fullName.toLowerCase().includes(q) ||
          (l.email ?? "").toLowerCase().includes(q) ||
          l.companyName.toLowerCase().includes(q) ||
          (l.companyDomain ?? "").toLowerCase().includes(q) ||
          l.jobTitle.toLowerCase().includes(q) ||
          (l.sourcePlatform ?? "").toLowerCase().includes(q)
      );
    }

    return {
      leads: filtered,
      total: filtered.length,
      counts,
    };
  }

  public getLeadDetail(id: string, previewCrm?: CrmTarget) {
    const { leads, auditLogs, feedback, rules } = this.loadState();
    const lead = leads.find((l) => l.id === id);
    if (!lead) return null;

    const effectiveCrm = previewCrm ?? rules.targetCrm;
    const contract =
      rules.crmSchemaContract && rules.crmSchemaContract.crm === effectiveCrm
        ? rules.crmSchemaContract
        : DEFAULT_CRM_CONTRACTS[effectiveCrm];

    const crmBundle: CrmSyncBundle = buildCrmSyncBundle(lead, contract);

    return {
      lead,
      auditLogs: auditLogs.filter((a) => a.leadId === id),
      feedback: feedback.filter((f) => f.leadId === id),
      targetCrm: effectiveCrm,
      crmBundle,
    };
  }

  public ingest(
    payload:
      | IngestLeadInput
      | IngestPayload
      | Record<string, unknown>,
    options?: { platform?: string; dryRun?: boolean; now?: Date }
  ): {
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
  } {
    const state = this.loadState();
    const { leads, rules, suppressionEntries, auditLogs } = state;
    const contract = resolveContract(rules);
    const now = options?.now ?? new Date();
    const nowIso = now.toISOString();
    const dryRun = Boolean(options?.dryRun);

    let items: IngestLeadInput[];
    if ("leads" in payload && Array.isArray(payload.leads)) {
      const parentSource =
        typeof payload.source === "string" ? payload.source : undefined;
      items = payload.leads.map((item) => {
        const coerced = adaptVendorPayload(
          item as unknown as Record<string, unknown>,
          options?.platform ?? item.platform ?? parentSource
        );
        return {
          ...coerced,
          source: coerced.source || parentSource || "webhook",
        };
      });
    } else {
      items = [
        adaptVendorPayload(
          payload as Record<string, unknown>,
          options?.platform ??
            (typeof (payload as IngestLeadInput).platform === "string"
              ? (payload as IngestLeadInput).platform
              : undefined)
        ),
      ];
    }

    const results: IngestResult[] = [];
    let created = 0;
    let updated = 0;
    let dedupedNoop = 0;
    let suppressed = 0;
    let overwritesBlockedCount = 0;

    for (const rawItem of items) {
      const source = rawItem.source?.trim() || "webhook";
      const platform =
        rawItem.platform?.trim() ||
        rawItem.aiContext?.sourcePlatform?.trim() ||
        options?.platform?.trim() ||
        null;

      const email = normalizeEmail(rawItem.email);
      const firstName = normalizeName(rawItem.firstName) || "";
      const lastName = normalizeName(rawItem.lastName) || "";
      const fullName =
        normalizeName(rawItem.fullName) ||
        [firstName, lastName].filter(Boolean).join(" ").trim() ||
        email ||
        "Unknown Lead";

      const domainFromInput = normalizeDomain(rawItem.companyDomain);
      const companyDomain = domainFromInput ?? extractDomainFromEmail(email);
      const rawJobTitle = rawItem.jobTitle?.trim() ?? "";
      const titleInfo = normalizeTitle(rawJobTitle);
      const normalizedTitle =
        rawItem.normalizedTitle?.trim() || titleInfo.normalizedTitle || null;
      const seniority =
        rawItem.seniority && rawItem.seniority !== "unknown"
          ? rawItem.seniority
          : titleInfo.seniority;
      const department =
        rawItem.department && rawItem.department !== "other"
          ? rawItem.department
          : titleInfo.department;
      const explicitCompanyName = normalizeName(rawItem.companyName);
      const companyName = explicitCompanyName || companyDomain || "";
      const linkedinUrl = rawItem.linkedinUrl?.trim() || null;
      const phone = rawItem.phone?.trim() || null;
      const phoneScore =
        typeof rawItem.phoneScore === "number"
          ? Math.min(100, Math.max(0, Math.round(rawItem.phoneScore)))
          : phone
            ? 75
            : 0;
      const emailStatus =
        rawItem.emailStatus ?? (email ? "unverified" : "invalid");
      const lastVerifiedAt = rawItem.verifiedAt ?? nowIso;

      const existingIdx = email
        ? leads.findIndex((l) => l.email?.toLowerCase() === email.toLowerCase())
        : leads.findIndex(
            (l) =>
              l.fullName.toLowerCase() === fullName.toLowerCase() &&
              Boolean(companyDomain) &&
              l.companyDomain === companyDomain
          );

      const newAttempts: EnrichmentAttempt[] = (rawItem.attempts ?? []).map(
        (a) => ({
          id: makeUuid(),
          leadId: existingIdx >= 0 ? leads[existingIdx].id : "pending",
          provider: a.provider,
          fieldTarget: a.fieldTarget,
          outcome: a.outcome,
          creditsCost: a.creditsCost,
          note: a.note,
          attemptedAt: a.attemptedAt || nowIso,
        })
      );

      if (existingIdx === -1) {
        const leadId = makeUuid();
        for (const a of newAttempts) a.leadId = leadId;

        const incomingConf =
          typeof rawItem.confidenceScore === "number"
            ? rawItem.confidenceScore
            : computeCompositeConfidence({
                email,
                emailStatus,
                phone,
                phoneScore,
                normalizedTitle,
                seniority,
                companyDomain,
                linkedinUrl,
              });

        const provenance: Record<string, FieldProvenance> = {};
        const trackFields: Array<[string, string | null]> = [
          ["email", email],
          ["phone", phone],
          ["jobTitle", rawJobTitle || null],
          ["normalizedTitle", normalizedTitle],
          ["companyName", companyName || null],
          ["companyDomain", companyDomain],
          ["linkedinUrl", linkedinUrl],
        ];
        for (const [field, val] of trackFields) {
          if (val) {
            provenance[field] = {
              field,
              value: val,
              source,
              confidence: rawItem.fieldConfidences?.[field] ?? incomingConf,
              verifiedAt: lastVerifiedAt,
              lockedByHuman: false,
            };
          }
        }

        const aiContext = mergeAiContext(undefined, rawItem.aiContext, platform);

        const candidate: StagedLead = {
          id: leadId,
          firstName,
          lastName,
          fullName,
          email,
          emailStatus,
          phone,
          phoneScore,
          jobTitle: rawJobTitle,
          normalizedTitle,
          seniority,
          department,
          companyName,
          companyDomain,
          linkedinUrl,
          confidenceScore: incomingConf,
          status: "staged",
          freshnessState: "fresh",
          lastVerifiedAt,
          fieldProvenance: provenance,
          attempts: newAttempts,
          gateResults: [],
          ...(rawItem.signalReason ? { signalReason: rawItem.signalReason } : {}),
          sourcePlatform: platform,
          ...(aiContext ? { aiContext } : {}),
          crmTarget: null,
          promotedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        const gateEval = evaluatePromotionGates(
          candidate,
          rules,
          suppressionEntries,
          now
        );
        const mapped = parameterizeLeadForCrm(candidate, contract);

        const finalLead: StagedLead = {
          ...candidate,
          status: gateEval.status,
          confidenceScore: gateEval.confidenceScore,
          freshnessState: gateEval.freshnessState,
          gateResults: gateEval.gateResults,
          crmMappedFields: mapped.mappedFields,
        };

        const newAuditEntries: AuditLogEntry[] = [
          makeAuditEntry({
            leadId: finalLead.id,
            leadEmail: finalLead.email,
            action: finalLead.status === "suppressed" ? "suppressed" : "ingested",
            actor: source,
            summary:
              finalLead.status === "suppressed"
                ? `Ingested and immediately suppressed ${finalLead.fullName} via Suppression Firewall`
                : `Ingested ${finalLead.fullName} from ${platform ?? source} -> evaluated as ${finalLead.status}`,
            diff: {
              status: { before: null, after: finalLead.status },
              confidenceScore: { before: null, after: finalLead.confidenceScore },
            },
            createdAt: nowIso,
          }),
        ];

        if (!dryRun) {
          leads.unshift(finalLead);
          auditLogs.unshift(...newAuditEntries);
        }

        if (finalLead.status === "suppressed") suppressed += 1;
        else created += 1;

        results.push({
          action: finalLead.status === "suppressed" ? "suppressed" : "created",
          fieldsUpdated: Object.keys(provenance),
          overwritesBlocked: [],
          lead: finalLead,
          auditEntries: newAuditEntries,
        });
      } else {
        const existing = leads[existingIdx];
        const incomingConf =
          typeof rawItem.confidenceScore === "number"
            ? rawItem.confidenceScore
            : computeCompositeConfidence({
                email: email ?? existing.email,
                emailStatus: rawItem.emailStatus ?? existing.emailStatus,
                phone: phone ?? existing.phone,
                phoneScore: rawItem.phoneScore ?? existing.phoneScore,
                normalizedTitle: normalizedTitle ?? existing.normalizedTitle,
                seniority:
                  seniority !== "unknown" ? seniority : existing.seniority,
                companyDomain: companyDomain ?? existing.companyDomain,
                linkedinUrl: linkedinUrl ?? existing.linkedinUrl,
              });

        const incomingFields: Partial<StagedLead> = {
          ...(firstName ? { firstName } : {}),
          ...(lastName ? { lastName } : {}),
          ...(rawItem.fullName ? { fullName } : {}),
          ...(email ? { email } : {}),
          ...(rawItem.emailStatus ? { emailStatus: rawItem.emailStatus } : {}),
          ...(phone ? { phone } : {}),
          ...(rawJobTitle ? { jobTitle: rawJobTitle } : {}),
          ...(normalizedTitle ? { normalizedTitle } : {}),
          ...(seniority !== "unknown" ? { seniority } : {}),
          ...(department !== "other" ? { department } : {}),
          ...(explicitCompanyName ? { companyName: explicitCompanyName } : {}),
          ...(companyDomain ? { companyDomain } : {}),
          ...(linkedinUrl ? { linkedinUrl } : {}),
          ...(rawItem.signalReason ? { signalReason: rawItem.signalReason } : {}),
        };

        const diffRes = applyFieldUpdates(
          existing,
          incomingFields,
          source,
          incomingConf,
          rules.fieldPolicies,
          rawItem.fieldConfidences,
          nowIso
        );

        const phoneWasUpdated = "phone" in diffRes.updatedFields;
        const mergedLead: StagedLead = {
          ...existing,
          ...diffRes.updatedFields,
          phoneScore: phoneWasUpdated
            ? phoneScore
            : Math.max(existing.phoneScore, rawItem.phoneScore ?? 0),
          fieldProvenance: diffRes.fieldProvenance,
          attempts: [...newAttempts, ...existing.attempts],
          sourcePlatform: platform ?? existing.sourcePlatform,
          aiContext: mergeAiContext(
            existing.aiContext,
            rawItem.aiContext,
            platform
          ),
          lastVerifiedAt:
            Object.keys(diffRes.changedDiff).length > 0
              ? lastVerifiedAt
              : existing.lastVerifiedAt,
          updatedAt: nowIso,
        };

        const gateEval = evaluatePromotionGates(
          mergedLead,
          rules,
          suppressionEntries,
          now
        );
        const mapped = parameterizeLeadForCrm(mergedLead, contract);

        const finalLead: StagedLead = {
          ...mergedLead,
          status: gateEval.status,
          confidenceScore: gateEval.confidenceScore,
          freshnessState: gateEval.freshnessState,
          gateResults: gateEval.gateResults,
          crmMappedFields: mapped.mappedFields,
        };

        const fieldsUpdated = Object.keys(diffRes.changedDiff);
        const newAuditEntries: AuditLogEntry[] = [];

        if (diffRes.blockedOverwrites.length > 0) {
          overwritesBlockedCount += diffRes.blockedOverwrites.length;
          const blockedDiff: Record<string, { before: unknown; after: unknown }> =
            {};
          for (const b of diffRes.blockedOverwrites) {
            blockedDiff[b.field] = {
              before:
                existing.fieldProvenance[b.field]?.value ??
                (existing as unknown as Record<string, unknown>)[b.field],
              after: `BLOCKED (${b.incomingSource}: ${b.reason})`,
            };
          }
          newAuditEntries.push(
            makeAuditEntry({
              leadId: finalLead.id,
              leadEmail: finalLead.email,
              action: "overwrite_blocked",
              actor: source,
              summary: `Blocked ${diffRes.blockedOverwrites.length} overwrite(s) on ${finalLead.fullName}: ${diffRes.blockedOverwrites
                .map((b) => `${b.field} (${b.reason})`)
                .join(", ")}`,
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
              action:
                finalLead.status === "suppressed" ? "suppressed" : "field_updated",
              actor: source,
              summary: `Updated ${fieldsUpdated.join(", ")} on ${finalLead.fullName} from ${platform ?? source}`,
              diff: diffRes.changedDiff,
              createdAt: nowIso,
            })
          );
        } else if (diffRes.blockedOverwrites.length === 0) {
          newAuditEntries.push(
            makeAuditEntry({
              leadId: finalLead.id,
              leadEmail: finalLead.email,
              action:
                finalLead.status === "suppressed" ? "suppressed" : "ingested",
              actor: source,
              summary: `Deduplicated incoming payload for ${finalLead.fullName} (no field changes)`,
              createdAt: nowIso,
            })
          );
        }

        if (!dryRun) {
          leads[existingIdx] = finalLead;
          auditLogs.unshift(...newAuditEntries);
        }

        let action: IngestResult["action"] = "deduped_noop";
        if (finalLead.status === "suppressed") {
          action = "suppressed";
          suppressed += 1;
        } else if (fieldsUpdated.length > 0) {
          action = "updated";
          updated += 1;
        } else {
          dedupedNoop += 1;
        }

        results.push({
          action,
          fieldsUpdated,
          overwritesBlocked: diffRes.blockedOverwrites,
          lead: finalLead,
          auditEntries: newAuditEntries,
        });
      }
    }

    if (!dryRun) {
      this.saveState(state);
    }

    return {
      dryRun,
      results,
      summary: {
        total: items.length,
        created,
        updated,
        dedupedNoop,
        suppressed,
        overwritesBlocked: overwritesBlockedCount,
      },
    };
  }

  public promoteLead(
    id: string,
    options?: {
      targetCrm?: CrmTarget;
      actor?: string;
      dryRun?: boolean;
      now?: Date;
    }
  ) {
    const state = this.loadState();
    const { leads, rules, suppressionEntries, auditLogs, promotions } = state;
    const idx = leads.findIndex((l) => l.id === id);
    if (idx === -1) {
      return { ok: false as const, status: 404, error: "Lead not found" };
    }

    const existing = leads[idx];
    const crm = options?.targetCrm ?? rules.targetCrm;
    const effectiveContract =
      rules.crmSchemaContract && rules.crmSchemaContract.crm === crm
        ? rules.crmSchemaContract
        : DEFAULT_CRM_CONTRACTS[crm];
    const effectiveRules: GovernanceRuleConfig = {
      ...rules,
      targetCrm: crm,
      crmSchemaContract: effectiveContract,
    };

    const now = options?.now ?? new Date();
    const gateEval = evaluatePromotionGates(
      existing,
      effectiveRules,
      suppressionEntries,
      now
    );

    const blockers = gateEval.gateResults.filter(
      (g) => !g.passed && g.severity === "blocker"
    );

    if (gateEval.status === "suppressed" || blockers.length > 0) {
      const updatedLead: StagedLead = {
        ...existing,
        status: gateEval.status,
        confidenceScore: gateEval.confidenceScore,
        freshnessState: gateEval.freshnessState,
        gateResults: gateEval.gateResults,
      };
      if (!options?.dryRun) {
        leads[idx] = updatedLead;
        this.saveState(state);
      }
      return {
        ok: false as const,
        status: 422,
        error:
          gateEval.status === "suppressed"
            ? "Promotion blocked: lead matched Suppression Firewall."
            : `Promotion blocked by ${blockers.length} governance gate(s): ${blockers
                .map((b) => b.label)
                .join(", ")}`,
        gateResults: gateEval.gateResults,
      };
    }

    const nowIso = now.toISOString();
    const actor = options?.actor ?? "architer_cli";
    const crmBundle = buildCrmSyncBundle(existing, effectiveContract);
    const crmPayload = crmBundle.mappedFields;

    const promotedLead: StagedLead = {
      ...existing,
      status: "promoted",
      confidenceScore: gateEval.confidenceScore,
      freshnessState: gateEval.freshnessState,
      gateResults: gateEval.gateResults,
      crmMappedFields: crmPayload,
      crmTarget: crm,
      promotedAt: nowIso,
      updatedAt: nowIso,
    };

    const auditEntry = makeAuditEntry({
      leadId: promotedLead.id,
      leadEmail: promotedLead.email,
      action: "promoted_crm",
      actor,
      summary: `Promoted ${promotedLead.fullName} to ${crm} with ${crmBundle.requests.length} API steps (Contact + AI Context Note).`,
      diff: {
        status: { before: existing.status, after: "promoted" },
        crmTarget: { before: existing.crmTarget ?? null, after: crm },
      },
      createdAt: nowIso,
    });

    if (!options?.dryRun) {
      leads[idx] = promotedLead;
      auditLogs.unshift(auditEntry);
      promotions.unshift({
        id: makeUuid(),
        leadId: promotedLead.id,
        crmTarget: crm,
        payloadSnapshot: crmPayload,
        promotedBy: actor,
        promotedAt: nowIso,
      });
      this.saveState(state);
    }

    return {
      ok: true as const,
      dryRun: Boolean(options?.dryRun),
      lead: promotedLead,
      crmPayload,
      crmBundle,
      targetCrm: crm,
      auditEntry,
    };
  }

  public lockLeadField(
    id: string,
    params: { field: string; locked: boolean; value?: string | null; lockedBy?: string }
  ) {
    const state = this.loadState();
    const { leads, rules, suppressionEntries, auditLogs } = state;
    const idx = leads.findIndex((l) => l.id === id);
    if (idx === -1) return null;

    const existing = leads[idx];
    const nowIso = new Date().toISOString();
    const actor = params.lockedBy?.trim() || "Human Reviewer";
    const prevProv = existing.fieldProvenance[params.field];
    const prevValue =
      (existing as unknown as Record<string, unknown>)[params.field] ??
      prevProv?.value ??
      null;

    const nextValue =
      params.value !== undefined
        ? params.value
        : prevValue === null
          ? null
          : String(prevValue);

    const nextProv: FieldProvenance = {
      field: params.field,
      value: nextValue === null ? null : String(nextValue),
      source: params.value !== undefined ? "sdr_manual" : prevProv?.source ?? "sdr_manual",
      confidence: params.locked ? 99 : prevProv?.confidence ?? 85,
      verifiedAt: nowIso,
      lockedByHuman: params.locked,
      ...(params.locked ? { lockedBy: actor } : {}),
    };

    const updatedCandidate: StagedLead = {
      ...existing,
      ...(params.value !== undefined && params.field === "phone"
        ? { phone: params.value, phoneScore: params.value ? 98 : 0 }
        : {}),
      ...(params.value !== undefined && params.field === "email"
        ? { email: params.value }
        : {}),
      ...(params.value !== undefined && params.field === "jobTitle"
        ? {
            jobTitle: params.value ?? "",
            ...normalizeTitle(params.value),
          }
        : {}),
      fieldProvenance: {
        ...existing.fieldProvenance,
        [params.field]: nextProv,
      },
      updatedAt: nowIso,
    };

    const gateEval = evaluatePromotionGates(
      updatedCandidate,
      rules,
      suppressionEntries
    );
    const updatedLead: StagedLead = {
      ...updatedCandidate,
      status: gateEval.status,
      confidenceScore: gateEval.confidenceScore,
      freshnessState: gateEval.freshnessState,
      gateResults: gateEval.gateResults,
    };

    const auditEntry = makeAuditEntry({
      leadId: updatedLead.id,
      leadEmail: updatedLead.email,
      action: "field_locked",
      actor,
      summary: params.locked
        ? `Locked "${params.field}" on ${updatedLead.fullName} (human-verified)`
        : `Unlocked "${params.field}" on ${updatedLead.fullName}`,
      diff: {
        [`${params.field}.lockedByHuman`]: {
          before: prevProv?.lockedByHuman ?? false,
          after: params.locked,
        },
        ...(params.value !== undefined
          ? { [params.field]: { before: prevValue, after: params.value } }
          : {}),
      },
      createdAt: nowIso,
    });

    leads[idx] = updatedLead;
    auditLogs.unshift(auditEntry);
    this.saveState(state);

    return { lead: updatedLead, auditEntry };
  }

  public submitSdrFeedback(
    id: string,
    params: {
      flagType: SdrFlagType;
      note: string;
      reportedBy?: string;
      newPhone?: string;
    }
  ) {
    const state = this.loadState();
    const { leads, rules, suppressionEntries, auditLogs, feedback } = state;
    const idx = leads.findIndex((l) => l.id === id);
    if (idx === -1) return null;

    const existing = leads[idx];
    const nowIso = new Date().toISOString();
    const actor = params.reportedBy?.trim() || "SDR Rep";
    let candidate: StagedLead = { ...existing, updatedAt: nowIso };
    let suppressionAdded: SuppressionEntry | undefined;
    const extraAuditEntries: AuditLogEntry[] = [];

    if (params.flagType === "left_company") {
      candidate = {
        ...candidate,
        status: "stale",
        freshnessState: "stale",
        lastVerifiedAt: new Date(
          Date.now() - (rules.maxFreshnessDays + 15) * 86400000
        ).toISOString(),
        signalReason: `SDR flagged left_company: ${params.note || "re-verification required"}`,
      };
    } else if (params.flagType === "dead_number") {
      candidate = {
        ...candidate,
        phoneScore: 0,
        fieldProvenance: {
          ...candidate.fieldProvenance,
          ...(candidate.fieldProvenance.phone
            ? {
                phone: {
                  ...candidate.fieldProvenance.phone,
                  lockedByHuman: false,
                  confidence: 0,
                  source: "sdr_dead_number_flag",
                  verifiedAt: nowIso,
                },
              }
            : {}),
        },
      };
    } else if (params.flagType === "existing_customer") {
      const matchType: SuppressionMatchType = existing.companyDomain
        ? "domain"
        : "email";
      const matchValue = (
        existing.companyDomain ??
        existing.email ??
        existing.id
      ).toLowerCase();
      const alreadySup = suppressionEntries.some(
        (s) => s.matchType === matchType && s.matchValue === matchValue
      );
      if (!alreadySup) {
        suppressionAdded = {
          id: makeUuid(),
          matchType,
          matchValue,
          reason: "existing_customer",
          source: `sdr_flag (${actor})`,
          createdAt: nowIso,
        };
        suppressionEntries.unshift(suppressionAdded);
      }
      candidate = { ...candidate, status: "suppressed" };
    } else if (params.flagType === "verified_direct_dial") {
      const dial = params.newPhone?.trim() || existing.phone;
      candidate = {
        ...candidate,
        phone: dial,
        phoneScore: dial ? 98 : existing.phoneScore,
        lastVerifiedAt: nowIso,
        fieldProvenance: {
          ...candidate.fieldProvenance,
          phone: {
            field: "phone",
            value: dial,
            source: "sdr_manual",
            confidence: 99,
            verifiedAt: nowIso,
            lockedByHuman: true,
            lockedBy: actor,
          },
        },
      };
    } else if (params.flagType === "wrong_icp") {
      candidate = {
        ...candidate,
        status: "quarantined",
        confidenceScore: Math.min(candidate.confidenceScore, 45),
      };
    }

    const gateEval = evaluatePromotionGates(
      candidate,
      rules,
      suppressionEntries
    );
    let nextStatus = gateEval.status;
    if (params.flagType === "wrong_icp" && nextStatus === "crm_ready") {
      nextStatus = "quarantined";
    }

    const nextLead: StagedLead = {
      ...candidate,
      status: nextStatus,
      confidenceScore:
        params.flagType === "wrong_icp"
          ? Math.min(gateEval.confidenceScore, 45)
          : gateEval.confidenceScore,
      freshnessState: gateEval.freshnessState,
      gateResults: gateEval.gateResults,
    };

    const fbEntry: SdrFeedback = {
      id: makeUuid(),
      leadId: nextLead.id,
      flagType: params.flagType,
      note: params.note,
      reportedBy: actor,
      resolved: params.flagType === "verified_direct_dial",
      createdAt: nowIso,
    };

    const auditEntry = makeAuditEntry({
      leadId: nextLead.id,
      leadEmail: nextLead.email,
      action:
        params.flagType === "existing_customer" ? "suppressed" : "sdr_flagged",
      actor,
      summary: `SDR feedback (${params.flagType}) on ${nextLead.fullName}: ${params.note || nextLead.status}`,
      diff: {
        status: { before: existing.status, after: nextLead.status },
        phoneScore: { before: existing.phoneScore, after: nextLead.phoneScore },
      },
      createdAt: nowIso,
    });

    leads[idx] = nextLead;
    feedback.unshift(fbEntry);
    auditLogs.unshift(auditEntry, ...extraAuditEntries);
    this.saveState(state);

    return {
      lead: nextLead,
      feedback: fbEntry,
      auditEntry,
      ...(suppressionAdded ? { suppressionAdded } : {}),
    };
  }

  public getRules() {
    return this.loadState().rules;
  }

  public updateRules(patch: Partial<GovernanceRuleConfig>) {
    const state = this.loadState();
    const current = state.rules;
    const nextTargetCrm = patch.targetCrm ?? current.targetCrm;
    const targetCrmChanged = Boolean(
      patch.targetCrm && patch.targetCrm !== current.targetCrm
    );

    const nextRules: GovernanceRuleConfig = {
      ...current,
      ...patch,
      fieldPolicies: {
        ...current.fieldPolicies,
        ...(patch.fieldPolicies ?? {}),
      },
      crmSchemaContract: patch.crmSchemaContract
        ? patch.crmSchemaContract
        : targetCrmChanged
          ? DEFAULT_CRM_CONTRACTS[nextTargetCrm]
          : current.crmSchemaContract ?? DEFAULT_CRM_CONTRACTS[nextTargetCrm],
    };

    const auditEntry = makeAuditEntry({
      action: "rule_updated",
      actor: "gtm_engineer",
      summary: `Updated governance rules (targetCRM=${nextRules.targetCrm}, minPhoneScore=${nextRules.minPhoneScore}, minConfidence=${nextRules.minConfidenceScore})`,
      diff: {
        rules: { before: current, after: nextRules },
      },
    });

    state.rules = nextRules;
    state.auditLogs.unshift(auditEntry);
    this.saveState(state);

    return { rules: nextRules, auditEntry };
  }

  public getCrmSchema() {
    const rules = this.getRules();
    return {
      contract: resolveContract(rules),
      availableCrms: Object.keys(DEFAULT_CRM_CONTRACTS) as CrmTarget[],
      defaults: DEFAULT_CRM_CONTRACTS,
    };
  }

  public updateCrmSchema(params: {
    presetCrm?: CrmTarget;
    contract?: CrmSchemaContract;
  }) {
    const state = this.loadState();
    const prevContract = resolveContract(state.rules);
    const nextContract = params.contract
      ? params.contract
      : params.presetCrm
        ? DEFAULT_CRM_CONTRACTS[params.presetCrm]
        : prevContract;

    const nextRules: GovernanceRuleConfig = {
      ...state.rules,
      targetCrm: nextContract.crm,
      crmSchemaContract: nextContract,
    };

    const auditEntry = makeAuditEntry({
      action: "rule_updated",
      actor: "gtm_engineer",
      summary: `Updated CRM schema contract for ${nextContract.crm} (${nextContract.fieldMappings.length} mapped fields)`,
      diff: {
        crmSchemaContract: { before: prevContract, after: nextContract },
      },
    });

    state.rules = nextRules;
    state.auditLogs.unshift(auditEntry);
    this.saveState(state);

    return { contract: nextContract, auditEntry };
  }

  public evaluateAllGates(now: Date = new Date()) {
    const state = this.loadState();
    const { leads, rules, suppressionEntries, auditLogs } = state;
    const contract = resolveContract(rules);
    const transitions: Array<{
      leadId: string;
      fullName: string;
      from: LeadStatus;
      to: LeadStatus;
    }> = [];
    const newAuditEntries: AuditLogEntry[] = [];

    for (let i = 0; i < leads.length; i++) {
      const lead = leads[i];
      const evalOut = evaluatePromotionGates(
        lead,
        rules,
        suppressionEntries,
        now
      );
      const mapped = parameterizeLeadForCrm(lead, contract);
      const statusChanged = evalOut.status !== lead.status;

      if (statusChanged) {
        transitions.push({
          leadId: lead.id,
          fullName: lead.fullName,
          from: lead.status,
          to: evalOut.status,
        });
        newAuditEntries.push(
          makeAuditEntry({
            leadId: lead.id,
            leadEmail: lead.email,
            action:
              evalOut.status === "suppressed"
                ? "suppressed"
                : evalOut.status === "quarantined"
                  ? "quarantined"
                  : "gate_evaluated",
            actor: "architer_gate_engine",
            summary: `Re-evaluated ${lead.fullName}: ${lead.status} -> ${evalOut.status}`,
            diff: { status: { before: lead.status, after: evalOut.status } },
            createdAt: now.toISOString(),
          })
        );
      }

      leads[i] = {
        ...lead,
        status: evalOut.status,
        confidenceScore: evalOut.confidenceScore,
        freshnessState: evalOut.freshnessState,
        gateResults: evalOut.gateResults,
        crmMappedFields: mapped.mappedFields,
      };
    }

    if (newAuditEntries.length > 0) {
      auditLogs.unshift(...newAuditEntries);
    }
    this.saveState(state);

    return {
      evaluated: leads.length,
      transitions,
      summary: {
        totalEvaluated: leads.length,
        transitionsCount: transitions.length,
        counts: countByStatus(leads),
      },
    };
  }

  public listSuppression(): SuppressionEntry[] {
    return this.loadState().suppressionEntries;
  }

  public addSuppression(params: {
    matchType: SuppressionMatchType;
    matchValue: string;
    reason: SuppressionReason;
    source?: string;
  }) {
    const state = this.loadState();
    const { suppressionEntries, leads, rules, auditLogs } = state;
    const normalizedVal =
      params.matchType === "domain"
        ? normalizeDomain(params.matchValue) ??
          params.matchValue.trim().toLowerCase()
        : params.matchValue.trim().toLowerCase();

    const existing = suppressionEntries.find(
      (s) => s.matchType === params.matchType && s.matchValue === normalizedVal
    );
    const entry: SuppressionEntry = existing ?? {
      id: makeUuid(),
      matchType: params.matchType,
      matchValue: normalizedVal,
      reason: params.reason,
      source: params.source?.trim() || "manual",
      createdAt: new Date().toISOString(),
    };

    if (!existing) {
      suppressionEntries.unshift(entry);
    }

    let suppressedLeadsCount = 0;
    const sweepAudits: AuditLogEntry[] = [];
    for (let i = 0; i < leads.length; i++) {
      const evalOut = evaluatePromotionGates(
        leads[i],
        rules,
        suppressionEntries
      );
      if (evalOut.status === "suppressed" && leads[i].status !== "suppressed") {
        suppressedLeadsCount += 1;
        sweepAudits.push(
          makeAuditEntry({
            leadId: leads[i].id,
            leadEmail: leads[i].email,
            action: "suppressed",
            actor: "architer_suppression_guard",
            summary: `Suppressed ${leads[i].fullName} after adding ${entry.matchType} "${entry.matchValue}"`,
            diff: { status: { before: leads[i].status, after: "suppressed" } },
          })
        );
      }
      leads[i] = {
        ...leads[i],
        status: evalOut.status,
        confidenceScore: evalOut.confidenceScore,
        freshnessState: evalOut.freshnessState,
        gateResults: evalOut.gateResults,
      };
    }

    auditLogs.unshift(...sweepAudits);
    this.saveState(state);

    return { entry, suppressedLeadsCount };
  }

  public removeSuppression(id: string): boolean {
    const state = this.loadState();
    const prevLen = state.suppressionEntries.length;
    state.suppressionEntries = state.suppressionEntries.filter(
      (s) => s.id !== id
    );
    if (state.suppressionEntries.length === prevLen) return false;
    this.saveState(state);
    return true;
  }

  public listAuditLogs(filters?: {
    action?: string;
    q?: string;
    limit?: number;
  }): AuditLogEntry[] {
    let logs = this.loadState().auditLogs;
    if (filters?.action && filters.action !== "all") {
      logs = logs.filter((l) => l.action === filters.action);
    }
    if (filters?.q && filters.q.trim()) {
      const q = filters.q.trim().toLowerCase();
      logs = logs.filter(
        (l) =>
          l.summary.toLowerCase().includes(q) ||
          (l.leadEmail ?? "").toLowerCase().includes(q) ||
          l.actor.toLowerCase().includes(q)
      );
    }
    if (typeof filters?.limit === "number" && filters.limit > 0) {
      logs = logs.slice(0, filters.limit);
    }
    return logs;
  }

  public listSources(): ProspectingPlatformInfo[] {
    return PROSPECTING_PLATFORMS;
  }

  public getAgentManifest() {
    const state = this.store.exists() ? this.loadState() : null;
    return {
      name: "architer",
      version: "1.0.0",
      mode: "local_first_ai_agent_governance",
      vaultPath: this.store.location,
      vaultInitialized: this.store.exists(),
      targetCrm: state?.rules.targetCrm ?? "hubspot",
      safetyTiers: {
        readOnly: [
          "architer status --json",
          "architer sources --json",
          "architer schema show --json",
          "architer leads list --json",
          "architer leads get <id> --json",
          "architer suppression list --json",
          "architer audit --json",
          "architer manifest --json",
        ],
        dryRunPreview: [
          "architer ingest --source <platform> --file <path> --dry-run --json",
          "architer promote <id> --crm <crm> --dry-run --json",
        ],
        mutatingGated: [
          "architer init --seed",
          "architer ingest --source <platform> --file <path> --json",
          "architer leads lock <id> --field <field> --json",
          "architer leads feedback <id> --type <flag> --json",
          "architer schema set --crm <crm> --json",
          "architer suppression add --type <domain|email> --value <val> --reason <reason> --json",
          "architer gates eval --json",
          "architer promote <id> --crm <crm> --json",
        ],
      },
      supportedPlatforms: PROSPECTING_PLATFORMS.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
      })),
      supportedCrms: Object.keys(DEFAULT_CRM_CONTRACTS) as CrmTarget[],
    };
  }
}
