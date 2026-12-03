import { NextRequest, NextResponse } from "next/server";
import { submitSdrFeedback } from "@/lib/db/repository";
import { feedbackBodySchema } from "@/lib/governance/schemas";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = feedbackBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const result = await submitSdrFeedback(id, parsed.data);
    if (!result) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit feedback" },
      { status: 500 }
    );
  }
}
