"use client";

import { useState } from "react";
import type { callForParent } from "@/lib/checkin-calls-query";

type Call = Awaited<ReturnType<typeof callForParent>>;

/** The call, big enough to read walking, and one button. */
export function CallAnswer({ call }: { call: Call }) {
  const [answeredBy, setAnsweredBy] = useState(call.answeredBy);
  const [state, setState] = useState(call.state);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function answer() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/checkin-calls/${call.id}`, { method: "POST" });
      const json = await response.json().catch(() => ({}));
      if (response.status === 409) {
        setState("sorted");
        return;
      }
      if (!response.ok) throw new Error(json.error ?? "That didn't go through. Just head to the room.");
      setAnsweredBy(json.answeredBy);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That didn't go through. Just head to the room.");
    } finally {
      setBusy(false);
    }
  }

  if (state !== "open") {
    return (
      <div className="space-y-2 rounded-xl border border-sep p-6 text-center">
        <p className="text-lg font-semibold text-ink">{state === "collected" ? "Already collected" : "All sorted"}</p>
        <p className="text-sm text-sec">
          {state === "collected" ? "Your child has been collected from " : "They don't need you now at "}
          {call.place}.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 rounded-xl border border-sep p-6 text-center">
      <p className="text-sm font-medium tracking-wide text-sec uppercase">Please come to</p>
      <h1 className="text-2xl font-bold text-ink">{call.place}</h1>
      <p className="text-lg text-ink">{call.line}</p>
      <div>
        <p className="text-xs text-ter">Your code</p>
        <p className="font-mono text-4xl font-bold tracking-[0.3em] text-accent">{call.code}</p>
      </div>
      {answeredBy ? (
        <p role="status" className="rounded-md bg-hover px-3 py-2 text-sm text-ink">
          They know {answeredBy} is on the way.
        </p>
      ) : (
        <button type="button" disabled={busy} onClick={() => void answer()} className="btn-primary w-full rounded-lg px-4 py-3 text-base font-semibold text-white disabled:opacity-60">
          {busy ? "Telling them…" : "On my way"}
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
