import { NextRequest, NextResponse } from "next/server";
import {
  addSuppressionEntry,
  deleteSuppressionEntry,
  listSuppressionEntries,
} from "@/lib/db/repository";
import { suppressionCreateSchema } from "@/lib/governance/schemas";

export async function GET() {
  try {
    const data = await listSuppressionEntries();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load suppression entries" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = suppressionCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const result = await addSuppressionEntry(parsed.data);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create suppression entry" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    let id = request.nextUrl.searchParams.get("id");
    if (!id) {
      try {
        const body = (await request.json()) as { id?: string };
        id = body?.id ?? null;
      } catch {
        id = null;
      }
    }

    if (!id || !id.trim()) {
      return NextResponse.json(
        { error: "Missing suppression entry id" },
        { status: 400 }
      );
    }

    const result = await deleteSuppressionEntry(id.trim());
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete suppression entry" },
      { status: 500 }
    );
  }
}
