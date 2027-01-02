import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { concernUser } from "@/lib/concerns-guard";
import { concernForLead, deleteAfterReview, setStatus } from "@/lib/concerns-query";
import { isIsoDate } from "@/lib/dates";

type Context = { params: Promise<{ id: string }> };

/** One concern. Opening it is recorded. */
export async function GET(_request: NextRequest, context: Context) {
  try {
    const user = await concernUser();
    const { id } = await context.params;
    return NextResponse.json(await concernForLead(id, user));
  } catch (error) {
    return errorResponse(error);
  }
}

const statusSchema = z.object({
  status: z.enum(["OPEN", "REFERRED", "MONITORING", "CLOSED"]),
  keepUntil: z.string().refine(isIsoDate, "Not a date").nullable(),
});

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const user = await concernUser();
    const { id } = await context.params;
    await setStatus(id, user, statusSchema.parse(await request.json()));
    return NextResponse.json(await concernForLead(id, user, { opened: false }));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Deletes a closed concern that has reached its review date. */
export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const user = await concernUser();
    const { id } = await context.params;
    await deleteAfterReview(id, user);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
