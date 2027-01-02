import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { leadsForAdmin, setLeads, setOutsideContact } from "@/lib/concerns-query";
import { requirePeopleAccess } from "@/lib/households-query";

/**
 * Naming the safeguarding leads, behind `manage_people`. Reachable with the
 * plugin off so the leads can be named before anybody is shown the form.
 * Nothing here reads a concern.
 */
export async function GET() {
  try {
    await requirePeopleAccess();
    return NextResponse.json(await leadsForAdmin());
  } catch (error) {
    return errorResponse(error);
  }
}

const leadsSchema = z.object({ leads: z.array(z.object({ email: z.string().trim().email("That isn't an email address.").max(254), deputy: z.boolean() })).max(20) });

export async function PUT(request: NextRequest) {
  try {
    const user = await requirePeopleAccess();
    await setLeads(leadsSchema.parse(await request.json()).leads, user);
    return NextResponse.json(await leadsForAdmin());
  } catch (error) {
    return errorResponse(error);
  }
}

const contactSchema = z.object({ outsideContact: z.string().trim().max(1000).nullable() });

export async function PATCH(request: NextRequest) {
  try {
    const user = await requirePeopleAccess();
    const { outsideContact } = contactSchema.parse(await request.json());
    await setOutsideContact(outsideContact || null, user);
    return NextResponse.json(await leadsForAdmin());
  } catch (error) {
    return errorResponse(error);
  }
}
