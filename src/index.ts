export * from "./types/architer.js";
export {
  ArchiterEngine,
  type ArchiterEngineOptions,
} from "./engine/architer-engine.js";
export {
  FileStore,
  MemoryStore,
  createEmptyState,
  resolveVaultPath,
  type VaultState,
  type VaultStore,
} from "./store/file-store.js";
export {
  createSeedState,
  DEFAULT_GOVERNANCE_RULES,
  DEFAULT_WORKSPACE_ID,
  type DemoStoreState,
} from "./store/seed-data.js";
export {
  normalizeDomain,
  normalizeEmail,
  normalizeName,
  normalizeTitle,
  extractDomainFromEmail,
} from "./governance/normalize.js";
export {
  applyFieldUpdates,
  type DiffEngineResult,
} from "./governance/diff-engine.js";
export {
  buildCrmPayload,
  computeCompositeConfidence,
  computeFreshness,
  evaluatePromotionGates,
  type GateEvaluationOutput,
} from "./governance/gate-engine.js";
export {
  adaptVendorPayload,
  PROSPECTING_PLATFORMS,
} from "./governance/source-adapters.js";
export {
  buildCrmSyncBundle,
  compileCrmNoteBody,
  DEFAULT_CRM_CONTRACTS,
  parameterizeLeadForCrm,
} from "./governance/crm-builders.js";
export { parseIngestBody } from "./governance/schemas.js";
