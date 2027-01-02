/**
 * Searching sermons by what they mean rather than the words they use.
 *
 * Somebody types "what do I do with worry" and the sermon that helps them
 * says "anxious", "do not be afraid" and "consider the lilies" — never the
 * word they typed. The ordinary search can't find it; this can.
 *
 * What comes back is **moments, not answers**: a sermon, roughly where in it,
 * and the preacher's own words. Nothing is written on the church's behalf. A
 * model chooses which passages speak to the question, and every quote it
 * gives is checked against the transcript before anybody sees it — one that
 * isn't there word for word is replaced by the passage's own opening, so
 * nothing on the screen was put in a preacher's mouth.
 *
 * It works in three steps, with this file holding the parts that are rules
 * rather than calls:
 *
 * 1. The question becomes words a preacher might actually say about it
 *    (`termsFrom`, from what the model suggests and the question's own words).
 * 2. Transcripts using those words are cut into passages of a minute or so
 *    (`passagesOf`) and the best few are kept (`pickCandidates`), so the
 *    model reads thirty paragraphs, not two hundred sermons.
 * 3. The model picks the passages that genuinely speak to the question and
 *    quotes them (`verifiedQuote` holds it to the transcript), and each
 *    moment is placed in time (`startSecondsFor`).
 *
 * Transcripts carry no timestamps — they are text, typed in or returned by a
 * speech-to-text service as prose — so the time is an estimate from how far
 * through the transcript the quote falls, and the screen says "about".
 */

/** The longest question taken. A question, not a document. */
export const MAX_QUESTION = 200;
/** Moments shown for one question. Enough to choose from; few enough to read. */
export const MAX_MOMENTS = 6;
/** Passages the model is asked to read. */
export const MAX_CANDIDATES = 30;
/** From any one sermon — so one long sermon on the topic doesn't crowd out the rest. */
export const PER_SERMON = 3;
/** Words to search transcripts for, at most. */
export const MAX_TERMS = 24;
/** Roughly a minute of speech. */
export const PASSAGE_WORDS = 130;
/** Seconds to start before the estimate, since it is one. Better a sentence early than a sentence late. */
export const LEAD_SECONDS = 20;

/**
 * Folds a question to the key a cached answer is filed under, so that
 * "Worry?", "worry" and "  worry " are the same question.
 */
export function questionKey(question: string): string {
  return question
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

/** The question as it will be used, or a reason it can't be. */
export function cleanQuestion(input: unknown): { question: string } | { problem: string } {
  const question = typeof input === "string" ? input.replace(/\s+/g, " ").trim() : "";
  if (questionKey(question).length < 3) return { problem: "Ask a question, or name what you're looking for." };
  if (question.length > MAX_QUESTION) return { problem: `Keep it under ${MAX_QUESTION} characters.` };
  return { question };
}

/**
 * Words too common to search a transcript for: every sermon says "God" and
 * "the", so they find everything and tell us nothing.
 */
const STOPWORDS = new Set(
  (
    "a about above after again all also am an and any are as at be because been before being between both but by can " +
    "could did do does doing down during each few for from further had has have having he her here hers him his how i " +
    "if in into is it its itself just me more most my no nor not now of off on once only or other our ours out over own " +
    "same she should so some such than that the their theirs them then there these they this those through to too under " +
    "until up very was we were what when where which while who whom why will with would you your yours " +
    "god jesus christ lord bible sermon sermons church preach preached preacher talk say says said tell about " +
    "find looking want know think help please something anything thing things really"
  ).split(" "),
);

/**
 * The words to look for: what the model suggested, then the question's own
 * words, cleaned and capped.
 *
 * Suggestions come first because they are the point — the question's own
 * words are what the ordinary search already tried. Each is lowercased,
 * stripped of anything a transcript wouldn't contain, and kept only if it is
 * at least three letters and not a word every sermon uses. Phrases are kept
 * whole: "do not be afraid" is worth more than "afraid".
 */
export function termsFrom(question: string, suggested: readonly string[]): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  const add = (raw: string) => {
    const term = raw
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
      .split(/\s+/)
      .filter(Boolean)
      .join(" ");
    if (term.length < 3 || term.length > 40 || seen.has(term)) return;
    if (!term.includes(" ") && STOPWORDS.has(term)) return;
    seen.add(term);
    terms.push(term);
  };
  for (const term of suggested) add(term);
  for (const word of questionKey(question).split(" ")) add(word);
  return terms.slice(0, MAX_TERMS);
}

export type Passage = {
  /** Where it starts and ends in the transcript, as character offsets. */
  start: number;
  end: number;
  text: string;
};

