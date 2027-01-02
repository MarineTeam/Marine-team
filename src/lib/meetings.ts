import type { MotionKind, MotionThreshold } from "@prisma/client";

/**
 * Members' meetings — the rules, with no database anywhere near them.
 *
 * Three things here carry weight.
 *
 *   1. **Who may vote is who was on the roll on the roll date.** Not whoever
 *      has an account, and not the roll on the night: the notice fixes the
 *      date, so the quorum can't move under the meeting.
 *   2. **How somebody voted is never stored.** A ballot writes two things in
 *      one transaction: that this member's vote is cast (so it can't be cast
 *      twice) and one more on a running count for the answer. There is no
 *      row per ballot to match one against the other. See MotionTally.
 *   3. **A result is frozen when the vote closes.** Online counts plus the
 *      hands the chair counted in the room, worked out once and kept, so
 *      nothing changed afterwards — the roll, a proxy, a typo — rewrites it.
 */

export const RESOLUTION_ANSWERS = ["FOR", "AGAINST", "ABSTAIN"] as const;
export type ResolutionAnswer = (typeof RESOLUTION_ANSWERS)[number];
/** The one answer an election ballot can give instead of names. */
export const ABSTAIN = "ABSTAIN";
export const MAX_CANDIDATES = 30;
export const MAX_PAPERS = 20;

/** How many have to be there: a share of the roll or a fixed number, whichever is larger. */
export function quorumNeeded(rollSize: number, percent: number, minimum: number): number {
  const share = Math.ceil((Math.max(0, rollSize) * Math.max(0, Math.min(100, percent))) / 100);
  return Math.max(share, Math.max(0, minimum));
}

export type QuorumState = { needed: number; counted: number; met: boolean };

/**
 * Whether the meeting is quorate. People present, plus — where the
 * constitution allows it — people represented by a proxy who aren't also
 * present themselves.
 */
export function quorumState(input: {
  rollSize: number;
  present: number;
  /** Members with a proxy held for them who are not themselves marked present. */
  representedByProxy: number;
  percent: number;
  minimum: number;
  proxiesCount: boolean;
}): QuorumState {
  const needed = quorumNeeded(input.rollSize, input.percent, input.minimum);
  const counted = input.present + (input.proxiesCount ? input.representedByProxy : 0);
  return { needed, counted, met: counted >= needed };
}

/**
 * Whether the notice went out soon enough: whole days between the notice and
 * the meeting, never fewer than nought — a meeting moved earlier than its own
 * notice had no notice at all, not a negative amount of it.
 */
export function noticeGiven(
  noticeSentAt: Date | null,
  startsAt: Date,
  noticeDays: number,
): { sent: boolean; days: number; enough: boolean } {
  if (!noticeSentAt) return { sent: false, days: 0, enough: false };
  const days = Math.max(0, Math.floor((startsAt.getTime() - noticeSentAt.getTime()) / 86_400_000));
  return { sent: true, days, enough: days >= noticeDays };
}

export type Verdict = { ok: true } | { ok: false; message: string };

/**
 * Whether one member may ask another to vote for them.
 *
 * Both have to be on the roll. Nobody holds their own proxy, a holder can't
 * pass one on (so a vote can't travel a chain nobody can follow), and nobody
 * holds more than the constitution allows.
 */
export function proxyVerdict(input: {
  maxProxies: number;
  grantorId: string;
  holderId: string;
  grantorEligible: boolean;
  holderEligible: boolean;
  /** Whether the holder has given their own proxy to somebody. */
  holderHasGiven: boolean;
  /** How many the holder already holds, not counting this grantor. */
  holderHolds: number;
  /** Whether the meeting has started — proxies are given beforehand. */
  started: boolean;
}): Verdict {
  if (input.maxProxies <= 0) return { ok: false, message: "This meeting doesn't take proxies." };
  if (input.started) return { ok: false, message: "The meeting has started. Proxies are given beforehand." };
  if (!input.grantorEligible) return { ok: false, message: "You weren't on the membership roll for this meeting." };
  if (input.grantorId === input.holderId) return { ok: false, message: "Choose somebody other than yourself." };
  if (!input.holderEligible) return { ok: false, message: "They weren't on the membership roll for this meeting." };
  if (input.holderHasGiven) {
    return { ok: false, message: "They've asked somebody else to vote for them, so they can't hold yours." };
  }
  if (input.holderHolds >= input.maxProxies) {
    return { ok: false, message: `They already hold ${input.maxProxies} — as many as one person may.` };
  }
  return { ok: true };
}

