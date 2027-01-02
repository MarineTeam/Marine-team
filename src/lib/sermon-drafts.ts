/**
 * The rules for sermon drafts: what is sent, how what comes back is checked,
 * and what applying it means. No database and no network here — see
 * sermon-drafts-query.ts and sermon-drafts-api.ts.
 *
 * The one idea running through it: **Claude suggests, the transcript
 * decides.** A chapter is placed by the words it opens with, and those words
 * are looked for in the transcript; a quote a question hangs on is looked for
 * too. Whatever isn't found is shown to the person reviewing as not found and
 * left unticked, because a quote a preacher never said, put under their name,
 * is the one mistake this feature must not make quietly.
 */

/** Below this a transcript is a fragment — a notice, a reading — and a summary of it would be padding. */
export const MIN_TRANSCRIPT_WORDS = 300;
/**
 * Well past any sermon (an hour is ~9,000 words, ~55,000 characters), and far
 * inside the model's context. A transcript longer than this is something
 * else — a conference day pasted whole — and is refused rather than cut: a
 * summary of the first half, presented as the whole, would be wrong.
 */
export const MAX_TRANSCRIPT_CHARS = 400_000;
export const MAX_CHAPTERS = 12;
export const MAX_QUESTIONS = 12;
/** A quote shorter than this matches too easily to prove anything. */
const MIN_QUOTE_LETTERS = 12;
/** A run that was started this long ago and never finished died with its function. */
export const STALE_RUN_MS = 15 * 60 * 1000;
/** Given up on after this many starts, so a transcript that reliably breaks something isn't retried every night. */
export const MAX_ATTEMPTS = 3;

export function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

/** Why a transcript can't be drafted from, or null if it can. */
export function transcriptProblem(transcript: string | null): "no_transcript" | "too_short" | "too_long" | null {
  if (!transcript?.trim()) return "no_transcript";
  if (transcript.length > MAX_TRANSCRIPT_CHARS) return "too_long";
  if (wordCount(transcript) < MIN_TRANSCRIPT_WORDS) return "too_short";
  return null;
}

export const TRANSCRIPT_PROBLEMS = {
  no_transcript: "This video has no transcript yet.",
  too_short: `The transcript is under ${MIN_TRANSCRIPT_WORDS} words — too little to summarise.`,
  too_long: "The transcript is far longer than a sermon. Split it, or trim it to the talk itself.",
} as const;

/**
 * A fingerprint of the transcript, to notice when it has been corrected since
 * a draft was made. Not a security measure — nothing depends on it being hard
 * to forge — so a small pure hash (cyrb53) rather than node:crypto, which
 * keeps this module usable in the browser alongside formatClock.
 */
export function transcriptHash(transcript: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < transcript.length; i++) {
    const code = transcript.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, "0")}${(h1 >>> 0).toString(16).padStart(8, "0")}:${transcript.length}`;
}

/**
 * Letters and digits only, lower-cased, with each run of anything else made
 * one space — and, for every character kept, where it was in the original.
 *
 * Transcripts disagree with quotes about everything but the words: curly or
 * straight apostrophes, a comma here or not, a line break mid-sentence, "—"
 * against "-". None of that makes a quote less the preacher's.
 */
export function normalizeForMatch(text: string): { text: string; at: number[] } {
  let out = "";
  const at: number[] = [];
  let pendingSpace = false;
  const lowered = text.normalize("NFC");
  for (let i = 0; i < lowered.length; i++) {
    const char = lowered[i];
    if (/[\p{L}\p{N}]/u.test(char)) {
      if (pendingSpace && out.length > 0) {
        out += " ";
        at.push(i);
      }
      pendingSpace = false;
      out += char.toLowerCase();
      at.push(i);
    } else if (/['’‘`]/.test(char) && out.length > 0 && /[\p{L}]/u.test(lowered[i + 1] ?? "")) {
      // An apostrophe inside a word ("don't", "don’t") disappears rather than
      // splitting it, so both spellings become "dont".
      continue;
    } else {
      pendingSpace = true;
    }
  }
  return { text: out, at };
}

/**
 * Where `quote` starts in `transcript`, as a character offset into the
 * original, or null if it isn't there word for word.
 *
 * An ellipsis means something was left out, which makes it a paraphrase of
 * what was said rather than what was said: not found.
 */
export function findQuote(transcript: string, quote: string): number | null {
  if (/\.\.\.|…/.test(quote)) return null;
  const needle = normalizeForMatch(quote).text;
  if (needle.replace(/ /g, "").length < MIN_QUOTE_LETTERS) return null;
  const haystack = normalizeForMatch(transcript);
  const index = haystack.text.indexOf(needle);
  return index === -1 ? null : haystack.at[index];
}

/**
 * Roughly when in the video the words at `offset` are said: the same share of
 * the running time as of the transcript. Rounded down to five seconds, since
 * the estimate is no better than that and a chapter a moment early beats one
 * a moment late. Null when the running time isn't known.
 *
 * Only ever a starting point — the reviewer sets the real time — which is why
 * it is kept apart from the chapter's title and quote rather than stored.
 */
