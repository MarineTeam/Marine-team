import type { FeedbackKind, FeedbackStatus } from "@prisma/client";

/**
 * "Tell us": the rules, apart from the database.
 *
 * Two ends of a report matter, and both are decided here.
 *
 * **What goes in.** A report from the error screen carries what the person
 * can't describe — the error's id, the page, the build, the browser — so the
 * report is useful even when all they typed was "it broke". What it never
 * carries: the page's content (it might be a prayer request or a safeguarding
 * record) and the secret part of an address. Some addresses here *are*
 * credentials — a share link is `/s/<token>`, a calendar feed is
 * `/api/calendar/<token>/…` — and a report is read by people the token was
 * never given to. So paths are reduced to their pathname and every secret
 * segment replaced, by `redactPath`, on the server, whatever the browser sent.
 * A test walks the routes and fails if a new `[token]` route isn't covered.
 *
 * **What comes back.** The person who said it is told what happened. That is
 * what makes somebody report the next thing: a report that vanishes teaches
 * people not to bother. Duplicates point at one original, and when that is
 * answered, everybody who said the same thing hears.
 *
 * Every string function here walks its input once. No regular expression in
 * this file can backtrack: what arrives is typed by anybody, and the last
 * module that didn't think about that took a minute over one line.
 */

// ------------------------------------------------------------ what goes in --

/**
 * Routes with a secret in the address, as their segments. `[token]` marks the
 * secret. Kept in step with the app by feedback.test.ts, which finds every
 * `[token]` directory under src/app and checks it is redacted.
 */
export const SECRET_ROUTES: readonly (readonly string[])[] = [
  ["s", "[token]"],
  ["share", "unlock", "[token]"],
  ["api", "calendar", "[token]"],
  // The weekly email's unsubscribe link, which works without signing in.
  ["email", "unsubscribe", "[token]"],
  ["api", "email", "unsubscribe", "[token]"],
  // A paid event's pay link, which works without signing in.
  ["events", "pay", "[token]"],
  ["api", "events", "pay", "[token]"],
];

export const REDACTED = "[token]";

const MAX_PATH = 300;
const MAX_MESSAGE = 500;
const MAX_USER_AGENT = 300;

/**
 * The page a report came from, safe to keep: pathname only — the query string
 * and the fragment go, since either may carry a token or a search somebody
 * would rather not have filed — with every secret segment replaced.
 *
 * Takes a path or a full address. Anything that isn't one comes back null
 * rather than being stored as typed.
 */
export function redactPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let pathname: string;
  try {
    // A base, so a bare path parses; the origin is thrown away either way.
    pathname = new URL(raw, "http://report.invalid").pathname;
  } catch {
    return null;
  }
  if (!pathname.startsWith("/")) return null;

  const segments = pathname.split("/");
  // segments[0] is the empty string before the leading slash.
  for (const route of SECRET_ROUTES) {
    if (segments.length - 1 < route.length) continue;
    const matches = route.every((part, index) => part === REDACTED || segments[index + 1] === part);
    if (!matches) continue;
    route.forEach((part, index) => {
      if (part === REDACTED) segments[index + 1] = REDACTED;
    });
  }
  return segments.join("/").slice(0, MAX_PATH);
}

const isTokenChar = (char: string) =>
  (char >= "a" && char <= "z") ||
  (char >= "A" && char <= "Z") ||
  (char >= "0" && char <= "9") ||
  char === "-" ||
  char === "_" ||
  char === "%";

/** The static part of each secret route, up to its token: "/s/", "/share/unlock/", "/api/calendar/". */
const SECRET_PREFIXES = SECRET_ROUTES.map((route) => `/${route.slice(0, route.indexOf(REDACTED)).join("/")}/`);

/**
 * Free text — a browser error's message — with any secret address inside it
 * redacted, and cut short.
 *
 * Errors quote URLs ("Failed to fetch /api/calendar/abc…/marine-team.ics"), so
 * the same tokens can turn up here. Matched by prefix anywhere in the text,
 * which errs towards redacting too much; in an error message that costs
 * nothing.
 */
