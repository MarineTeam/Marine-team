import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { hireAdmin, sessionsSchema } from "@/lib/hire-guard";
import { addSessions } from "@/lib/hire-query";

/** Adds dates — one, or weekly for a term. Held at once if the hire is confirmed. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await hireAdmin();
    const { ask, timeZone } = sessionsSchema.parse(await request.json());
    return NextResponse.json(await addSessions((await params).id, ask, timeZone, user), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
