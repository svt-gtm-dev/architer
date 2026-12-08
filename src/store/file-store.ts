import fs from "node:fs";
import path from "node:path";
import {
  createSeedState,
  DEFAULT_GOVERNANCE_RULES,
  type DemoStoreState,
} from "./seed-data.js";

export type VaultState = DemoStoreState;

export interface VaultStore {
  readonly location: string;
  exists(): boolean;
  init(options?: { seed?: boolean; force?: boolean; now?: Date }): VaultState;
  load(): VaultState;
  save(state: VaultState): void;
}

export function createEmptyState(): VaultState {
  return {
    leads: [],
    rules: {
      ...DEFAULT_GOVERNANCE_RULES,
      fieldPolicies: { ...DEFAULT_GOVERNANCE_RULES.fieldPolicies },
      crmSchemaContract: DEFAULT_GOVERNANCE_RULES.crmSchemaContract
        ? {
            ...DEFAULT_GOVERNANCE_RULES.crmSchemaContract,
            fieldMappings: DEFAULT_GOVERNANCE_RULES.crmSchemaContract.fieldMappings.map(
              (m) => ({ ...m })
            ),
            noteConfig: { ...DEFAULT_GOVERNANCE_RULES.crmSchemaContract.noteConfig },
          }
        : undefined,
    },
    suppressionEntries: [],
    auditLogs: [],
    feedback: [],
    promotions: [],
  };
}

export function resolveVaultPath(vaultPath?: string): string {
  const configured =
    vaultPath?.trim() || process.env.ARCHITER_VAULT_PATH?.trim() || "";
  if (configured) {
    return path.resolve(configured);
  }
  return path.resolve(process.cwd(), ".architer", "vault.json");
}

export class FileStore implements VaultStore {
  public readonly location: string;

  constructor(vaultPath?: string) {
    this.location = resolveVaultPath(vaultPath);
  }

  public exists(): boolean {
    return fs.existsSync(this.location);
  }

  public init(options?: {
    seed?: boolean;
    force?: boolean;
    now?: Date;
  }): VaultState {
    if (this.exists() && !options?.force) {
      return this.load();
    }
    const state = options?.seed
      ? createSeedState(options.now)
      : createEmptyState();
    this.save(state);
    return state;
  }

  public load(): VaultState {
    if (!this.exists()) {
      throw new Error(
        `No Architer vault found at "${this.location}". Run "architer init --seed" (or call engine.init({ seed: true })) first.`
      );
    }
    const raw = fs.readFileSync(this.location, "utf8");
    return JSON.parse(raw) as VaultState;
  }

  public save(state: VaultState): void {
    const dir = path.dirname(this.location);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.location}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), "utf8");
    fs.renameSync(tmpPath, this.location);
  }
}

export class MemoryStore implements VaultStore {
  public readonly location = "memory://architer-vault";
  private state: VaultState | null = null;

  constructor(initial?: VaultState) {
    if (initial) {
      this.state = structuredClone(initial);
    }
  }

  public exists(): boolean {
    return this.state !== null;
  }

  public init(options?: {
    seed?: boolean;
    force?: boolean;
    now?: Date;
  }): VaultState {
    if (this.state && !options?.force) {
      return this.load();
    }
    this.state = options?.seed
      ? createSeedState(options.now)
      : createEmptyState();
    return this.load();
  }

  public load(): VaultState {
    if (!this.state) {
      this.state = createSeedState();
    }
    return structuredClone(this.state);
  }

  public save(state: VaultState): void {
    this.state = structuredClone(state);
  }
}