/**
 * Cuts a transcript into passages of about a minute of speech, at sentence
 * ends where there are any.
 *
 * A passage is the unit the model reads and the unit a moment comes from: a
 * sentence is too little to tell what a preacher means, a whole sermon too
 * much to send thirty of. Sentences are kept whole; a "sentence" with no
 * full stop in it for hundreds of words — which a speech-to-text service
 * sometimes produces — is cut by words instead, so no passage runs away.
 *
 * Scans character by character rather than splitting with a regular
 * expression, which keeps it linear on any input.
 */
export function passagesOf(transcript: string, targetWords = PASSAGE_WORDS): Passage[] {
  const passages: Passage[] = [];
  const hardLimit = targetWords * 2;
  let start = -1;
  let words = 0;
  let inWord = false;

  const close = (end: number) => {
    if (start < 0) return;
    const text = transcript.slice(start, end).trim();
    if (text) passages.push({ start, end, text });
    start = -1;
    words = 0;
  };

  for (let index = 0; index < transcript.length; index += 1) {
    const char = transcript[index];
    const space = char === " " || char === "\n" || char === "\t" || char === "\r";
    if (!space && start < 0) start = index;
    if (!space && !inWord) {
      words += 1;
      inWord = true;
    } else if (space) {
      inWord = false;
    }
    const next = transcript[index + 1];
    const sentenceEnd = (char === "." || char === "!" || char === "?") && (next === undefined || next === " " || next === "\n");
    const paragraphEnd = char === "\n" && next === "\n";
    if ((sentenceEnd || paragraphEnd) && words >= targetWords) close(index + 1);
    else if (space && words >= hardLimit) close(index);
  }
  close(transcript.length);
  return passages;
}

/**
 * How well a passage matches the terms: one for each different term in it,
 * more for a phrase, since three words together are rarer than one.
 *
 * Distinct terms rather than a count of hits, so a passage that says "fear"
 * ten times doesn't beat one that speaks of fear, trust and peace.
 */
export function scorePassage(text: string, terms: readonly string[]): number {
  const lower = text.toLowerCase();
  let score = 0;
  for (const term of terms) {
    if (lower.includes(term)) score += 1 + (term.split(" ").length - 1) * 0.5;
  }
  return score;
}

export type Sermon = { id: string; transcript: string };

export type Candidate = Passage & {
  /** What the model is told to call it by — "p7". */
  ref: string;
  videoId: string;
  score: number;
  /** How far through its transcript the passage starts, from 0 to 1 — see `positionOf`. */
  near?: number;
};

/**
 * The passages worth showing the model: the best-matching across all the
 * sermons found, no more than `perSermon` from one, best first, labelled
 * p1, p2… for the model to name.
 *
 * Ties go to the order the sermons came in, then the order in the sermon,
 * so the same library and question always send the same passages.
 */
export function pickCandidates(
  sermons: readonly Sermon[],
  terms: readonly string[],
  { max = MAX_CANDIDATES, perSermon = PER_SERMON } = {},
): Candidate[] {
  const scored: (Passage & { videoId: string; score: number; order: number; near: number })[] = [];
  let order = 0;
  for (const sermon of sermons) {
    const length = Math.max(1, sermon.transcript.length);
    const best = passagesOf(sermon.transcript)
      .map((passage) => ({
        ...passage,
        videoId: sermon.id,
        score: scorePassage(passage.text, terms),
        order: order++,
        near: passage.start / length,
      }))
      .filter((passage) => passage.score > 0)
      .sort((a, b) => b.score - a.score || a.order - b.order)
      .slice(0, perSermon);
    scored.push(...best);
  }
  return scored
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, max)
    .map((passage, index) => ({
      ref: `p${index + 1}`,
      videoId: passage.videoId,
      start: passage.start,
      end: passage.end,
      text: passage.text,
      score: passage.score,
      near: passage.near,
    }));
}

/** Whitespace collapsed and curly quotes straightened, for comparing a quote with the words it came from. */
function folded(text: string): string {
  return text
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”‟]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * A quote without the quotation marks and ellipses a model wraps round it.
 * A loop rather than an anchored regular expression, which would be
 * quadratic on a string of nothing but marks.
 */
function withoutMarks(text: string): string {
  const marks = new Set(['"', "'", ".", "…", " "]);
  let from = 0;
  let to = text.length;
  while (from < to && marks.has(text[from])) from += 1;
  // A sentence's own full stop stays; three of them are the model trimming.
  while (to > from && marks.has(text[to - 1])) {
    if (text[to - 1] !== ".") to -= 1;
    else if (text.slice(to - 3, to) === "...") to -= 3;
    else break;
  }
  return text.slice(from, to);
}

/**
 * The quote as it stands in the passage, or null if it doesn't.
 *
 * The model is asked to copy a sentence or two exactly. This holds it to
 * that: the quote must appear in the passage, ignoring only case, spacing
 * and the shape of quotation marks — and what is returned is the
 * transcript's own text, not the model's copy of it.
 */
