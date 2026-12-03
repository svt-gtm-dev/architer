import { NextRequest, NextResponse } from "next/server";
import { getGovernanceRules, updateGovernanceRules } from "@/lib/db/repository";
import { rulesPatchSchema } from "@/lib/governance/schemas";

export async function GET() {
  try {
    const data = await getGovernanceRules();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load governance rules" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = rulesPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const result = await updateGovernanceRules(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update governance rules" },
      { status: 500 }
    );
  }
}
