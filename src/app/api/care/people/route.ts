import { NextRequest, NextResponse } from "next/server";
import { ApiError, errorResponse } from "@/lib/api-guard";
import { careUser } from "@/lib/pastoral-guard";
import { searchPeople } from "@/lib/pastoral-query";

/** People to choose from when putting somebody on the list. Pastoral leads only. */
export async function GET(request: NextRequest) {
  try {
    const { role } = await careUser();
    if (role !== "lead") throw new ApiError(403, "not_lead", "Only a pastoral lead can do that.");
    return NextResponse.json({ people: await searchPeople(request.nextUrl.searchParams.get("q") ?? "") });
  } catch (error) {
    return errorResponse(error);
  }
}
