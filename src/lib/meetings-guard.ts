import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { isPluginEnabled } from "@/lib/plugins";

/**
 * The gate in front of every member's meeting route: the plugin on, and
 * somebody signed in. Whether they're on the meeting's roll is for the query
 * to decide, since only it knows the roll date.
 */
export async function meetingMember() {
  if (!(await isPluginEnabled("meetings"))) {
    return { refused: NextResponse.json({ error: "Not found" }, { status: 404 }) } as const;
  }
  const user = await getCurrentUser();
  if (!user) return { refused: NextResponse.json({ error: "Sign in first." }, { status: 401 }) } as const;
  return { user } as const;
}
