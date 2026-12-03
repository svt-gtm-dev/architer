import { NextResponse } from "next/server";
import { getOverviewData } from "@/lib/db/repository";

export async function GET() {
  try {
    const data = await getOverviewData();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load overview" },
      { status: 500 }
    );
  }
}
