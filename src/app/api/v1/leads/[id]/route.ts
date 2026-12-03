import { NextRequest, NextResponse } from "next/server";
import { getLeadDetail } from "@/lib/db/repository";
import { crmTargetEnum } from "@/lib/governance/schemas";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const rawCrm = request.nextUrl.searchParams.get("crm");
    let previewCrm = undefined;
    if (rawCrm) {
      const parsedCrm = crmTargetEnum.safeParse(rawCrm.trim().toLowerCase());
      if (!parsedCrm.success) {
        return NextResponse.json(
          { error: `Invalid crm target "${rawCrm}". Expected hubspot|salesforce|pipedrive|attio|zoho` },
          { status: 400 }
        );
      }
      previewCrm = parsedCrm.data;
    }

    const detail = await getLeadDetail(id, previewCrm);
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
