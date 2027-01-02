/**
 * The rules for calling a child's grown-ups from the room. No database here —
 * see checkin-calls-query.ts.
 *
 * Three things this is careful about:
 *
 *   1. **The same people the desk releases to.** A call goes to the active
 *      adults of the child's household and to nobody else; only they can open
 *      it or say they're coming. Somebody who brought the child but isn't one of
 *      them is not told, for the same reason they couldn't collect.
 *   2. **The code, not the name, in public.** The screen in church shows the
 *      room and the security code from the ticket — never a child's name. The
 *      notification and the text, which land on a parent's own phone, carry the
 *      child's first name, because siblings in different rooms share a code.
 *   3. **The desk is told who was reached.** "Sent to Ruth by text" and
 *      "Edith has no way to be reached" are different situations for a leader
 *      holding a crying child, and a call that silently reached nobody is worse
 *      than none.
 */

export const CALL_REASONS = ["COME", "UPSET", "CHANGING", "UNWELL", "HURT"] as const;
export type CallReason = (typeof CALL_REASONS)[number];

/** How long before pressing again re-sends. Long enough not to buzz a phone twice for one press; short enough to chase. */
export const CALL_AGAIN_AFTER_MS = 2 * 60_000;

/** What the leader presses. */
export const REASON_BUTTONS: Record<CallReason, string> = {
  COME: "Please come",
  UPSET: "Upset",
  CHANGING: "Needs changing",
  UNWELL: "Unwell",
  HURT: "Hurt",
};

export function firstName(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] || "Your child";
}

/** The line a parent reads about their child. */
export function reasonLine(reason: CallReason, child: string): string {
  switch (reason) {
    case "COME":
      return `${child} needs you.`;
    case "UPSET":
      return `${child} is upset and asking for you.`;
    case "CHANGING":
      return `${child} needs changing.`;
    case "UNWELL":
      return `${child} isn't feeling well.`;
    case "HURT":
      return `${child} has been hurt.`;
  }
}

/** Where to come: "The Nest (Room 2)", or just the session's name. */
export function placeOf(session: { name: string; room: string | null }): string {
  return session.room ? `${session.name} (${session.room})` : session.name;
}

/** The notification and the text, from the same facts. */
export function callMessages(input: {
  church: string;
  session: { name: string; room: string | null };
  childName: string;
  code: string;
  reason: CallReason;
}): { title: string; body: string; sms: string } {
  const child = firstName(input.childName);
  const place = placeOf(input.session);
  const line = reasonLine(input.reason, child);
  return {
    title: `Please come to ${place}`,
    body: `${line} Your code is ${input.code}.`,
    sms: `${input.church}: please come to ${place}. ${line} Your code is ${input.code}.`,
  };
}

export type CallState = "open" | "sorted" | "collected" | "closed";

/** Whether a call still wants somebody, worked out from the call, the child's record and the room. */
export function callState(input: { clearedAt: Date | null; checkedOutAt: Date | null; sessionClosedAt: Date | null }): CallState {
  if (input.checkedOutAt) return "collected";
  if (input.sessionClosedAt) return "closed";
  if (input.clearedAt) return "sorted";
  return "open";
}

/** Whether pressing again now re-sends, or how long to wait. */
export function callAgain(lastSentAt: Date, now: Date): { ok: true } | { ok: false; waitSeconds: number } {
  const elapsed = now.getTime() - lastSentAt.getTime();
  if (elapsed >= CALL_AGAIN_AFTER_MS) return { ok: true };
  return { ok: false, waitSeconds: Math.ceil((CALL_AGAIN_AFTER_MS - elapsed) / 1000) };
}

export type Reached = { name: string; notified: boolean; text: "sent" | "failed" | "none" };

/** What the desk is told after a call: who it reached, how, and who it couldn't. */
export function reachedSummary(reached: readonly Reached[]): { line: string; nobody: boolean } {
  if (reached.length === 0) {
    return { line: "There's no grown-up in this child's household on file to call.", nobody: true };
  }
  const got = reached.filter((row) => row.notified || row.text === "sent");
  const parts = got.map((row) => {
    const how = [row.text === "sent" ? "text" : null, row.notified ? "notification" : null].filter(Boolean).join(" and ");
    return `${row.name} by ${how}`;
  });
  const missed = reached.filter((row) => !row.notified && row.text !== "sent");
  const missedLine =
    missed.length === 0
      ? ""
      : `${missed.map((row) => row.name).join(" and ")} ${missed.length === 1 ? "has" : "have"} no way to be reached${missed.some((row) => row.text === "failed") ? " (the text didn't go)" : ""}.`;
  if (got.length === 0) return { line: `Nobody could be reached. ${missedLine} Put the code on the screen.`.trim(), nobody: true };
  return { line: `Sent to ${parts.join("; ")}.${missedLine ? ` ${missedLine}` : ""}`, nobody: false };
}

/** "2 min ago", "just now": for the desk, which is looking at a crying child, not a clock. */
export function agoLabel(then: Date, now: Date): string {
  const seconds = Math.max(0, Math.round((now.getTime() - then.getTime()) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  return minutes === 1 ? "a minute ago" : `${minutes} min ago`;
}
