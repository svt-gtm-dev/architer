import { NextRequest, NextResponse } from "next/server";
import { ingestLeads, listLeads } from "@/lib/db/repository";
import { ingestLeadInputSchema } from "@/lib/governance/schemas";
import type { IngestLeadInput } from "@/types/architer";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const data = await listLeads({
      status: searchParams.get("status"),
      q: searchParams.get("q"),
      freshness: searchParams.get("freshness"),
      emailStatus: searchParams.get("emailStatus"),
    });
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list leads" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = ingestLeadInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; "),
        },
        { status: 400 }
      );
    }

    const { results } = await ingestLeads(parsed.data as IngestLeadInput);
    const result = results[0];
    return NextResponse.json(
      {
        lead: result.lead,
        result,
        auditEntries: result.auditEntries,
      },
      { status: result.action === "created" ? 201 : 200 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to ingest lead" },
      { status: 500 }
    );
  }
}