export function verifiedQuote(quote: string, passage: string): string | null {
  const wanted = withoutMarks(folded(quote));
  if (wanted.length < 12) return null;
  const source = folded(passage);
  const at = source.toLowerCase().indexOf(wanted.toLowerCase());
  return at < 0 ? null : source.slice(at, at + wanted.length);
}

/**
 * The opening of a passage, for a moment whose quote didn't check out: the
 * preacher's words still, just not the ones the model pointed at.
 */
export function openingOf(passage: string, words = 30): string {
  const all = folded(passage).split(" ");
  return all.length <= words ? all.join(" ") : `${all.slice(0, words).join(" ")}…`;
}

/**
 * Where a quote falls in the whole transcript, from 0 to 1, or null if it
 * isn't there — a transcript corrected since the answer was kept.
 *
 * A preacher may say the same sentence more than once — a refrain, a verse
 * read twice — so `near`, where the passage it was quoted from starts, picks
 * the nearest of them rather than the first. It is only a hint: the quote is
 * still found in today's transcript, so an edit since can't misplace it.
 */
export function positionOf(quote: string, transcript: string, near?: number): number | null {
  const source = folded(transcript).toLowerCase();
  const wanted = folded(quote).replace(/…$/, "").toLowerCase();
  if (!wanted || !source) return null;
  let at = source.indexOf(wanted);
  if (at < 0) return null;
  if (near === undefined || !Number.isFinite(near)) return at / source.length;
  let best = at;
  while (at >= 0) {
    if (Math.abs(at / source.length - near) < Math.abs(best / source.length - near)) best = at;
    at = source.indexOf(wanted, at + 1);
  }
  return best / source.length;
}

/**
 * Seconds into the video to start a moment at, or null without a duration.
 *
 * A proportion of the running time: speech runs at much the same pace
 * through a sermon, so a quote two-thirds through the words is close to
 * two-thirds through the video — close, not exact, which is why it starts
 * a little early (`LEAD_SECONDS`) and the screen says "about".
 */
export function startSecondsFor(position: number, durationSeconds: number | null): number | null {
  if (!durationSeconds || durationSeconds <= 0) return null;
  const at = Math.floor(Math.min(1, Math.max(0, position)) * durationSeconds);
  return Math.max(0, at - LEAD_SECONDS);
}

/** "near the start", "about 14 min in", "about 1 hr 5 min in". */
export function whenLabel(seconds: number | null): string | null {
  if (seconds === null) return null;
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return "near the start";
  if (minutes < 60) return `about ${minutes} min in`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `about ${hours} hr in` : `about ${hours} hr ${rest} min in`;
}

export type Choice = { ref: string; quote: string };
/** `near` is where the quoted passage starts, for `positionOf`; absent in answers kept before it was. */
export type Moment = { videoId: string; quote: string; near?: number };

/** A moment as a member sees it. */
export type MomentView = {
  slug: string;
  title: string;
  series: string | null;
  speaker: string | null;
  quote: string;
  /** Where to start the video, or null when its length isn't known. */
  startSeconds: number | null;
  /** "about 14 min in". */
  when: string | null;
};

/**
 * Turns the model's choices into moments: each named passage looked up,
 * each quote checked, repeats and unknown names dropped, capped.
 *
 * A choice naming a passage that wasn't offered is ignored rather than
 * trusted — the model may only point at what it was shown.
 */
export function momentsFrom(choices: readonly Choice[], candidates: readonly Candidate[]): Moment[] {
  const byRef = new Map(candidates.map((candidate) => [candidate.ref, candidate]));
  const used = new Set<string>();
  const moments: Moment[] = [];
  for (const choice of choices) {
    const candidate = byRef.get(choice.ref.trim().toLowerCase());
    if (!candidate || used.has(candidate.ref)) continue;
    used.add(candidate.ref);
    moments.push({
      videoId: candidate.videoId,
      quote: verifiedQuote(choice.quote, candidate.text) ?? openingOf(candidate.text),
      ...(candidate.near === undefined ? {} : { near: candidate.near }),
    });
    if (moments.length === MAX_MOMENTS) break;
  }
  return moments;
}

/** What the model reads: the question, then each passage under its name and its sermon's title. */
export function candidatesMessage(
  question: string,
  candidates: readonly Candidate[],
  titles: ReadonlyMap<string, string>,
): string {
  const passages = candidates
    .map(
      (candidate) =>
        `<passage ref="${candidate.ref}" sermon="${attribute(titles.get(candidate.videoId) ?? "")}">\n${candidate.text.replace(/<\/?passage/gi, "")}\n</passage>`,
    )
    .join("\n\n");
  return `<question>${question.replace(/[<>]/g, "")}</question>\n\n${passages}`;
}

/** Text that can sit inside a double-quoted attribute of the message above without ending it. */
function attribute(text: string): string {
  return text.replace(/"/g, "'").replace(/[<>]/g, "");
}
