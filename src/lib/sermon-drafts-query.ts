import { Prisma } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { nextGuideSlug } from "@/lib/guides-query";
import { requestDraft, SermonDraftError, type SermonDraftConfig } from "@/lib/sermon-drafts-api";
import {
  chaptersProblem,
  checkDraft,
  draftMessage,
  estimateSeconds,
  findQuote,
  guideTitleFor,
  MAX_ATTEMPTS,
  needsRun,
  STALE_RUN_MS,
  TRANSCRIPT_PROBLEMS,
  transcriptHash,
  transcriptProblem,
  wordCount,
  type ChapterChoice,
  type DraftChapter,
  type DraftQuestion,
} from "@/lib/sermon-drafts";

/**
 * The database side of sermon drafts. Drafting is asked for by a person and
 * run in the background (after the response, and by a nightly job for any
 * that died); applying is a person choosing which parts to keep.
 */

/** Videos with a transcript, newest first, with where each one's draft has got to. */
export async function listForAdmin() {
  const videos = await prisma.video.findMany({
    where: { deletedAt: null, transcript: { not: null } },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      title: true,
      createdAt: true,
      transcript: true,
      speaker: { select: { name: true } },
      sermonDraft: { select: { status: true, error: true, requestedAt: true, appliedAt: true, attempts: true } },
    },
  });
  return videos
    .filter((video) => video.transcript?.trim())
    .map(({ transcript, ...video }) => ({
      ...video,
      speaker: video.speaker?.name ?? null,
      words: wordCount(transcript ?? ""),
      problem: transcriptProblem(transcript),
    }));
}

/**
 * Asks for a draft of this video, replacing any earlier one. Refused while
 * one is being written, and for a transcript there's no sense drafting from.
 */
export async function queueDraft(videoId: string, email: string) {
  const video = await prisma.video.findFirst({
    where: { id: videoId, deletedAt: null },
    select: { id: true, title: true, transcript: true, sermonDraft: { select: { status: true, startedAt: true, attempts: true } } },
  });
  if (!video) throw new ApiError(404, "not_found", "That video isn't here.");
  const problem = transcriptProblem(video.transcript);
  if (problem) throw new ApiError(409, problem, TRANSCRIPT_PROBLEMS[problem]);
  const current = video.sermonDraft;
  if (current?.status === "RUNNING" && !needsRun({ ...current, attempts: 0 }, new Date())) {
    throw new ApiError(409, "running", "A draft of this one is being written now.");
  }
  const fresh = {
    status: "QUEUED" as const,
    error: null,
    transcriptHash: null,
    model: null,
    summary: null,
    chapters: Prisma.DbNull,
    questions: Prisma.DbNull,
    inputTokens: null,
    outputTokens: null,
    attempts: 0,
    requestedByEmail: email,
    requestedAt: new Date(),
    startedAt: null,
    finishedAt: null,
    appliedAt: null,
    appliedByEmail: null,
  };
  const draft = await prisma.sermonDraft.upsert({
    where: { videoId },
    create: { videoId, ...fresh },
    update: fresh,
    select: { id: true },
  });
  await logAudit(email, "queue-sermon-draft", "video", videoId, video.title);
  return draft;
}

export type RunOutcome = "ready" | "failed" | "skipped";

/**
 * Writes one draft. Claims it first — QUEUED, or RUNNING so long it must have
 * died — so two runners can't both pay for the same sermon. A failure is
 * written down with its reason; only a failure of our own code is rethrown.
 */