export function redactText(raw: string | null | undefined, max = MAX_MESSAGE): string | null {
  if (!raw) return null;
  let text = raw.length > max * 4 ? raw.slice(0, max * 4) : raw;
  for (const prefix of SECRET_PREFIXES) {
    let out = "";
    let from = 0;
    for (let at = text.indexOf(prefix); at !== -1; at = text.indexOf(prefix, from)) {
      const start = at + prefix.length;
      let end = start;
      while (end < text.length && isTokenChar(text[end])) end++;
      out += text.slice(from, start) + (end > start ? REDACTED : "");
      from = end;
    }
    text = out + text.slice(from);
  }
  const trimmed = text.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

/** A user-agent string, kept short. The full one is never needed to say which phone. */
export function clipUserAgent(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  return value ? value.slice(0, MAX_USER_AGENT) : null;
}

/**
 * A user-agent as a person would say it — "Safari on iPhone".
 *
 * For whoever reads the report, most of whom won't read a user-agent string.
 * Substring checks in a fixed order, because every browser claims to be every
 * other: Edge says Chrome, Chrome says Safari, and all of them say Mozilla.
 */
export function describeDevice(userAgent: string | null | undefined): string {
  const ua = userAgent ?? "";
  if (!ua) return "Unknown device";

  const browser = ua.includes("Edg/") || ua.includes("EdgA/") || ua.includes("EdgiOS/")
    ? "Edge"
    : ua.includes("SamsungBrowser/")
      ? "Samsung Internet"
      : ua.includes("OPR/") || ua.includes("Opera")
        ? "Opera"
        : ua.includes("Firefox/") || ua.includes("FxiOS/")
          ? "Firefox"
          : ua.includes("Chrome/") || ua.includes("CriOS/")
            ? "Chrome"
            : ua.includes("Safari/")
              ? "Safari"
              : "a browser";

  const system = ua.includes("iPhone")
    ? "iPhone"
    : ua.includes("iPad")
      ? "iPad"
      : ua.includes("Android")
        ? "Android"
        : ua.includes("CrOS")
          ? "ChromeOS"
          : ua.includes("Windows")
            ? "Windows"
            : ua.includes("Macintosh") || ua.includes("Mac OS X")
              ? "Mac"
              : ua.includes("Linux")
                ? "Linux"
                : null;

  return system ? `${browser} on ${system}` : browser === "a browser" ? "Unknown device" : browser;
}

/**
 * Whether the page they were looking at came from an older build than the one
 * that received the report — the tab kept open across a deploy. Unknowable
 * (null) unless both builds are named, which outside Vercel they aren't.
 */
export function fromOlderBuild(report: { pageVersion: string | null; serverVersion: string | null }): boolean | null {
  if (!report.pageVersion || !report.serverVersion) return null;
  return report.pageVersion !== report.serverVersion;
}

// ------------------------------------------------------------ the queue ----

export const OPEN_STATUSES: readonly FeedbackStatus[] = ["NEW", "ACCEPTED"];

export function isOpen(status: FeedbackStatus): boolean {
  return OPEN_STATUSES.includes(status);
}

/**
 * Each status as it reads for each kind. The steps are the same — read,
 * agreed, done or not — but nobody "plans" a broken button or "confirms" a
 * suggestion, so the words differ.
 */
const LABELS: Record<FeedbackKind, Record<FeedbackStatus, string>> = {
  PROBLEM: {
    NEW: "New",
    ACCEPTED: "Confirmed",
    DONE: "Fixed",
    DECLINED: "Won't fix",
    DUPLICATE: "Already reported",
  },
  IDEA: {
    NEW: "New",
    ACCEPTED: "Planned",
    DONE: "Done",
    DECLINED: "Not planned",
    DUPLICATE: "Already suggested",
  },
};

export function statusLabel(kind: FeedbackKind, status: FeedbackStatus): string {
  return LABELS[kind][status];
}

/**
 * How many people have said this: the report and its duplicates, counting a
 * member once however many times they said it, and each visitor separately
 * since there is no telling two visitors apart.
 *
 * A count of askers rather than a count of votes, on purpose. Votes measure
 * who uses the app most; this measures how many people hit the thing.
 */
export function askerCount(reports: readonly { userId: string | null }[]): number {
  const members = new Set<string>();
  let visitors = 0;
  for (const report of reports) {
    if (report.userId) members.add(report.userId);
    else visitors++;
  }
  return members.size + visitors;
}

/**
 * What marking `report` as the same as `target` should point it at, or why
 * it can't.
 *
 * Always the original: marking something a duplicate of a duplicate points it
 * at the first report instead, so "who else said this" is one hop and never a
 * chain. And never itself, directly or round a loop.
 */
export function duplicateTarget(
  report: { id: string },
  target: { id: string; duplicateOfId: string | null },
): { ok: true; rootId: string } | { ok: false; reason: string } {
  if (target.id === report.id) return { ok: false, reason: "A report can't be a duplicate of itself." };
  const rootId = target.duplicateOfId ?? target.id;
  if (rootId === report.id) {
    return { ok: false, reason: "That one is already marked as the same as this — mark it the other way round." };
  }
  return { ok: true, rootId };
}

/**
 * Who hears about it when a report is answered: whoever sent it and whoever
 * sent the same thing, each once. Visitors have no account to hear on.
 */
export function recipientsOf(reports: readonly { userId: string | null }[]): string[] {
  return [...new Set(reports.flatMap((report) => (report.userId ? [report.userId] : [])))];
}

type Answerable = { status: FeedbackStatus; reply: string | null };

/**
 * Whether this save should tell the reporters something.
 *
 * When there is a new reply, or when the report has just been closed — fixed
 * or turned down. Not when it is merely acknowledged, which is a state of the
 * queue and not news to anybody, and not when it is marked a duplicate: that
 * person hears when the original is answered.
 */
export function shouldTellReporters(before: Answerable, after: Answerable): boolean {
  const newReply = Boolean(after.reply?.trim()) && after.reply?.trim() !== before.reply?.trim();
  const justClosed = (after.status === "DONE" || after.status === "DECLINED") && after.status !== before.status;
  return newReply || justClosed;
}

/**
 * What they are sent. The reply when there is one; otherwise a sentence that
 * says what happened, rather than a notification that says only "update".
 */
export function replyNotification(report: { kind: FeedbackKind; status: FeedbackStatus; reply: string | null }) {
  const title = report.kind === "PROBLEM" ? "About the problem you reported" : "About your suggestion";
  const reply = report.reply?.trim();
  const body =
    reply ||
    (report.status === "DONE"
      ? report.kind === "PROBLEM"
        ? "It's fixed. Thank you for telling us."
        : "It's done. Thank you for suggesting it."
      : report.status === "DECLINED"
        ? "We've looked at it, and won't be changing this."
        : "There's news on what you told us.");
  return { title, body, url: "/feedback" };
}

/**
 * Whether to tell whoever looks after the queue that something has arrived.
 *
 * Only when it arrives in an empty queue: one notification per pile, not one
 * per report. Twenty people hitting the same crash in a minute is one thing to
 * look at, and twenty pushes about it would be a reason to switch them off.
 */
export function shouldTellTriagers(waitingBefore: number): boolean {
  return waitingBefore === 0;
}

// ---------------------------------------------------------- what they see --

/**
 * A member's own report as they see it. A duplicate takes its original's
 * status and reply, since that is the answer they will get — "already
 * reported" on its own would read as being brushed off.
 */
export function asSeenByReporter(
  report: { kind: FeedbackKind; status: FeedbackStatus; reply: string | null },
  original: { status: FeedbackStatus; reply: string | null } | null,
): { status: FeedbackStatus; reply: string | null } {
  if (report.status === "DUPLICATE" && original) {
    return { status: original.status === "DUPLICATE" ? "ACCEPTED" : original.status, reply: original.reply };
  }
  return { status: report.status, reply: report.reply };
}
