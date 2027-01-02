import { ApiError } from "@/lib/api-guard";
import { publishedNow } from "@/lib/content";
import { prisma } from "@/lib/db";
import { chooseMoments, meaningSearchConfig, suggestTerms } from "@/lib/meaning-search-api";
import {
  candidatesMessage,
  type Moment,
  type MomentView,
  momentsFrom,
  pickCandidates,
  positionOf,
  questionKey,
  startSecondsFor,
  termsFrom,
  whenLabel,
} from "@/lib/meaning-search";
import { isPluginEnabled } from "@/lib/plugins";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** How long an answer is kept for the next person to ask the same thing. */
const KEEP_FOR = 7 * DAY;
/** Fresh searches one person may make in an hour. Plenty for a person; too few for a script. */
export const PER_PERSON_HOURLY = 20;
/** Sermons whose transcripts are read for one question, newest first. */
const SERMONS_READ = 60;

/**
 * Fresh searches the whole site may make in a day — a ceiling on what the
 * church can be charged, whatever happens. `MEANING_SEARCH_DAILY_LIMIT`.
 */
export function dailyLimit(): number {
  const set = Number(process.env.MEANING_SEARCH_DAILY_LIMIT);
  return Number.isInteger(set) && set > 0 ? set : 200;
}

/**
 * Whether to offer it at all: the plugin on, a key to ask with, and the
 * Transcripts plugin on too — quoting transcripts a church has chosen not to
 * show would show them by another door.
 */
export async function meaningSearchAvailable(): Promise<boolean> {
  if (!meaningSearchConfig()) return false;
  const [on, transcripts] = await Promise.all([isPluginEnabled("meaning-search"), isPluginEnabled("transcripts")]);
  return on && transcripts;
}

/** A kept answer's moments, or none if it isn't the shape this code writes. */
function storedMoments(value: unknown): Moment[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is Moment =>
        typeof item === "object" && item !== null && typeof item.videoId === "string" && typeof item.quote === "string",
    )
    .map((item) => ({ videoId: item.videoId, quote: item.quote, ...(typeof item.near === "number" ? { near: item.near } : {}) }));
}

/**
 * Moments as a member sees them, worked out afresh from the videos as they
 * are now: a sermon since taken down is left out, and so is a quote its
 * corrected transcript no longer contains. Where it falls is measured
 * against today's transcript too.
 */
async function present(moments: readonly Moment[]): Promise<MomentView[]> {
  return (await momentViews(moments)).filter((view): view is MomentView => view !== null);
}

/**
 * Each moment as a member would see it, or null where it can't be shown any
 * more — in the same order, so a caller that numbered them can tell which
 * went. Shared with asking the sermons (lib/sermon-answers-query.ts).
 */
export async function momentViews(moments: readonly Moment[]): Promise<(MomentView | null)[]> {
  if (moments.length === 0) return [];
  const videos = await prisma.video.findMany({
    where: { id: { in: [...new Set(moments.map((moment) => moment.videoId))] }, status: "READY", ...publishedNow() },
    select: {
      id: true,
      slug: true,
      title: true,
      transcript: true,
      durationSeconds: true,
      series: { select: { title: true } },
      speaker: { select: { name: true } },
    },
  });
  const byId = new Map(videos.map((video) => [video.id, video]));
  const views: (MomentView | null)[] = [];
  for (const moment of moments) {
    const video = byId.get(moment.videoId);
    const position = video?.transcript ? positionOf(moment.quote, video.transcript, moment.near) : null;
    if (!video || position === null) {
      views.push(null);
      continue;
    }
    const startSeconds = startSecondsFor(position, video.durationSeconds);
    views.push({
      slug: video.slug,
      title: video.title,
      series: video.series?.title ?? null,
      speaker: video.speaker?.name ?? null,
      quote: moment.quote,
      startSeconds,
      when: whenLabel(startSeconds),
    });
  }
  return views;
}

/**
 * Counts this search against the limits, or refuses it.
 *
 * Only a fresh search counts — an answer already kept costs nothing. The
 * row records who and when, never what; rows older than a day serve
 * neither limit and are cleared as new ones are written.
 */
async function spend(userId: string) {
  const now = Date.now();
  const [mine, everyone] = await Promise.all([
    prisma.meaningSearchUse.count({ where: { userId, createdAt: { gte: new Date(now - HOUR) } } }),
    prisma.meaningSearchUse.count({ where: { createdAt: { gte: new Date(now - DAY) } } }),
  ]);
  if (mine >= PER_PERSON_HOURLY) {
    throw new ApiError(429, "too_many", "That's a lot of searches in an hour. Try again in a little while.");
  }
  if (everyone >= dailyLimit()) {
    throw new ApiError(
      429,
      "daily_limit",
      "Search by meaning has done all the searching it can for today. Try again tomorrow, or use the ordinary search.",
    );
  }
  await prisma.meaningSearchUse.create({ data: { userId } });
  await prisma.meaningSearchUse.deleteMany({ where: { createdAt: { lt: new Date(now - DAY) } } });
}

/**
 * The newest published sermons whose transcripts use any of `terms`, by the
 * trigram index, and their best passages. Shared with asking the sermons.
 */
export async function passagesFor(terms: readonly string[], max?: number) {
  const sermons =
    terms.length === 0
      ? []
      : await prisma.video.findMany({
          where: {
            ...publishedNow(),
            status: "READY",
            OR: terms.map((term) => ({ transcript: { contains: term, mode: "insensitive" as const } })),
          },
          select: { id: true, title: true, transcript: true, speaker: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          take: SERMONS_READ,
        });
  const candidates = pickCandidates(
    sermons.map((sermon) => ({ id: sermon.id, transcript: sermon.transcript ?? "" })),
    terms,
    max ? { max } : undefined,
  );
  return { sermons, candidates };
}

/**
 * Moments in sermons that speak to `question`, for a signed-in member.
 *
 * A question asked in the last week is answered from what was kept. A new
 * one is counted against the limits, then: words to look for from the
 * model; the newest sermons whose transcripts use any of them, by the
 * trigram index; their best passages; the model's choice among those; and
 * every quote checked against the transcript before it is kept or shown.
 * A failure of the model is the caller's to report — never an empty answer
 * kept as though nothing matched.
 */
export async function searchByMeaning(question: string, userId: string): Promise<{ moments: MomentView[]; kept: boolean }> {
  const config = meaningSearchConfig();
  if (!config) throw new ApiError(404, "not_configured", "Not found");
  const key = questionKey(question);

  const kept = await prisma.meaningSearch.findUnique({ where: { key }, select: { moments: true, createdAt: true } });
  if (kept && kept.createdAt.getTime() > Date.now() - KEEP_FOR) {
    return { moments: await present(storedMoments(kept.moments)), kept: true };
  }

  await spend(userId);
  const terms = termsFrom(question, await suggestTerms(config, question));
  const { sermons, candidates } = await passagesFor(terms);
  const choices =
    candidates.length === 0
      ? []
      : await chooseMoments(
          config,
          candidatesMessage(question, candidates, new Map(sermons.map((sermon) => [sermon.id, sermon.title]))),
        );
  const moments = momentsFrom(choices, candidates);

  await prisma.meaningSearch.upsert({
    where: { key },
    create: { key, question, moments },
    update: { question, moments, createdAt: new Date() },
  });
  await prisma.meaningSearch.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_FOR) } } });
  return { moments: await present(moments), kept: false };
}
