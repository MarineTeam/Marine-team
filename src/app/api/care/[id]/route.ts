import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { caseChangeSchema, careUser } from "@/lib/pastoral-guard";
import { careCase, setClosed, updateCase } from "@/lib/pastoral-query";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { role } = await careUser();
    const { id } = await params;
    return NextResponse.json(await careCase(id, role));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Changes a case, or takes somebody off the list or back on. Pastoral leads only. */
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const { user, role } = await careUser();
    const { id } = await params;
    const change = caseChangeSchema.parse(await request.json());
    if (change.action === "close") return NextResponse.json(await setClosed(id, true, change.note, user, role));
    if (change.action === "reopen") return NextResponse.json(await setClosed(id, false, null, user, role));
    const { situation, startedOn, whereToVisit, forVisitors, visitEveryDays, communionEveryDays, bereavementOn, rota } = change;
    const fields = { situation, startedOn, whereToVisit, forVisitors, visitEveryDays, communionEveryDays, bereavementOn, rota };
    return NextResponse.json(await updateCase(id, fields, user, role));
  } catch (error) {
    return errorResponse(error);
  }
}