export async function runDraft(draftId: string, config: SermonDraftConfig): Promise<RunOutcome> {
  const now = new Date();
  const draft = await prisma.sermonDraft.findUnique({
    where: { id: draftId },
    select: { id: true, status: true, startedAt: true, attempts: true },
  });
  if (!draft || !needsRun(draft, now)) return "skipped";
  const claimed = await prisma.sermonDraft.updateMany({
    where: { id: draftId, status: draft.status, attempts: draft.attempts },
    data: { status: "RUNNING", startedAt: now, attempts: { increment: 1 }, error: null },
  });
  if (claimed.count === 0) return "skipped";

  const video = await prisma.sermonDraft.findUniqueOrThrow({ where: { id: draftId } }).video({
    select: { title: true, transcript: true, scriptureRefs: true, speaker: { select: { name: true } } },
  });
  const fail = async (reason: string) => {
    await prisma.sermonDraft.update({
      where: { id: draftId },
      data: { status: "FAILED", error: reason, finishedAt: new Date() },
    });
    return "failed" as const;
  };
  const transcript = video?.transcript ?? null;
  const problem = transcriptProblem(transcript);
  if (!video || !transcript || problem) return fail(problem ? TRANSCRIPT_PROBLEMS[problem] : "The video has gone.");

  try {
    const reply = await requestDraft(
      config,
      draftMessage({ title: video.title, speaker: video.speaker?.name ?? null, scriptureRefs: video.scriptureRefs, transcript }),
    );
    const checked = checkDraft(reply.draft, transcript);
    if (!checked.summary && checked.chapters.length === 0 && checked.questions.length === 0) {
      return fail("The reply had nothing in it. Try again.");
    }
    await prisma.sermonDraft.update({
      where: { id: draftId },
      data: {
        status: "READY",
        transcriptHash: transcriptHash(transcript),
        model: reply.model,
        summary: checked.summary,
        chapters: checked.chapters as unknown as Prisma.InputJsonValue,
        questions: checked.questions as unknown as Prisma.InputJsonValue,
        inputTokens: reply.inputTokens,
        outputTokens: reply.outputTokens,
        finishedAt: new Date(),
      },
    });
    return "ready";
  } catch (error) {
    if (error instanceof SermonDraftError) return fail(error.message);
    // Our own mistake: say something the admin can act on, keep the detail for the log.
    console.error("sermon draft failed", draftId, error);
    return fail("Something went wrong on our side while drafting. Try again, and tell whoever looks after the site if it keeps happening.");
  }
}

/** Runs what is waiting, oldest first, starting no new one once `budgetMs` has gone. */
export async function runWaiting(config: SermonDraftConfig, budgetMs: number) {
  const started = Date.now();
  // One that died on its last allowed try would otherwise say "drafting" for
  // ever, with nothing offered but waiting. Say it failed, so it can be asked for again.
  const gaveUp = await prisma.sermonDraft.updateMany({
    where: { status: "RUNNING", attempts: { gte: MAX_ATTEMPTS }, startedAt: { lt: new Date(started - STALE_RUN_MS) } },
    data: {
      status: "FAILED",
      error: `Gave up after ${MAX_ATTEMPTS} tries: it kept running out of time. Try again, or try a shorter transcript.`,
      finishedAt: new Date(),
    },
  });
  const waiting = await prisma.sermonDraft.findMany({
    where: { status: { in: ["QUEUED", "RUNNING"] }, attempts: { lt: MAX_ATTEMPTS } },
    orderBy: { requestedAt: "asc" },
    select: { id: true, status: true, startedAt: true, attempts: true },
  });
  const due = waiting.filter((draft) => needsRun(draft, new Date()));
  const outcome = { ready: 0, failed: 0, left: 0, gaveUp: gaveUp.count };
  for (const [index, draft] of due.entries()) {
    if (Date.now() - started > budgetMs) {
      outcome.left = due.length - index;
      break;
    }
    const result = await runDraft(draft.id, config);
    if (result === "ready") outcome.ready++;
    if (result === "failed") outcome.failed++;
  }
  return outcome;
}

/** Everything the review page needs: the video as it is now, and the draft with a suggested time for each chapter. */
export async function draftForReview(videoId: string) {
  const video = await prisma.video.findFirst({
    where: { id: videoId, deletedAt: null },
    select: {
      id: true,
      title: true,
      slug: true,
      description: true,
      durationSeconds: true,
      transcript: true,
      speaker: { select: { name: true } },
      chapters: { orderBy: { position: "asc" }, select: { title: true, timestampSeconds: true } },
      discussionGuides: { orderBy: { createdAt: "desc" }, select: { id: true, slug: true, title: true, published: true } },
      sermonDraft: true,
    },
  });
  if (!video) return null;
  const { transcript, sermonDraft: draft, ...rest } = video;
  const length = transcript?.length ?? 0;
  const chapters = ((draft?.chapters ?? []) as unknown as DraftChapter[]).map((chapter) => ({
    ...chapter,
    seconds: chapter.offset === null ? null : estimateSeconds(chapter.offset, length, video.durationSeconds),
  }));
  return {
    video: { ...rest, speaker: rest.speaker?.name ?? null, problem: transcriptProblem(transcript) },
    draft: draft && {
      status: draft.status,
      error: draft.error,
      model: draft.model,
      summary: draft.summary,
      chapters,
      questions: (draft.questions ?? []) as unknown as DraftQuestion[],
      requestedAt: draft.requestedAt.toISOString(),
      requestedByEmail: draft.requestedByEmail,
      finishedAt: draft.finishedAt?.toISOString() ?? null,
      appliedAt: draft.appliedAt?.toISOString() ?? null,
      appliedByEmail: draft.appliedByEmail,
      attempts: draft.attempts,
      // Corrected since: quotes were checked against the old words.
      transcriptChanged: Boolean(draft.transcriptHash && transcript && draft.transcriptHash !== transcriptHash(transcript)),
    },
  };
}