export function estimateSeconds(offset: number, transcriptLength: number, durationSeconds: number | null): number | null {
  if (!durationSeconds || durationSeconds <= 0 || transcriptLength <= 0) return null;
  const share = Math.min(1, Math.max(0, offset / transcriptLength));
  return Math.floor((share * durationSeconds) / 5) * 5;
}

export type RawDraft = {
  summary: string;
  chapters: { title: string; opening_words: string }[];
  questions: { question: string; quote: string | null }[];
};

export type DraftChapter = { title: string; quote: string; offset: number | null };
export type DraftQuestion = { question: string; quote: string | null; found: boolean };
export type CheckedDraft = { summary: string; chapters: DraftChapter[]; questions: DraftQuestion[] };

const clean = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * What came back, checked against the transcript and tidied: blanks dropped,
 * lists capped, chapters found in the transcript put in the order they're
 * said with any two landing on the same words merged, and those not found
 * kept at the end, flagged, for the reviewer to place or drop.
 */
export function checkDraft(raw: RawDraft, transcript: string): CheckedDraft {
  const seen = new Set<number>();
  const found: DraftChapter[] = [];
  const lost: DraftChapter[] = [];
  for (const chapter of raw.chapters) {
    const title = clean(chapter.title).slice(0, 200);
    const quote = clean(chapter.opening_words);
    if (!title) continue;
    const offset = quote ? findQuote(transcript, quote) : null;
    if (offset === null) lost.push({ title, quote, offset: null });
    else if (!seen.has(offset)) {
      seen.add(offset);
      found.push({ title, quote, offset });
    }
  }
  found.sort((a, b) => (a.offset ?? 0) - (b.offset ?? 0));

  const questions: DraftQuestion[] = [];
  for (const item of raw.questions) {
    const question = clean(item.question).slice(0, 1000);
    if (!question) continue;
    const quote = item.quote ? clean(item.quote) : "";
    questions.push(quote ? { question, quote, found: findQuote(transcript, quote) !== null } : { question, quote: null, found: true });
  }

  return {
    summary: raw.summary.trim().replace(/\n{3,}/g, "\n\n").slice(0, 4000),
    chapters: [...found, ...lost].slice(0, MAX_CHAPTERS),
    questions: questions.slice(0, MAX_QUESTIONS),
  };
}

/**
 * The message sent with the system prompt: what the sermon is, then its
 * transcript between tags. Angle brackets are taken out of everything that
 * came from a person, so nothing in a transcript can close the tag early and
 * start speaking as the instructions. A sermon has no use for them.
 */
export function draftMessage(input: {
  title: string;
  speaker: string | null;
  scriptureRefs: readonly string[];
  transcript: string;
}): string {
  const strip = (text: string) => text.replace(/[<>]/g, "");
  const lines = [`Title: ${strip(input.title)}`];
  if (input.speaker) lines.push(`Preacher: ${strip(input.speaker)}`);
  if (input.scriptureRefs.length > 0) lines.push(`Readings: ${input.scriptureRefs.map(strip).join("; ")}`);
  return `${lines.join("\n")}\n\n<transcript>\n${strip(input.transcript)}\n</transcript>`;
}

/** "12:05", "1:02:05" — how a chapter's time is shown and typed. */
export function formatClock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** The reverse of formatClock, accepting "12:05", "1:02:05" or plain seconds. Null if it isn't a time. */
export function parseClock(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+(:\d{1,2}){0,2}$/.test(trimmed)) return null;
  const parts = trimmed.split(":").map(Number);
  if (parts.length > 1 && parts.slice(1).some((part) => part >= 60)) return null;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

export type ChapterChoice = { title: string; seconds: number };

/**
 * Why the chapters a reviewer is applying can't be saved, or null. They go
 * in by time, so two at the same second would be one chapter with two names,
 * and one past the end could never be reached.
 */
export function chaptersProblem(chapters: readonly ChapterChoice[], durationSeconds: number | null): string | null {
  const times = new Set<number>();
  for (const chapter of chapters) {
    if (!chapter.title.trim()) return "Every chapter needs a name.";
    if (durationSeconds && chapter.seconds > durationSeconds) {
      return `"${chapter.title}" starts after the video ends (${formatClock(durationSeconds)}).`;
    }
    if (times.has(chapter.seconds)) return `Two chapters start at ${formatClock(chapter.seconds)}.`;
    times.add(chapter.seconds);
  }
  return null;
}

/** The title a discussion guide made from a draft starts with. The reviewer can change it in the guide editor. */
export function guideTitleFor(videoTitle: string): string {
  return `Questions on "${videoTitle}"`.slice(0, 200);
}

/**
 * Whether a draft needs starting: queued, or started so long ago it must have
 * died with the function running it — and not given up on.
 */
export function needsRun(draft: { status: string; startedAt: Date | null; attempts: number }, now: Date): boolean {
  if (draft.attempts >= MAX_ATTEMPTS) return false;
  if (draft.status === "QUEUED") return true;
  return draft.status === "RUNNING" && (!draft.startedAt || now.getTime() - draft.startedAt.getTime() > STALE_RUN_MS);
}
