import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { isIsoDate } from "@/lib/dates";
import { optionalText, pathKeeper } from "@/lib/next-steps-guard";
import { removeNewcomer, updateNewcomer } from "@/lib/next-steps-query";

type Context = { params: Promise<{ id: string }> };

/**
 * Who walks with them, how they came, and stopping: moved away, settled
 * elsewhere. `stop: null` puts somebody back on the path.
 */
const schema = z.object({
  guideId: z.string().max(40).nullish().transform((value) => (value === undefined ? undefined : value || null)),
  cameBy: optionalText(200).optional(),
  startedOn: z.string().refine(isIsoDate, "Choose a day.").optional(),
  stop: z.object({ why: optionalText(300) }).nullable().optional(),
});

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const user = await pathKeeper();
    const { id } = await context.params;
    const body = schema.parse(await request.json());
    await updateNewcomer(id, body);
    if (body.stop !== undefined) await logAudit(user.email, body.stop ? "stop" : "resume", "newcomer", id, body.stop?.why ?? null);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const user = await pathKeeper();
    const newcomer = await removeNewcomer((await context.params).id);
    await logAudit(user.email, "remove", "newcomer", newcomer.id, newcomer.person.displayName);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
