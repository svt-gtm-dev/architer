import { NextResponse } from "next/server";
import { PROSPECTING_PLATFORMS } from "@/lib/governance/source-adapters";

export async function GET() {
  return NextResponse.json({
    platforms: PROSPECTING_PLATFORMS,
  });
}
