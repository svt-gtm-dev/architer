import { NextRequest, NextResponse } from "next/server";
import { getLeadDetail } from "@/lib/db/repository";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const detail = await getLeadDetail(id);
    if (!detail) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }
    return NextResponse.json(detail);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch lead detail" },
      { status: 500 }
    );
  }
}
