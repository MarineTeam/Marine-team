import { ApiError } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { hasCapability } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";

/** Both halves on: check-in itself, and calling from it. */
export async function callsEnabled(): Promise<boolean> {
  const [checkin, calls] = await Promise.all([isPluginEnabled("checkin"), isPluginEnabled("checkin-calls")]);
  return checkin && calls;
}

export async function ensureCallsEnabled(): Promise<void> {
  if (!(await callsEnabled())) throw new ApiError(404, "not_found", "Not found");
}

/**
 * Who may put the code screen up: whoever works the desk, or whoever runs the
 * service and so the projector. It shows rooms and codes and nothing else, so
 * it doesn't need the desk's clearance check — a code means nothing without
 * the ticket and the adult holding it.
 */
export async function ensureScreenViewer() {
  const user = await getCurrentUser();
  if (!user || !((await hasCapability(user, "run_checkin")) || (await hasCapability(user, "manage_events")))) {
    throw new ApiError(404, "not_found", "Not found");
  }
  return user;
}
