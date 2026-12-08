"use client";

import Link from "next/link";
import { useState } from "react";
import type { MomentView } from "@/lib/meaning-search";

type State =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "done"; moments: MomentView[] }
  | { kind: "error"; message: string };

/**
 * "Moments in sermons" under the ordinary search results: the places where a
 * sermon speaks to what was searched for, even in other words.
 *
 * It waits to be asked rather than running with every search — a fresh one
 * costs the church a little, and most searches are for a title somebody
 * already knows. Keyed by the question on the page, so a new search starts
 * it afresh.
 */
export function MeaningSearch({ question }: { question: string }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function search() {
    setState({ kind: "busy" });
    try {
      const response = await fetch("/api/search/meaning", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const body = (await response.json().catch(() => ({}))) as { moments?: MomentView[]; error?: string };
      if (!response.ok) {
        setState({ kind: "error", message: body.error ?? "That didn't work. Try again in a moment." });
        return;
      }
      setState({ kind: "done", moments: body.moments ?? [] });
    } catch {
      setState({ kind: "error", message: "Couldn't reach the site. Check your connection and try again." });
    }
  }

  return (
    <section className="space-y-3 rounded-lg border border-sep p-4" aria-live="polite">
      <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">Moments in sermons</h2>

      {state.kind === "idle" && (
        <div className="space-y-3">
          <p className="text-sm text-sec">
            Find where a sermon speaks to &ldquo;{question}&rdquo;, even when it uses other words.
          </p>
          <button type="button" onClick={search} className="rounded-md btn-primary text-white px-4 py-1.5 text-sm">
            Search by meaning
          </button>
        </div>
      )}

      {state.kind === "busy" && <p className="text-sm text-sec">Reading the sermons…</p>}

      {state.kind === "error" && (
        <div className="space-y-3">
          <p className="text-sm text-sec">{state.message}</p>
          <button type="button" onClick={search} className="rounded-md border border-sep px-3 py-1.5 text-sm">
            Try again
          </button>
        </div>
      )}

      {state.kind === "done" && state.moments.length === 0 && (
        <p className="text-sm text-sec">No sermon seems to speak to that directly.</p>
      )}

      {state.kind === "done" && state.moments.length > 0 && (
        <>
          <ul className="divide-y divide-sep">
            {state.moments.map((moment, index) => (
              <li key={`${moment.slug}-${index}`} className="py-3 first:pt-0">
                <Link
                  href={moment.startSeconds === null ? `/videos/${moment.slug}` : `/videos/${moment.slug}?t=${moment.startSeconds}`}
                  className="group block"
                >
                  <span className="block text-sm font-medium text-ink group-hover:underline">{moment.title}</span>
                  <span className="block text-xs text-ter">
                    {[moment.series, moment.speaker, moment.when].filter(Boolean).join(" · ")}
                  </span>
                  <blockquote className="mt-1.5 border-l-2 border-sep pl-3 text-sm text-sec italic">
                    &ldquo;{moment.quote}&rdquo;
                  </blockquote>
                </Link>
              </li>
            ))}
          </ul>
          <p className="text-xs text-ter">
            The preachers&apos; own words, picked out of the transcripts by an AI model. Times are worked out from
            the transcript, so they&apos;re close rather than exact.
          </p>
        </>
      )}
    </section>
  );
}
