import { ensureCapability, ensureStaff, hasCapability } from "@/lib/permissions";

/**
 * Whoever looks after the videos: a draft changes a video's description and
 * chapters, the same things they edit by hand. Site-wide, like asking for a
 * transcription — it sends the church's words to an outside service.
 */
export async function draftEditor() {
  const user = await ensureStaff();
  await ensureCapability(user, "manage_videos");
  return user;
}

/** Whether they may also turn the questions into a discussion guide, which belongs to the small groups. */
export function canMakeGuides(user: Awaited<ReturnType<typeof draftEditor>>) {
  return hasCapability(user, "manage_events");
}
