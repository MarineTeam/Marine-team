import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensureAdmin, errorResponse } from "@/lib/api-guard";
import { RETENTION_KINDS } from "@/lib/retention";
import { applyRetention } from "@/lib/retention-query";

const KINDS = RETENTION_KINDS.map((entry) => entry.kind) as [string, ...string[]];
const applySchema = z.object({ kind: z.enum(KINDS) });

/**
 * "Delete now" for one kind, rather than waiting for tonight. One kind at a
 * time, after the screen has shown how many will go — never everything at
 * once from a single press.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await ensureAdmin();
    const { kind } = applySchema.parse(await request.json());
    const done = await applyRetention(new Date(), user.email, kind as (typeof RETENTION_KINDS)[number]["kind"]);
    return NextResponse.json({ deleted: done[0]?.deleted ?? 0 });
  } catch (error) {
    return errorResponse(error);
  }
}