/**
 * A ballot as the voter sent it, checked against the motion. A resolution
 * takes exactly one of for, against or abstain; an election takes between one
 * and `seats` different candidates, or an abstention on its own.
 */
export function checkBallot(
  motion: { kind: MotionKind; candidates: readonly string[]; seats: number },
  answers: readonly string[],
): { ok: true; answers: string[] } | { ok: false; message: string } {
  const unique = [...new Set(answers)];
  if (unique.length !== answers.length) return { ok: false, message: "Each choice can be made once." };
  if (motion.kind === "RESOLUTION") {
    if (answers.length !== 1 || !RESOLUTION_ANSWERS.includes(answers[0] as ResolutionAnswer)) {
      return { ok: false, message: "Choose for, against or abstain." };
    }
    return { ok: true, answers: unique };
  }
  if (unique.length === 1 && unique[0] === ABSTAIN) return { ok: true, answers: unique };
  if (unique.length === 0) return { ok: false, message: "Choose at least one, or abstain." };
  if (unique.includes(ABSTAIN)) return { ok: false, message: "Abstain on its own, or choose names — not both." };
  if (unique.length > motion.seats) {
    return { ok: false, message: `Choose up to ${motion.seats}.` };
  }
  if (unique.some((answer) => !motion.candidates.includes(answer))) {
    return { ok: false, message: "That isn't one of the candidates." };
  }
  return { ok: true, answers: unique };
}

/** Every answer a motion's running count needs a row for, made when voting opens. */
export function tallyAnswers(motion: { kind: MotionKind; candidates: readonly string[] }): string[] {
  return motion.kind === "RESOLUTION" ? [...RESOLUTION_ANSWERS] : [...motion.candidates, ABSTAIN];
}

export type Counts = Record<string, number>;

/** Room counts as the chair sent them: whole numbers, nought or more, only for answers the motion has. */
export function checkRoomCounts(
  motion: { kind: MotionKind; candidates: readonly string[] },
  counts: Record<string, unknown>,
): { ok: true; counts: Counts } | { ok: false; message: string } {
  const allowed = tallyAnswers(motion);
  const cleaned: Counts = {};
  for (const [answer, value] of Object.entries(counts)) {
    if (!allowed.includes(answer)) return { ok: false, message: `"${answer}" isn't an answer to this motion.` };
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 100_000) {
      return { ok: false, message: "Counts are whole numbers, nought or more." };
    }
    if (value > 0) cleaned[answer] = value;
  }
  return { ok: true, counts: cleaned };
}

function add(a: Counts, b: Counts): Counts {
  const sum: Counts = { ...a };
  for (const [answer, value] of Object.entries(b)) sum[answer] = (sum[answer] ?? 0) + value;
  return sum;
}

export type ResolutionResult = {
  kind: "RESOLUTION";
  online: Counts;
  room: Counts;
  for: number;
  against: number;
  abstain: number;
  passed: boolean;
  threshold: MotionThreshold;
};

/**
 * A resolution's result. Abstentions are counted and reported but decide
 * nothing: "more for than against" and "two thirds of those voting" both mean
 * of those who voted for or against. A tie fails — a motion needs a majority
 * to change anything.
 */
