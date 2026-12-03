import { NextRequest, NextResponse } from "next/server";
import { ingestLeads } from "@/lib/db/repository";
import { parseIngestBody } from "@/lib/governance/schemas";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { searchParams } = request.nextUrl;
    const platformHint =
      searchParams.get("platform") ?? searchParams.get("source") ?? undefined;
    const dryRunParam = searchParams.get("dryRun");
    const dryRunQuery =
      dryRunParam === "true" || dryRunParam === "1" ? true : undefined;

    const parsed = parseIngestBody(body, platformHint);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const result = await ingestLeads(parsed.data, {
      dryRun: dryRunQuery ?? parsed.dryRun ?? false,
      platformHint,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to process ingest payload",
      },
      { status: 500 }
    );
  }
}
