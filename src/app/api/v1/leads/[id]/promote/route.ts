import { NextRequest, NextResponse } from "next/server";
import { promoteLead } from "@/lib/db/repository";
import { promoteBodySchema } from "@/lib/governance/schemas";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    let body: unknown = {};
    try {
      const text = await request.text();
      if (text.trim()) {
        body = JSON.parse(text);
      }
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = promoteBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const result = await promoteLead(id, parsed.data.targetCrm, parsed.data.actor);
    if (!result.ok) {
      return NextResponse.json(
        {
          error: result.error,
          ...(result.gateResults ? { gateResults: result.gateResults } : {}),
        },
        { status: result.statusCode }
      );
    }

    return NextResponse.json({
      lead: result.lead,
      crmPayload: result.crmPayload,
      crmBundle: result.crmBundle,
      targetCrm: result.targetCrm,
      auditEntry: result.auditEntry,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to promote lead" },
      { status: 500 }
    );
  }
}
