/**
 * The rules for lifts to church. No database here — see lifts-query.ts.
 *
 * Three things this is careful about:
 *
 *   1. **Details only inside an agreed lift.** A rider's pickup and either
 *      side's contact are shown to the other person once both have said yes,
 *      and to nobody else — not other drivers, not riders, not the office.
 *      Before that each side sees a first name and an initial, the area and a
 *      note.
 *   2. **A child or an adult who needs care rides only with a cleared driver.**
 *      The person asking says whether anyone travelling is; if so, a driver
 *      without the clearances the church requires can't be asked, can't offer
 *      and can't agree. If a clearance lapses during an agreed lift, the lift
 *      is paused — details hidden again — until it is renewed. Worked out when
 *      read, so there is no nightly job to forget.
 *   3. **The one asked answers.** Whoever asked first can take it back; only
 *      the other can say yes or no. Either can stop an agreed lift.
 */

export type Side = "DRIVER" | "RIDER";
export type MatchStatus = "PROPOSED" | "AGREED" | "DECLINED" | "ENDED";
export type LiftAction = "agree" | "decline" | "withdraw" | "end";

export const MAX_SEATS = 8;
export const MAX_PASSENGERS = 8;

export function needsClearance(request: { withChild: boolean; withAdultAtRisk: boolean }): boolean {
  return request.withChild || request.withAdultAtRisk;
}

export function seatsLeft(seats: number, agreedPassengers: number): number {
  return Math.max(0, seats - agreedPassengers);
}

/** What one side may do to a match as it stands. */
export function allowedActions(match: { status: MatchStatus; askedBy: string }, side: Side): LiftAction[] {
  if (match.status === "PROPOSED") return match.askedBy === side ? ["withdraw"] : ["agree", "decline"];
  if (match.status === "AGREED") return ["end"];
  return [];
}

const NEXT: Record<LiftAction, MatchStatus> = { agree: "AGREED", decline: "DECLINED", withdraw: "DECLINED", end: "ENDED" };

export function checkAction(
  match: { status: MatchStatus; askedBy: string },
  side: Side,
  action: LiftAction,
): { ok: true; status: MatchStatus } | { ok: false; message: string } {
  if (allowedActions(match, side).includes(action)) return { ok: true, status: NEXT[action] };
  if (match.status === "PROPOSED" && action === "agree") return { ok: false, message: "You asked — it's for them to say yes." };
  if (match.status === "DECLINED" || match.status === "ENDED") return { ok: false, message: "That lift has already been stopped." };
  return { ok: false, message: "That can't be done to this lift now." };
}

/**
 * Why a driver and rider can't be put together — by asking, offering or
 * saying yes — or null if they can. The same checks each time, because a
 * clearance can lapse and seats can fill between the asking and the answer.
 */
export function pairingProblem(input: {
  sameUser: boolean;
  offerActive: boolean;
  requestActive: boolean;
  request: { passengers: number; withChild: boolean; withAdultAtRisk: boolean };
  driverCleared: boolean;
  seats: number;
  agreedPassengers: number;
}): string | null {
  if (input.sameUser) return "You can't give yourself a lift.";
  if (!input.offerActive) return "They aren't giving lifts at the moment.";
  if (!input.requestActive) return "They don't need a lift at the moment.";
  if (needsClearance(input.request) && !input.driverCleared) {
    return "A lift with a child or an adult who needs care needs a driver with a current safeguarding clearance.";
  }
  if (seatsLeft(input.seats, input.agreedPassengers) < input.request.passengers) return "There aren't enough seats left in that car.";
  return null;
}

/** Whether the two in a lift see each other's pickup and contact now. */
export function detailsVisible(status: MatchStatus, clearanceNeeded: boolean, driverCleared: boolean): boolean {
  return status === "AGREED" && (!clearanceNeeded || driverCleared);
}

/** Agreed, but the driver's clearance has lapsed since. */
export function isPaused(status: MatchStatus, clearanceNeeded: boolean, driverCleared: boolean): boolean {
  return status === "AGREED" && clearanceNeeded && !driverCleared;
}

export function matchLabel(match: { status: MatchStatus; askedBy: string }, side: Side, paused: boolean): string {
  if (match.status === "PROPOSED") return match.askedBy === side ? "Waiting for them to answer" : "Asking you";
  if (match.status === "AGREED") return paused ? "Paused — the driver's safeguarding clearance has lapsed" : "Agreed";
  return match.status === "DECLINED" ? "Didn't go ahead" : "Stopped";
}

/**
 * "Ruth B." — how somebody is shown before a lift is agreed, and in
 * notifications, which land on lock screens.
 */
export function shortName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "A member";
  if (words.length === 1) return words[0];
  return `${words[0]} ${words[words.length - 1][0].toUpperCase()}.`;
}

/** The notice sent to the other person when somebody acts. */
export function noticeFor(
  event: "ask" | LiftAction,
  by: Side,
  name: string,
  area: string,
): { title: string; body: string } {
  const who = shortName(name);
  switch (event) {
    case "ask":
      return by === "RIDER"
        ? { title: `${who} would like a lift`, body: `From ${area}. Open Lifts to say yes or no.` }
        : { title: `${who} can give you a lift`, body: `From ${area}. Open Lifts to say yes or no.` };
    case "agree":
      return { title: `${who} said yes to the lift`, body: "You can see each other's details on Lifts now." };
    case "decline":
      return { title: `${who} can't do the lift`, body: "Open Lifts to find somebody else." };
    case "withdraw":
      return { title: `${who} took back their ${by === "RIDER" ? "request" : "offer"}`, body: "Nothing more to do." };
    case "end":
      return { title: `${who} has stopped the lift`, body: "Their details are no longer shown. Open Lifts to find somebody else." };
  }
}

/** The area names as typed into the admin's list: trimmed, blanks dropped, duplicates refused. */
export function areasProblem(names: readonly string[]): string | null {
  const seen = new Set<string>();
  for (const name of names) {
    const key = name.trim().toLowerCase();
    if (!key) return "An area needs a name.";
    if (seen.has(key)) return `"${name.trim()}" is in the list twice.`;
    seen.add(key);
  }
  return null;
}
