import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { concernUser } from "@/lib/concerns-guard";
import { listForLead } from "@/lib/concerns-query";

/** The concerns this lead can read. A 404 for anybody who isn't a lead. */
export async function GET() {
  try {
    const user = await concernUser();
    return NextResponse.json({ concerns: await listForLead(user) });
  } catch (error) {
    return errorResponse(error);
  }
}
