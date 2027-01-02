import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { courseMember } from "@/lib/courses-guard";
import { enrol, leave } from "@/lib/courses-query";

/** Signs up. */
export async function POST(_request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  try {
    const gate = await courseMember();
    if ("refused" in gate) return gate.refused;
    const { slug } = await context.params;
    await enrol(slug, gate.user);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Leaves. */
export async function DELETE(_request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  try {
    const gate = await courseMember();
    if ("refused" in gate) return gate.refused;
    const { slug } = await context.params;
    await leave(slug, gate.user);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