export function resolutionResult(online: Counts, room: Counts, threshold: MotionThreshold): ResolutionResult {
  const total = add(online, room);
  const votesFor = total.FOR ?? 0;
  const against = total.AGAINST ?? 0;
  const passed =
    threshold === "TWO_THIRDS" ? votesFor > 0 && votesFor * 3 >= (votesFor + against) * 2 : votesFor > against;
  return { kind: "RESOLUTION", online, room, for: votesFor, against, abstain: total.ABSTAIN ?? 0, passed, threshold };
}

export type ElectionResult = {
  kind: "ELECTION";
  online: Counts;
  room: Counts;
  seats: number;
  ranked: { candidate: string; votes: number; elected: boolean }[];
  abstain: number;
  /** Set when candidates tie for the last seat, which the meeting has to settle. */
  tieForLastSeat: string[] | null;
};

/**
 * An election's result: most votes first, the top `seats` elected. A tie
 * across the last seat elects none of the tied candidates and names them, so
 * the meeting decides rather than the alphabet. A candidate with no votes is
 * never elected.
 */
export function electionResult(
  candidates: readonly string[],
  seats: number,
  online: Counts,
  room: Counts,
): ElectionResult {
  const total = add(online, room);
  const ranked = candidates
    .map((candidate) => ({ candidate, votes: total[candidate] ?? 0 }))
    .sort((a, b) => b.votes - a.votes || candidates.indexOf(a.candidate) - candidates.indexOf(b.candidate));

  let tieForLastSeat: string[] | null = null;
  const elected = new Set<string>();
  if (seats > 0 && ranked.length > 0) {
    const cutoff = ranked[Math.min(seats, ranked.length) - 1].votes;
    const above = ranked.filter((row) => row.votes > cutoff && row.votes > 0);
    const atCutoff = ranked.filter((row) => row.votes === cutoff && cutoff > 0);
    for (const row of above) elected.add(row.candidate);
    if (above.length + atCutoff.length <= seats) {
      for (const row of atCutoff) elected.add(row.candidate);
    } else {
      tieForLastSeat = atCutoff.map((row) => row.candidate);
    }
  }

  return {
    kind: "ELECTION",
    online,
    room,
    seats,
    ranked: ranked.map((row) => ({ ...row, elected: elected.has(row.candidate) })),
    abstain: total[ABSTAIN] ?? 0,
    tieForLastSeat,
  };
}

/** One line for a result, as the minutes would say it. */
export function resultLine(result: ResolutionResult | ElectionResult): string {
  if (result.kind === "RESOLUTION") {
    const counts = `${result.for} for, ${result.against} against, ${result.abstain} abstaining`;
    return `${result.passed ? "Carried" : "Not carried"} — ${counts}${result.threshold === "TWO_THIRDS" ? " (two thirds needed)" : ""}.`;
  }
  const elected = result.ranked.filter((row) => row.elected).map((row) => row.candidate);
  const tie = result.tieForLastSeat ? ` A tie for the last place between ${result.tieForLastSeat.join(" and ")}.` : "";
  return `${elected.length > 0 ? `Elected: ${elected.join(", ")}.` : "Nobody elected."}${tie}`;
}

/** Candidates typed one per line: trimmed, blank lines dropped, each once. */
export function parseCandidates(text: string): { ok: true; candidates: string[] } | { ok: false; message: string } {
  const candidates = [...new Set(text.split("\n").map((line) => line.trim().replace(/\s+/g, " ")).filter(Boolean))];
  if (candidates.length === 0) return { ok: false, message: "Name at least one candidate." };
  if (candidates.length > MAX_CANDIDATES) return { ok: false, message: `Up to ${MAX_CANDIDATES} candidates.` };
  if (candidates.some((name) => name.length > 80)) return { ok: false, message: "Keep each name under 80 characters." };
  if (candidates.some((name) => name.toUpperCase() === ABSTAIN)) {
    return { ok: false, message: `"${ABSTAIN}" can't be a candidate's name.` };
  }
  return { ok: true, candidates };
}

export type Paper = { title: string; url: string };

