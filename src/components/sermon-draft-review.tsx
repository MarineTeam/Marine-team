"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { formatClock, parseClock } from "@/lib/sermon-drafts";
import type { draftForReview } from "@/lib/sermon-drafts-query";

type Review = NonNullable<Awaited<ReturnType<typeof draftForReview>>>;

const card = "space-y-3 rounded-lg border border-sep p-4";
const input = "w-full rounded-md border border-sep bg-transparent px-2 py-1.5 text-sm text-ink";
const warning = "text-xs text-amber-700 dark:text-amber-300";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * The draft as an editable form. Everything Claude wrote is a suggestion:
 * the summary can be rewritten, chapters renamed and retimed, questions
 * reworded or left out. Chapters and quotes that weren't found in the
 * transcript start unticked and say so.
 */
export function SermonDraftReview({
  review,
  canDraft,
  canMakeGuides,
}: {
  review: Review;
  canDraft: boolean;
  canMakeGuides: boolean;
}) {
  const router = useRouter();
  const { video, draft } = review;
  const waiting = draft?.status === "QUEUED" || draft?.status === "RUNNING";

  // While it's being written, look again every few seconds.
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [waiting, router]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(path: string, method: string, body?: unknown) {
    setBusy(true);
    setError(null);
    const response = await fetch(path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    setBusy(false);
    const json = await response.json().catch(() => null);
    if (!response.ok) {
      setError(typeof json?.error === "string" ? json.error : "That didn't work.");
      return null;
    }
    return json;
  }

  async function draftAgain() {
    if (draft?.status === "READY" && !draft.appliedAt && !confirm("Throw this draft away and write a new one?")) return;
    if (await send(`/api/admin/sermon-drafts/${video.id}`, "POST")) router.refresh();
  }

  async function discard() {
    if (!confirm("Throw this draft away? Anything you've applied from it stays.")) return;
    if (await send(`/api/admin/sermon-drafts/${video.id}`, "DELETE")) router.refresh();
  }

  const draftButton = canDraft && !waiting && (
    <button type="button" onClick={draftAgain} disabled={busy} className="text-sm text-accent hover:underline disabled:opacity-50">
      {draft ? "Draft again" : "Draft a summary, chapters and questions"}
    </button>
  );

  if (!draft || waiting || draft.status === "FAILED") {
    return (
      <section className={card}>
        {!draft && <p className="text-sm text-sec">No draft of this sermon yet.</p>}
        {waiting && (
          <p className="text-sm text-sec" role="status">
            Drafting — this usually takes a minute or two. You can leave this page; it carries on without you.
          </p>
        )}
        {draft?.status === "FAILED" && (
          <p className="text-sm text-red-600" role="alert">
            It didn&apos;t work: {draft.error}
          </p>
        )}
        {video.problem === "no_transcript" && <p className="text-sm text-sec">This video has no transcript.</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-4">
          {draftButton}
          {draft?.status === "FAILED" && (
            <button type="button" onClick={discard} disabled={busy} className="text-sm text-sec hover:text-red-600">
              Clear
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <ReadyDraft
      review={review}
      canMakeGuides={canMakeGuides}
      busy={busy}
      error={error}
      send={send}
      onApplied={() => router.refresh()}
      footer={
        <div className="flex flex-wrap gap-4 text-sm">
          {draftButton}
          <button type="button" onClick={discard} disabled={busy} className="text-sec hover:text-red-600">
            Throw away
          </button>
        </div>
      }
      when={when}
    />
  );
}

type ChapterRow = { title: string; quote: string; found: boolean; time: string; ticked: boolean };
type QuestionRow = { question: string; quote: string | null; found: boolean; ticked: boolean };

function ReadyDraft({
  review,
  canMakeGuides,
  busy,
  error,
  send,
  onApplied,
  footer,
  when,
}: {
  review: Review;
  canMakeGuides: boolean;
  busy: boolean;
  error: string | null;
  send: (path: string, method: string, body?: unknown) => Promise<{ guide?: { slug: string } | null } | null>;
  onApplied: () => void;
  footer: React.ReactNode;
  when: (iso: string) => string;
}) {
  const { video } = review;
  const draft = review.draft!;
  const [summary, setSummary] = useState(draft.summary ?? "");
  const [useSummary, setUseSummary] = useState(Boolean(draft.summary));
  const [chapters, setChapters] = useState<ChapterRow[]>(() =>
    draft.chapters.map((chapter) => ({
      title: chapter.title,
      quote: chapter.quote,
      found: chapter.offset !== null,
      time: chapter.seconds === null ? "" : formatClock(chapter.seconds),
      ticked: chapter.seconds !== null,
    })),
  );
  const [useChapters, setUseChapters] = useState(draft.chapters.some((chapter) => chapter.seconds !== null));
  const [questions, setQuestions] = useState<QuestionRow[]>(() =>
    draft.questions.map((question) => ({ ...question, ticked: question.found })),
  );
  const [makeGuide, setMakeGuide] = useState(canMakeGuides && draft.questions.length > 0);
  const [problem, setProblem] = useState<string | null>(null);
  const [applied, setApplied] = useState<{ guideSlug: string | null } | null>(null);

  const editChapter = (index: number, change: Partial<ChapterRow>) =>
    setChapters((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
  const editQuestion = (index: number, change: Partial<QuestionRow>) =>
    setQuestions((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));

  async function apply() {
    setProblem(null);
    let chosenChapters: { title: string; seconds: number }[] | null = null;
    if (useChapters) {
      chosenChapters = [];
      for (const row of chapters.filter((chapter) => chapter.ticked)) {
        const seconds = parseClock(row.time);
        if (seconds === null) {
          setProblem(`Give "${row.title}" a time, like 12:05 — or untick it.`);
          return;
        }
        chosenChapters.push({ title: row.title, seconds });
      }
      if (chosenChapters.length === 0) {
        setProblem("Tick at least one chapter, or don't replace the chapters.");
        return;
      }
    }
    const replacing = useChapters && video.chapters.length > 0;
    if (replacing && !confirm(`Replace the video's ${video.chapters.length} chapters with these?`)) return;
    const result = await send(`/api/admin/sermon-drafts/${video.id}/apply`, "POST", {
      summary: useSummary ? summary : null,
      chapters: chosenChapters,
      questions: makeGuide
        ? questions
            .filter((question) => question.ticked)
            // A quote that wasn't found never goes to a group under the preacher's name.
            .map((question) => ({ question: question.question, quote: question.found ? question.quote : null }))
        : null,
    });
    if (result) {
      setApplied({ guideSlug: result.guide?.slug ?? null });
      onApplied();
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-ter">
        Drafted {draft.finishedAt ? when(draft.finishedAt) : ""} for {draft.requestedByEmail}
        {draft.model ? ` by ${draft.model}` : ""}.
        {draft.appliedAt && ` Applied ${when(draft.appliedAt)} by ${draft.appliedByEmail}.`}
      </p>
      {draft.transcriptChanged && (
        <p className={warning}>
          The transcript has been changed since this was drafted, so the quotes were checked against the old words.
          Draft again to check them against the new ones.
        </p>
      )}

      <section className={card}>
        <label className="flex items-center gap-2 text-sm font-semibold text-ink">
          <input type="checkbox" checked={useSummary} onChange={(event) => setUseSummary(event.target.checked)} />
          Summary — use as the video&apos;s description
        </label>
        <textarea value={summary} onChange={(event) => setSummary(event.target.value)} rows={7} className={input} aria-label="Summary" />
        {video.description && (
          <details className="text-xs text-sec">
            <summary className="cursor-pointer">The description it has now, which this replaces</summary>
            <p className="mt-1 whitespace-pre-wrap">{video.description}</p>
          </details>
        )}
      </section>

      <section className={card}>
        <label className="flex items-center gap-2 text-sm font-semibold text-ink">
          <input type="checkbox" checked={useChapters} onChange={(event) => setUseChapters(event.target.checked)} />
          Chapters — {video.chapters.length > 0 ? `replace the ${video.chapters.length} it has now` : "add to the video"}
        </label>
        <p className="text-xs text-ter">
          Times are estimated from where the words fall in the transcript{video.durationSeconds ? "" : " — this video's running time isn't known, so set each one"}.
          Check them against the video.
        </p>
        <ul className="space-y-2">
          {chapters.map((chapter, index) => (
            <li key={index} className="space-y-1 rounded-md border border-sep p-2">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={chapter.ticked}
                  onChange={(event) => editChapter(index, { ticked: event.target.checked })}
                  aria-label={`Use "${chapter.title}"`}
                />
                <input
                  value={chapter.time}
                  onChange={(event) => editChapter(index, { time: event.target.value })}
                  placeholder="m:ss"
                  className="w-20 rounded-md border border-sep bg-transparent px-2 py-1 text-sm tabular-nums text-ink"
                  aria-label={`When "${chapter.title}" starts`}
                />
                <input
                  value={chapter.title}
                  onChange={(event) => editChapter(index, { title: event.target.value })}
                  className={input}
                  aria-label="Chapter name"
                />
              </div>
              <p className="pl-6 text-xs text-sec">Opens: “{chapter.quote}”</p>
              {!chapter.found && (
                <p className={`pl-6 ${warning}`}>These words weren&apos;t found in the transcript. Set the time yourself, or leave it out.</p>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className={card}>
        <label className="flex items-center gap-2 text-sm font-semibold text-ink">
          <input
            type="checkbox"
            checked={makeGuide}
            disabled={!canMakeGuides}
            onChange={(event) => setMakeGuide(event.target.checked)}
          />
          Questions — make a discussion guide for small groups
        </label>
        <p className="text-xs text-ter">
          {canMakeGuides
            ? "It's made unpublished, linked to this video, for you or the groups' leaders to publish when it's ready."
            : "Making a guide needs “Manage events, forms and groups”. You can still read the questions here."}
        </p>
        {video.discussionGuides.length > 0 && (
          <p className="text-xs text-sec">
            Already linked to this video:{" "}
            {video.discussionGuides.map((guide, index) => (
              <span key={guide.id}>
                {index > 0 && ", "}
                <Link href={`/guides/${guide.slug}`} className="text-accent hover:underline">
                  {guide.title}
                </Link>
                {!guide.published && " (unpublished)"}
              </span>
            ))}
          </p>
        )}
        <ol className="space-y-2">
          {questions.map((question, index) => (
            <li key={index} className="space-y-1 rounded-md border border-sep p-2">
              <div className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-2"
                  checked={question.ticked}
                  onChange={(event) => editQuestion(index, { ticked: event.target.checked })}
                  aria-label={`Use question ${index + 1}`}
                />
                <textarea
                  value={question.question}
                  onChange={(event) => editQuestion(index, { question: event.target.value })}
                  rows={2}
                  className={input}
                  aria-label={`Question ${index + 1}`}
                />
              </div>
              {question.quote && (
                <p className={`pl-6 text-xs ${question.found ? "text-sec" : "text-ter line-through"}`}>“{question.quote}”</p>
              )}
              {!question.found && (
                <p className={`pl-6 ${warning}`}>
                  This quote wasn&apos;t found in the transcript, so it won&apos;t go in the guide. Check the question still makes sense without it.
                </p>
              )}
            </li>
          ))}
        </ol>
      </section>

      {(problem || error) && (
        <p className="text-sm text-red-600" role="alert">
          {problem ?? error}
        </p>
      )}
      {applied && (
        <p className="text-sm text-ink" role="status">
          Applied.{" "}
          <Link href={`/videos/${video.slug}`} className="text-accent hover:underline">
            See the video
          </Link>
          {applied.guideSlug && (
            <>
              {" · "}
              <Link href={`/guides/${applied.guideSlug}`} className="text-accent hover:underline">
                Open the draft guide
              </Link>
            </>
          )}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={apply}
          disabled={busy || (!useSummary && !useChapters && !makeGuide)}
          className="btn-primary rounded-md px-4 py-2 text-sm disabled:opacity-50"
        >
          {busy ? "Applying…" : "Apply what's ticked"}
        </button>
        {footer}
      </div>
    </div>
  );
}
