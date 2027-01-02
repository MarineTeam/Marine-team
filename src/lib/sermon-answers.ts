import { verifiedQuote, type Candidate, type MomentView } from "@/lib/meaning-search";

/**
 * Asking the sermons a question — the rules, with no database or model here.
 *
 * Somebody asks "What has our church taught about anxiety?" and gets a short
 * answer drawn only from the church's own sermons, each point linked to the
 * moment in a video where it was said. It builds on search by meaning: the
 * same words-a-preacher-would-say and the same passages find what to read.
 * Then, instead of only choosing moments, the model writes an answer from
 * those passages and cites them.
 *
 * What makes "drawn only from the church's sermons" true rather than hoped:
 *
 *   - **Every citation is checked.** The passages go to the model as search
 *     results, a sentence to a block, so what it cites comes back as whole
 *     sentences of a transcript. Each must name a passage it was given and be
 *     found in that passage word for word, or it is dropped.
 *   - **No citation, no answer.** An answer that cites nothing that checks out
 *     was not drawn from the sermons, whatever it says, so it isn't shown:
 *     the member is told the sermons don't seem to speak to it.
 *   - **Sources are shown as the preacher's words**, with a link to about
 *     where they were said, so anybody can hear it for themselves.
 */

/** Passages the model reads for one question: fewer than search by meaning, since it writes about each. */
export const MAX_PASSAGES = 20;
/** Sources one answer may cite. */
export const MAX_SOURCES = 8;
/** Sentences of a passage given as separate blocks. A passage is about a minute of speech. */
const MAX_SENTENCES = 16;
/** A "sentence" longer than this many words is cut, so a block stays citable. */
const MAX_SENTENCE_WORDS = 40;

export const NOT_FOUND =
  "None of the sermons we have transcripts for seem to speak to that. Try asking another way, or search for a word the preacher might have used.";

/**
 * A passage as sentences, each kept as written. A speech-to-text transcript
 * may run for hundreds of words without a full stop, so a long run is cut by
 * words. A loop rather than a regular expression, so it stays linear.
 */
export function sentencesOf(text: string): string[] {
  const out: string[] = [];
  let current = "";
  const push = () => {
    const trimmed = current.trim();
    if (trimmed) {
      const words = trimmed.split(/\s+/);
      for (let index = 0; index < words.length; index += MAX_SENTENCE_WORDS) {
        out.push(words.slice(index, index + MAX_SENTENCE_WORDS).join(" "));
      }
    }
    current = "";
  };
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    current += character;
    if ((character === "." || character === "?" || character === "!") && (index + 1 === text.length || /\s/.test(text[index + 1]))) {
      push();
    }
  }
  push();
  if (out.length <= MAX_SENTENCES) return out;
  return [...out.slice(0, MAX_SENTENCES - 1), out.slice(MAX_SENTENCES - 1).join(" ")];
}

export type SearchResultBlock = {
  type: "search_result";
  source: string;
  title: string;
  content: { type: "text"; text: string }[];
  citations: { enabled: true };
};

/**
 * The passages as search results for the model to cite: named by their ref,
 * titled by their sermon, a sentence to a block so a citation is a sentence.
 */
export function searchResultsFor(
  candidates: readonly Candidate[],
  sermons: ReadonlyMap<string, { title: string; speaker: string | null }>,
): SearchResultBlock[] {
  return candidates.map((candidate) => {
    const sermon = sermons.get(candidate.videoId);
    const title = sermon ? (sermon.speaker ? `${sermon.title} — ${sermon.speaker}` : sermon.title) : "A sermon";
    return {
      type: "search_result",
      source: candidate.ref,
      title,
      content: sentencesOf(candidate.text).map((text) => ({ type: "text", text })),
      citations: { enabled: true },
    };
  });
}

/** The question, as the last thing in the message. */
export function questionText(question: string): string {
  return `<question>${question.replace(/[<>]/g, "")}</question>`;
}

