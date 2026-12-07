import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, ensureAdmin, errorResponse } from "@/lib/api-guard";
import { NOT_COVERED, periodProblem, RETENTION_KINDS } from "@/lib/retention";
import { retentionHistory, retentionOverview, setRetention } from "@/lib/retention-query";

/**
 * How long each kind of record is kept. Admins only: deciding when the
 * church deletes people's data is a trustees' decision, not a grant to hand
 * out with the diary.
 */

const KINDS = RETENTION_KINDS.map((entry) => entry.kind) as [string, ...string[]];
const patchSchema = z.object({
  kind: z.enum(KINDS),
  months: z.number().int().nullable(),
});

export async function GET() {
  try {
    await ensureAdmin();
    const [kinds, history] = await Promise.all([retentionOverview(new Date()), retentionHistory()]);
    return NextResponse.json({ kinds, notCovered: NOT_COVERED, history });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await ensureAdmin();
    const body = patchSchema.parse(await request.json());
    const kind = body.kind as (typeof RETENTION_KINDS)[number]["kind"];
    const problem = periodProblem(kind, body.months);
    if (problem) throw new ApiError(400, "bad_period", problem);
    await setRetention(kind, body.months, user.email);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
