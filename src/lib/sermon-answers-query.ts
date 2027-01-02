import { ApiError } from "@/lib/api-guard";
import { prisma } from "@/lib/db";
import { questionKey, termsFrom } from "@/lib/meaning-search";
import { meaningSearchConfig, suggestTerms } from "@/lib/meaning-search-api";
import { momentViews, passagesFor } from "@/lib/meaning-search-query";
import { isPluginEnabled } from "@/lib/plugins";
import {
  MAX_PASSAGES,
  answerFrom,
  searchResultsFor,
  storedAnswer,
  withSources,
  type Answer,
  type Segment,
  type SourceView,
} from "@/lib/sermon-answers";
import { requestAnswer, sermonAnswerConfig } from "@/lib/sermon-answers-api";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** How long an answer is kept for the next person to ask the same thing. */
const KEEP_FOR = 7 * DAY;
/** Fresh questions one person may ask in an hour. */
export const PER_PERSON_HOURLY = 10;

/**
 * Fresh questions the whole site may ask in a day — a ceiling on what the
 * church can be charged, whatever happens. `ASK_SERMONS_DAILY_LIMIT`.
 */
export function dailyLimit(): number {
  const set = Number(process.env.ASK_SERMONS_DAILY_LIMIT);
  return Number.isInteger(set) && set > 0 ? set : 100;
}

/**
 * Whether to offer it: a key to ask with, the plugin on, and Transcripts on
 * too — quoting transcripts a church has chosen not to show would show them
 * by another door.
 */
export async function askSermonsAvailable(): Promise<boolean> {
  if (!sermonAnswerConfig() || !meaningSearchConfig()) return false;
  const [on, transcripts] = await Promise.all([isPluginEnabled("ask-sermons"), isPluginEnabled("transcripts")]);
  return on && transcripts;
}

export type AnswerView = { found: boolean; segments: Segment[]; sources: SourceView[] };
const NOTHING: AnswerView = { found: false, segments: [], sources: [] };

/** An answer as a member sees it, from the videos as they are now. */
async function present(answer: Answer | null): Promise<AnswerView> {
  if (!answer) return NOTHING;
  const shown = withSources(answer, await momentViews(answer.sources));
  return shown ? { found: true, ...shown } : NOTHING;
}

/**
 * Counts this question against the limits, or refuses it. Only a fresh one
 * counts; the row says who and when, never what, and goes after a day.
 */
async function spend(userId: string) {
  const now = Date.now();
  const [mine, everyone] = await Promise.all([
    prisma.sermonAnswerUse.count({ where: { userId, createdAt: { gte: new Date(now - HOUR) } } }),
    prisma.sermonAnswerUse.count({ where: { createdAt: { gte: new Date(now - DAY) } } }),
  ]);
  if (mine >= PER_PERSON_HOURLY) {
    throw new ApiError(429, "too_many", "That's a lot of questions in an hour. Try again in a little while.");
  }
  if (everyone >= dailyLimit()) {
    throw new ApiError(429, "daily_limit", "The sermons have answered all the questions they can for today. Try again tomorrow.");
  }
  await prisma.sermonAnswerUse.create({ data: { userId } });
  await prisma.sermonAnswerUse.deleteMany({ where: { createdAt: { lt: new Date(now - DAY) } } });
}

/**
 * An answer to `question` from the church's sermons, for a signed-in member.
 *
 * A question asked in the last week is answered from what was kept. A new
 * one is counted against the limits, then: words to look for and the
 * passages that use them, as search by meaning finds them; the model's
 * answer from those passages, cited; and each citation checked before the
 * answer is kept or shown. No passages means no call for an answer. A
 * failure of the model is the caller's to report — never kept as though the
 * sermons had nothing to say.
 */
export async function askTheSermons(question: string, userId: string): Promise<{ answer: AnswerView; kept: boolean }> {
  const config = sermonAnswerConfig();
  const termsConfig = meaningSearchConfig();
  if (!config || !termsConfig) throw new ApiError(404, "not_configured", "Not found");
  const key = questionKey(question);

  const kept = await prisma.sermonAnswer.findUnique({ where: { key }, select: { segments: true, sources: true, createdAt: true } });
  if (kept && kept.createdAt.getTime() > Date.now() - KEEP_FOR) {
    return { answer: await present(storedAnswer(kept.segments, kept.sources)), kept: true };
  }

  await spend(userId);
  const terms = termsFrom(question, await suggestTerms(termsConfig, question));
  const { sermons, candidates } = await passagesFor(terms, MAX_PASSAGES);
  let answer: Answer | null = null;
  let usage: { model: string | null; inputTokens: number; outputTokens: number } = { model: null, inputTokens: 0, outputTokens: 0 };
  if (candidates.length > 0) {
    const titles = new Map(sermons.map((sermon) => [sermon.id, { title: sermon.title, speaker: sermon.speaker?.name ?? null }]));
    const reply = await requestAnswer(config, question, searchResultsFor(candidates, titles));
    answer = answerFrom(reply.blocks, candidates);
    usage = { model: reply.model, inputTokens: reply.inputTokens, outputTokens: reply.outputTokens };
  }

  const stored = { question, segments: answer?.segments ?? [], sources: answer?.sources ?? [], ...usage };
  await prisma.sermonAnswer.upsert({ where: { key }, create: { key, ...stored }, update: { ...stored, createdAt: new Date() } });
  await prisma.sermonAnswer.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_FOR) } } });
  return { answer: await present(answer), kept: false };
}