/**
 * Papers typed one per line as `Title | link`. A link is a web address or a
 * path on this site (the accounts in the file library, say); anything else —
 * `javascript:`, a bare word — is refused, since it becomes a link members
 * click.
 */
export function parsePapers(text: string): { ok: true; papers: Paper[] } | { ok: false; message: string } {
  const papers: Paper[] = [];
  for (const [index, raw] of text.split("\n").entries()) {
    const line = raw.trim();
    if (!line) continue;
    const bar = line.lastIndexOf("|");
    if (bar < 0) return { ok: false, message: `Line ${index + 1}: write it as "Title | link".` };
    const title = line.slice(0, bar).trim();
    const url = line.slice(bar + 1).trim();
    if (!title) return { ok: false, message: `Line ${index + 1}: give it a title.` };
    if (!isSafeLink(url)) return { ok: false, message: `Line ${index + 1}: the link should start https:// or /.` };
    papers.push({ title: title.slice(0, 200), url });
  }
  if (papers.length > MAX_PAPERS) return { ok: false, message: `Up to ${MAX_PAPERS} papers.` };
  return { ok: true, papers };
}

export function papersText(papers: readonly Paper[]): string {
  return papers.map((paper) => `${paper.title} | ${paper.url}`).join("\n");
}

function isSafeLink(url: string): boolean {
  if (url.startsWith("/") && !url.startsWith("//")) return !/\s/.test(url);
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * How many members a proxy brings into the room: those with a proxy held for
 * them who aren't present themselves, by a holder who is. A proxy held by
 * somebody who stayed at home represents nobody.
 */
export function representedByProxy(
  proxies: readonly { grantorId: string; holderId: string }[],
  present: ReadonlySet<string>,
): number {
  return proxies.filter((proxy) => !present.has(proxy.grantorId) && present.has(proxy.holderId)).length;
}

/**
 * Whether a vote may be cast. `forGrantor` is set when somebody is voting on
 * another member's behalf. Having voted already isn't checked here: the
 * database's unique key on (motion, member) is what stops a second vote, since
 * only it can stop two arriving at once.
 */
export function voteVerdict(input: {
  noticeSent: boolean;
  motionOpen: boolean;
  voterEligible: boolean;
  forGrantor: null | { holdsProxy: boolean; grantorPresent: boolean };
}): Verdict {
  if (!input.noticeSent || !input.motionOpen) return { ok: false, message: "Voting on this isn't open." };
  if (!input.voterEligible) return { ok: false, message: "Only members on the roll for this meeting can vote." };
  if (input.forGrantor) {
    if (!input.forGrantor.holdsProxy) return { ok: false, message: "You don't hold their proxy." };
    if (input.forGrantor.grantorPresent) {
      return { ok: false, message: "They're here, so they vote for themselves." };
    }
  }
  return { ok: true };
}

/**
 * A first draft of the minutes, for the secretary to correct: who was there,
 * apologies by name (as minutes record them), the quorum, and each motion's
 * result as the app counted it.
 */
export function draftMinutes(input: {
  title: string;
  when: string;
  place: string | null;
  present: number;
  byProxy: number;
  apologies: readonly string[];
  quorum: QuorumState;
  motions: readonly { title: string; line: string | null }[];
}): string {
  const lines = [`${input.title}`, `${input.when}${input.place ? `, ${input.place}` : ""}`, ""];
  lines.push(
    `Present: ${input.present} member${input.present === 1 ? "" : "s"}` +
      (input.byProxy > 0 ? `, and ${input.byProxy} represented by proxy` : "") +
      ".",
  );
  lines.push(`Apologies: ${input.apologies.length > 0 ? input.apologies.join(", ") : "none"}.`);
  lines.push(
    `The meeting was ${input.quorum.met ? "quorate" : "not quorate"} (${input.quorum.counted} counted, ${input.quorum.needed} needed).`,
  );
  input.motions.forEach((motion, index) => {
    lines.push("", `${index + 1}. ${motion.title}`, motion.line ?? "Not put to a vote.");
  });
  return lines.join("\n");
}