export type ApplyInput = {
  summary: string | null;
  chapters: ChapterChoice[] | null;
  questions: { question: string; quote: string | null }[] | null;
};

/**
 * Copies the parts a reviewer chose into the places members see them: the
 * summary into the video's description, the chapters in place of the ones it
 * has, the questions into a new, unpublished discussion guide. Each is
 * optional, and all happen or none do. The guide is left unpublished so it
 * goes through the same hands as any other guide before a group sees it.
 */
export async function applyDraft(videoId: string, email: string, input: ApplyInput, canMakeGuide: boolean) {
  const video = await prisma.video.findFirst({
    where: { id: videoId, deletedAt: null },
    select: { id: true, title: true, durationSeconds: true, transcript: true, sermonDraft: { select: { status: true } } },
  });
  if (!video) throw new ApiError(404, "not_found", "That video isn't here.");
  if (video.sermonDraft?.status !== "READY") throw new ApiError(409, "not_ready", "There is no finished draft to apply.");
  if (input.summary === null && input.chapters === null && input.questions === null) {
    throw new ApiError(400, "nothing_chosen", "Choose at least one part to apply.");
  }
  if (input.questions !== null && !canMakeGuide) {
    throw new ApiError(403, "no_guides", "Making a discussion guide needs “Manage events, forms and groups”.");
  }
  if (input.questions !== null && input.questions.length === 0) {
    throw new ApiError(400, "no_questions", "Tick at least one question, or don't make a guide.");
  }
  // Checked again here, not just on the page: a quote goes to a group as the
  // preacher's words, so whatever arrives — typed in, or from an old tab —
  // must be in the transcript as it is now.
  const unsaid = input.questions?.find((item) => item.quote && findQuote(video.transcript ?? "", item.quote) === null);
  if (unsaid) {
    throw new ApiError(400, "quote_not_found", `“${unsaid.quote}” isn't in the transcript, so it can't go in the guide as the preacher's words.`);
  }
  const chapters = input.chapters && [...input.chapters].sort((a, b) => a.seconds - b.seconds);
  const problem = chapters && chaptersProblem(chapters, video.durationSeconds);
  if (problem) throw new ApiError(400, "bad_chapters", problem);

  const slug = input.questions ? await nextGuideSlug(guideTitleFor(video.title)) : null;
  const guide = await prisma.$transaction(async (tx) => {
    if (input.summary !== null) {
      await tx.video.update({ where: { id: videoId }, data: { description: input.summary.trim() || null } });
    }
    if (chapters) {
      await tx.chapter.deleteMany({ where: { videoId } });
      await tx.chapter.createMany({
        data: chapters.map((chapter, position) => ({ videoId, title: chapter.title.trim(), timestampSeconds: chapter.seconds, position })),
      });
    }
    let made: { id: string; slug: string } | null = null;
    if (input.questions && slug) {
      const items = input.questions.flatMap((item) => [
        ...(item.quote ? [{ kind: "NOTE" as const, body: `“${item.quote}”` }] : []),
        { kind: "QUESTION" as const, body: item.question.trim() },
      ]);
      made = await tx.discussionGuide.create({
        data: {
          slug,
          title: guideTitleFor(video.title),
          videoId,
          published: false,
          items: { create: items.map((item, position) => ({ ...item, position })) },
        },
        select: { id: true, slug: true },
      });
    }
    await tx.sermonDraft.update({ where: { videoId }, data: { appliedAt: new Date(), appliedByEmail: email } });
    return made;
  });

  const parts = [
    input.summary !== null && "summary",
    chapters && `${chapters.length} chapters`,
    input.questions && `${input.questions.length} questions`,
  ].filter(Boolean);
  await logAudit(email, "apply-sermon-draft", "video", videoId, `${video.title}: ${parts.join(", ")}`);
  return { guide };
}

/** Throws the draft away. What was applied from it stays where it went. */
export async function discardDraft(videoId: string, email: string) {
  const draft = await prisma.sermonDraft.findUnique({ where: { videoId }, select: { status: true } });
  if (!draft) throw new ApiError(404, "not_found", "There's no draft of this one.");
  if (draft.status === "RUNNING") throw new ApiError(409, "running", "It's being written now. Wait for it to finish.");
  await prisma.sermonDraft.delete({ where: { videoId } });
  await logAudit(email, "discard-sermon-draft", "video", videoId, null);
}
