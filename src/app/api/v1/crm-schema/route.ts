import { NextRequest, NextResponse } from "next/server";
import { getCrmSchema, updateCrmSchema } from "@/lib/db/repository";
import { crmSchemaPatchSchema } from "@/lib/governance/schemas";

export async function GET() {
  try {
    const data = await getCrmSchema();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load CRM schema contract",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = crmSchemaPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const result = await updateCrmSchema(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to update CRM schema contract",
      },
      { status: 500 }
    );
  }
}