/** A citation as the reply gives it, whatever the SDK calls the fields. */
export type Cite = { source: string | null; index: number | null; citedText: string };
/** A piece of the reply: text, and what it cites. */
export type ReplyBlock = { text: string; cites: Cite[] };

export type Segment = { text: string; cites: number[] };
/** `near` is where the cited passage starts in its transcript, so a repeated sentence is placed at the right one. */
export type Source = { videoId: string; quote: string; near?: number };
export type Answer = { segments: Segment[]; sources: Source[] };

/**
 * The answer, from the reply: its text in pieces, each with the numbers of
 * the sources it rests on. A citation must name a passage that was given and
 * quote it word for word; one that doesn't is dropped. Null when nothing
 * checked out — an answer that cites nothing wasn't drawn from the sermons.
 */
export function answerFrom(blocks: readonly ReplyBlock[], candidates: readonly Candidate[]): Answer | null {
  const byRef = new Map(candidates.map((candidate) => [candidate.ref, candidate]));
  const sources: Source[] = [];
  const numbers = new Map<string, number>();
  const segments: Segment[] = [];
  for (const block of blocks) {
    const cites: number[] = [];
    for (const cite of block.cites) {
      const candidate =
        (cite.source ? byRef.get(cite.source.trim().toLowerCase()) : undefined) ??
        (cite.source === null && cite.index !== null ? candidates[cite.index] : undefined);
      if (!candidate) continue;
      const quote = verifiedQuote(cite.citedText, candidate.text);
      if (!quote) continue;
      const key = `${candidate.videoId}|${quote.toLowerCase()}`;
      let number = numbers.get(key);
      if (number === undefined) {
        if (sources.length === MAX_SOURCES) continue;
        sources.push({ videoId: candidate.videoId, quote, ...(candidate.near === undefined ? {} : { near: candidate.near }) });
        number = sources.length;
        numbers.set(key, number);
      }
      if (!cites.includes(number)) cites.push(number);
    }
    if (!block.text && cites.length === 0) continue;
    const last = segments[segments.length - 1];
    // Uncited text running on from uncited text is one piece.
    if (last && last.cites.length === 0 && cites.length === 0) last.text += block.text;
    else segments.push({ text: block.text, cites });
  }
  if (sources.length === 0) return null;
  return { segments, sources };
}

/** A source as a member sees it: a moment, numbered. */
export type SourceView = MomentView & { n: number };

/**
 * An answer with the sources that are still there, renumbered from 1. A
 * sermon taken down, or a quote its corrected transcript no longer has, drops
 * out; the text that cited only it stays, without the number. If none are
 * left, there's no answer to show.
 */
export function withSources(
  answer: Answer,
  views: readonly (MomentView | null)[],
): { segments: Segment[]; sources: SourceView[] } | null {
  const renumber = new Map<number, number>();
  const sources: SourceView[] = [];
  views.forEach((view, index) => {
    if (!view) return;
    sources.push({ ...view, n: sources.length + 1 });
    renumber.set(index + 1, sources.length);
  });
  if (sources.length === 0) return null;
  return {
    segments: answer.segments.map((segment) => ({
      text: segment.text,
      cites: segment.cites.map((number) => renumber.get(number)).filter((number): number is number => number !== undefined),
    })),
    sources,
  };
}

/** A kept answer, or null if it isn't the shape this code writes. */
export function storedAnswer(segments: unknown, sources: unknown): Answer | null {
  if (!Array.isArray(segments) || !Array.isArray(sources)) return null;
  const okSegments = segments.every(
    (item) => item && typeof item === "object" && typeof item.text === "string" && Array.isArray(item.cites) && item.cites.every((n: unknown) => Number.isInteger(n)),
  );
  const okSources = sources.every(
    (item) =>
      item &&
      typeof item === "object" &&
      typeof item.videoId === "string" &&
      typeof item.quote === "string" &&
      (item.near === undefined || typeof item.near === "number"),
  );
  if (!okSegments || !okSources) return null;
  return { segments: segments as Segment[], sources: sources as Source[] };
}
