"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Messages } from "@/lib/i18n/en";
import { format } from "@/lib/i18n";
import { browserContext } from "@/lib/report-context";

type Kind = "PROBLEM" | "IDEA";

/**
 * The "Tell us" form: which of the two it is, and what they want to say.
 *
 * It says what goes with a problem report before it is sent, not in a
 * privacy page nobody opens. An idea carries nothing but its words.
 */
export function FeedbackForm({
  t,
  signedIn,
  fromPath,
  defaultKind,
}: {
  t: Messages["feedback"];
  signedIn: boolean;
  /** The page they came from, already stripped of anything secret. */
  fromPath: string | null;
  defaultKind: Kind;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>(defaultKind);
  const [body, setBody] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [problem, setProblem] = useState<string | null>(null);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setState("sending");
    setProblem(null);
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          source: "FORM",
          body,
          ...(kind === "PROBLEM" ? { path: fromPath, ...browserContext() } : {}),
        }),
      });
      if (!response.ok) {
        const answer = await response.json().catch(() => ({}));
        // A 429's sentence is written for people; anything else gets ours.
        setProblem(response.status === 429 && answer.error ? answer.error : t.couldntSend);
        setState("failed");
        return;
      }
      setBody("");
      setState("sent");
      router.refresh();
    } catch {
      setProblem(t.couldntSend);
      setState("failed");
    }
  }

  const choice = (value: Kind, label: string) => (
    <label
      className={`flex flex-1 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm ${
        kind === value ? "border-accent bg-chip font-medium text-ink" : "border-sep text-sec hover:bg-hover"
      }`}
    >
      <input
        type="radio"
        name="kind"
        value={value}
        checked={kind === value}
        onChange={() => {
          setKind(value);
          setState("idle");
        }}
        className="sr-only"
      />
      {label}
    </label>
  );

  return (
    <form onSubmit={send} className="space-y-4 rounded-xl border border-sep bg-panel p-4">
      <fieldset className="flex flex-col gap-2 sm:flex-row">
        <legend className="sr-only">{t.title}</legend>
        {choice("PROBLEM", t.kindProblem)}
        {choice("IDEA", t.kindIdea)}
      </fieldset>

      <label className="block text-sm">
        <span className="text-sec">{kind === "PROBLEM" ? t.problemPrompt : t.ideaPrompt}</span>
        <textarea
          required
          rows={5}
          maxLength={4000}
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            if (state === "sent") setState("idle");
          }}
          className="mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm"
        />
      </label>

      {kind === "PROBLEM" && (
        <div className="space-y-1 text-xs text-ter">
          {fromPath && <p>{format(t.fromPage, { path: fromPath })}</p>}
          <p>{t.problemIncludes}</p>
        </div>
      )}
      {!signedIn && <p className="text-xs text-ter">{t.signInToHearBack}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={state === "sending" || !body.trim()}
          className="btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60"
        >
          {state === "sending" ? t.sending : t.send}
        </button>
        {state === "sent" && (
          <p className="text-sm text-sec" role="status">
            {signedIn ? t.sent : t.sentVisitor}
          </p>
        )}
        {problem && (
          <p className="text-sm text-red-600" role="alert">
            {problem}
          </p>
        )}
      </div>
    </form>
  );
}
