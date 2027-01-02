"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { MAX_QUESTION } from "@/lib/meaning-search";
import { NOT_FOUND, type Segment, type SourceView } from "@/lib/sermon-answers";

type Answer = { found: boolean; segments: Segment[]; sources: SourceView[] };
type State =
  | { kind: "idle" }
  | { kind: "busy"; question: string }
  | { kind: "done"; question: string; answer: Answer }
  | { kind: "error"; question: string; message: string };

const EXAMPLES = ["What has our church taught about anxiety?", "How should I pray when God feels far away?", "What does forgiveness look like?"];

function videoHref(source: SourceView): string {
  return source.startSeconds === null ? `/videos/${source.slug}` : `/videos/${source.slug}?t=${source.startSeconds}`;
}

/**
 * The question box, the answer and its sources.
 *
 * The answer's numbers are links to the sources below, and each source is
 * a link into its video at about the moment it was said. The preacher's words
 * are shown under each, so a reader can see what a point rests on without
 * leaving the page.
 */
export function AskSermons({ initial }: { initial: string }) {
  const [question, setQuestion] = useState(initial);
  const [state, setState] = useState<State>({ kind: "idle" });

  async function ask(asked: string) {
    const trimmed = asked.trim();
    if (!trimmed) return;
    setState({ kind: "busy", question: trimmed });
    try {
      const response = await fetch("/api/sermons/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
      });
      const body = (await response.json().catch(() => ({}))) as Partial<Answer> & { error?: string };
      if (!response.ok) {
        setState({ kind: "error", question: trimmed, message: body.error ?? "That didn't work. Try again in a moment." });
        return;
      }
      setState({
        kind: "done",
        question: trimmed,
        answer: { found: Boolean(body.found), segments: body.segments ?? [], sources: body.sources ?? [] },
      });
    } catch {
      setState({ kind: "error", question: trimmed, message: "Couldn't reach the site. Check your connection and try again." });
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask(question);
  }

  const busy = state.kind === "busy";

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="space-y-2">
        <label htmlFor="ask-question" className="sr-only">
          Your question
        </label>
        <textarea
          id="ask-question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              if (!busy) void ask(question);
            }
          }}
          maxLength={MAX_QUESTION}
          rows={2}
          placeholder="What has our church taught about…"
          className="w-full resize-none rounded-md border border-sep bg-transparent px-3 py-2 text-ink"
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={busy || !question.trim()}
            className="rounded-md btn-primary text-white px-4 py-1.5 text-sm disabled:opacity-50"
          >
            {busy ? "Reading the sermons…" : "Ask"}
          </button>
          <span className="text-xs text-ter">Answers are written by an AI model, from our sermons only.</span>
        </div>
      </form>

      {state.kind === "idle" && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">For example</p>
          <ul className="flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <li key={example}>
                <button
                  type="button"
                  onClick={() => {
                    setQuestion(example);
                    void ask(example);
                  }}
                  className="rounded-full border border-sep px-3 py-1 text-sm text-sec hover:text-ink"
                >
                  {example}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div aria-live="polite" className="space-y-6">
        {state.kind === "busy" && (
          <p className="text-sm text-sec">Finding what our preachers have said about that. This can take half a minute.</p>
        )}

        {state.kind === "error" && (
          <div className="space-y-3 rounded-lg border border-sep p-4">
            <p className="text-sm text-sec">{state.message}</p>
            <button type="button" onClick={() => void ask(state.question)} className="rounded-md border border-sep px-3 py-1.5 text-sm">
              Try again
            </button>
          </div>
        )}

        {state.kind === "done" && !state.answer.found && (
          <div className="space-y-2 rounded-lg border border-sep p-4">
            <p className="text-sm text-sec">{NOT_FOUND}</p>
            <Link href={`/search?q=${encodeURIComponent(state.question)}`} className="text-sm text-accent">
              Search for &ldquo;{state.question}&rdquo;
            </Link>
          </div>
        )}

        {state.kind === "done" && state.answer.found && <AnswerView question={state.question} answer={state.answer} />}
      </div>
    </div>
  );
}

function AnswerView({ question, answer }: { question: string; answer: Answer }) {
  return (
    <article className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink">{question}</h2>
        <div className="whitespace-pre-line leading-relaxed text-ink">
          {answer.segments.map((segment, index) => (
            <span key={index}>
              {segment.text}
              {segment.cites.map((n) => (
                <a
                  key={n}
                  href={`#source-${n}`}
                  aria-label={`Source ${n}`}
                  className="ml-0.5 align-super text-[11px] font-semibold text-accent no-underline"
                >
                  [{n}]
                </a>
              ))}
            </span>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">Where it was said</h3>
        <ol className="space-y-3">
          {answer.sources.map((source) => (
            <li key={source.n} id={`source-${source.n}`} className="scroll-mt-24 rounded-lg border border-sep p-3">
              <Link href={videoHref(source)} className="group flex gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-chip text-xs font-semibold text-sec">
                  {source.n}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink group-hover:underline">{source.title}</span>
                  <span className="block text-xs text-ter">
                    {[source.series, source.speaker, source.when].filter(Boolean).join(" · ")}
                  </span>
                  <blockquote className="mt-1.5 border-l-2 border-sep pl-3 text-sm text-sec italic">
                    &ldquo;{source.quote}&rdquo;
                  </blockquote>
                </span>
              </Link>
            </li>
          ))}
        </ol>
        <p className="text-xs text-ter">
          The answer was written by an AI model from passages of our sermon transcripts, and every numbered source has
          been checked against them word for word. It can still get the emphasis wrong, so listen to the moments
          themselves — and for anything that matters, talk to one of the pastors. Times are worked out from the
          transcript, so they&apos;re close rather than exact.
        </p>
      </section>
    </article>
  );
}
