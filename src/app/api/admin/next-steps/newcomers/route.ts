import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { isIsoDate, todayIso } from "@/lib/dates";
import { optionalText, pathKeeper } from "@/lib/next-steps-guard";
import { addNewcomer } from "@/lib/next-steps-query";

/** Putting somebody on the path: from the people list, or by a new name. */
const schema = z
  .object({
    personId: z.string().max(40).nullish(),
    name: z.string().max(200).nullish(),
    startedOn: z.string().refine(isIsoDate, "Choose the day they started.").optional(),
    cameBy: optionalText(200),
    guideId: z.string().max(40).nullish().transform((value) => value || null),
  })
  .refine((body) => body.personId || body.name?.trim(), "Choose somebody, or give a name.");

export async function POST(request: NextRequest) {
  try {
    const user = await pathKeeper();
    const body = schema.parse(await request.json());
    const newcomer = await addNewcomer({ ...body, startedOn: body.startedOn ?? todayIso(), byEmail: user.email });
    await logAudit(user.email, "start", "newcomer", newcomer.id, newcomer.person.displayName);
    return NextResponse.json({ newcomer: { id: newcomer.id } }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
