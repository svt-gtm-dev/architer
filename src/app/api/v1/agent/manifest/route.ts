import { NextResponse } from "next/server";
import { getCrmSchema, getOverviewData } from "@/lib/db/repository";
import { PROSPECTING_PLATFORMS } from "@/lib/governance/source-adapters";

export async function GET() {
  try {
    const [overview, schema] = await Promise.all([
      getOverviewData(),
      getCrmSchema(),
    ]);

    return NextResponse.json({
      name: "architer",
      version: "0.1.0",
      description:
        "AI-Native GTM Lead Staging, Data Governance & CRM Schema Contract Firewall",
      storageMode: overview.storageMode,
      targetCrm: overview.targetCrm,
      cli: {
        binary: "architer",
        npmScript: "npm run cli --",
        npxCommand: "npx architer",
        envVars: [
          "ARCHITER_API_URL",
          "ARCHITER_API_KEY",
          "VERCEL_BYPASS_TOKEN",
        ],
        commands: [
          "status",
          "sources",
          "schema show",
          "schema set --crm <crm>",
          "leads list [--status ...] [--q ...]",
          "leads get <id> [--crm ...]",
          "ingest --source <platform> (--file <path> | --stdin) [--dry-run]",
          "gates eval",
          "promote <id> [--crm ...] [--dry-run]",
          "agent-setup --target <claude-code|codex|antigravity>",
        ],
      },
      endpoints: {
        overview: { method: "GET", path: "/api/v1/overview" },
        sources: { method: "GET", path: "/api/v1/sources" },
        crmSchemaGet: { method: "GET", path: "/api/v1/crm-schema" },
        crmSchemaPatch: { method: "PATCH", path: "/api/v1/crm-schema" },
        ingest: {
          method: "POST",
          path: "/api/v1/ingest",
          queryParams: ["dryRun=true", "source=<platform>", "platform=<platform>"],
        },
        leadsList: {
          method: "GET",
          path: "/api/v1/leads",
          queryParams: ["status", "q", "freshness", "emailStatus"],
        },
        leadDetail: {
          method: "GET",
          path: "/api/v1/leads/{id}",
          queryParams: ["crm=<hubspot|salesforce|pipedrive|attio|zoho>"],
        },
        leadLockField: { method: "POST", path: "/api/v1/leads/{id}/lock-field" },
        leadFeedback: { method: "POST", path: "/api/v1/leads/{id}/feedback" },
        leadPromote: { method: "POST", path: "/api/v1/leads/{id}/promote" },
        governanceRules: { method: "GET|PATCH", path: "/api/v1/governance/rules" },
        governanceEvaluate: { method: "POST", path: "/api/v1/governance/evaluate" },
        suppression: { method: "GET|POST|DELETE", path: "/api/v1/suppression" },
        audit: { method: "GET", path: "/api/v1/audit" },
        manifest: { method: "GET", path: "/api/v1/agent/manifest" },
      },
      supportedPlatforms: PROSPECTING_PLATFORMS.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
      })),
      supportedCrms: schema.availableCrms,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to build agent manifest",
      },
      { status: 500 }
    );
  }
}
