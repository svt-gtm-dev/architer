import { NextRequest, NextResponse } from "next/server";
import { listAuditLogs } from "@/lib/db/repository";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const data = await listAuditLogs({
      action: searchParams.get("action"),
      q: searchParams.get("q"),
    });
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load audit logs" },
      { status: 500 }
    );
  }
}
