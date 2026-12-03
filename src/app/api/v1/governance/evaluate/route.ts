import { NextResponse } from "next/server";
import { evaluateAllLeads } from "@/lib/db/repository";

export async function POST() {
  try {
    const result = await evaluateAllLeads();
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to evaluate leads" },
      { status: 500 }
    );
  }
}
