import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { pathKeeper } from "@/lib/next-steps-guard";
import { raiseStalls, refresh } from "@/lib/next-steps-query";

/** "Check now": what the nightly job does, for somebody who doesn't want to wait for it. */
export async function POST() {
  try {
    const user = await pathKeeper();
    const ticks = await refresh();
    const stalls = await raiseStalls(undefined, user.email);
    return NextResponse.json({ ...ticks, ...stalls });
  } catch (error) {
    return errorResponse(error);
  }
}
