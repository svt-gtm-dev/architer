import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ArchiterEngine } from "../src/engine/architer-engine.js";

const tempDirs: string[] = [];

function makeTempVaultPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "architer-test-"));
  tempDirs.push(dir);
  return path.join(dir, "vault.json");
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("FileStore Persistence & Compiled CLI End-to-End", () => {
  it("persists state atomically across ArchiterEngine instances on disk", () => {
    const vaultPath = makeTempVaultPath();
    const engine1 = new ArchiterEngine({ vaultPath });
    const initRes = engine1.init({ seed: true });
    expect(initRes.totalLeads).toBe(17);
    expect(fs.existsSync(vaultPath)).toBe(true);

    // Dry-run ingest should not persist
    const dryRes = engine1.ingest(
      {
        email: "dryrun@example.io",
        email_status: "verified",
        first_name: "Dry",
        last_name: "Run",
        phone: "+1-415-555-0100",
        phone_score: 90,
        job_title: "VP of Sales",
        company_name: "Example",
        company_domain: "example.io",
      },
      { platform: "clay", dryRun: true }
    );
    expect(dryRes.summary.created).toBe(1);
    expect(engine1.listLeads().total).toBe(17);

    // Persisted ingest + lock protection check in fresh engine instance
    const realRes = engine1.ingest(
      {
        email: "valeria.ortiz@finanzasflow.io",
        email_status: "verified",
        first_name: "Valeria",
        last_name: "Ortiz",
        phone: "+1-415-891-3044",
        phone_score: 91,
        job_title: "VP of Revenue Operations",
        company_name: "FinanzasFlow",
        company_domain: "https://www.finanzasflow.io",
        claygent_summary: "Hiring 3 GTM Ops roles.",
      },
      { platform: "clay", dryRun: false }
    );
    expect(realRes.summary.created).toBe(1);

    const engine2 = new ArchiterEngine({ vaultPath });
    expect(engine2.listLeads().total).toBe(18);

    const attack = engine2.ingest({
      email: "elena.rostova@lattice.com",
      phone: "+1-800-555-0000",
      source: "apollo_sync",
    });
    expect(attack.summary.overwritesBlocked).toBe(1);
    expect(attack.results[0].lead.phone).toBe("+1-415-890-4412");
  });

  it("executes compiled bin/architer.mjs commands against an isolated --vault", () => {
    const vaultPath = makeTempVaultPath();
    const cliPath = path.resolve(process.cwd(), "bin/architer.mjs");
    const run = (args: string[]) =>
      JSON.parse(
        execFileSync(process.execPath, [cliPath, "--vault", vaultPath, ...args, "--json"], {
          encoding: "utf8",
        })
      );

    const initOut = run(["init", "--seed"]) as { totalLeads: number; targetCrm: string };
    expect(initOut.totalLeads).toBe(17);
    expect(initOut.targetCrm).toBe("hubspot");

    const statusOut = run(["status"]) as { kpis: { totalStaged: number; crmReady: number } };
    expect(statusOut.kpis.totalStaged).toBe(17);
    expect(statusOut.kpis.crmReady).toBeGreaterThanOrEqual(3);

    const sourcesOut = run(["sources"]) as { platforms: Array<{ id: string }> };
    expect(sourcesOut.platforms).toHaveLength(14);

    const manifestOut = run(["manifest"]) as { mode: string; supportedCrms: string[] };
    expect(manifestOut.mode).toBe("local_first_ai_agent_governance");
    expect(manifestOut.supportedCrms).toHaveLength(5);

    const dryIngest = run([
      "ingest",
      "--source",
      "clay",
      "--file",
      "examples/clay-lead.json",
      "--dry-run",
    ]) as { dryRun: boolean; results: Array<{ lead: { companyDomain: string; sourcePlatform: string } }> };
    expect(dryIngest.dryRun).toBe(true);
    expect(dryIngest.results[0].lead.companyDomain).toBe("finanzasflow.io");
    expect(dryIngest.results[0].lead.sourcePlatform).toBe("clay");

    const csvIngest = run([
      "ingest",
      "--source",
      "csv_import",
      "--file",
      "examples/leads-batch.csv",
    ]) as { summary: { total: number; created: number } };
    expect(csvIngest.summary.total).toBe(2);
    expect(csvIngest.summary.created).toBe(2);

    const promoDry = run([
      "promote",
      "44444444-4444-4444-8444-444444444401",
      "--crm",
      "salesforce",
      "--dry-run",
    ]) as {
      ok: boolean;
      dryRun: boolean;
      targetCrm: string;
      crmBundle: { requests: Array<{ endpoint: string }> };
    };
    expect(promoDry.ok).toBe(true);
    expect(promoDry.dryRun).toBe(true);
    expect(promoDry.targetCrm).toBe("salesforce");
    expect(promoDry.crmBundle.requests).toHaveLength(3);
  });
});
