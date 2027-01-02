import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { tripsOn } from "@/lib/trips-guard";
import { myTrips, openTrips, tripsILead } from "@/lib/trips-query";

/** The trips that are up, and — for somebody signed in — their children's and the ones they lead. */
export async function GET() {
  try {
    await tripsOn();
    const user = await getCurrentUser();
    const [trips, mine, leading] = await Promise.all([
      openTrips(),
      user ? myTrips(user) : [],
      user ? tripsILead(user) : [],
    ]);
    return NextResponse.json({ trips, mine, leading });
  } catch (error) {
    return errorResponse(error);
  }
}
