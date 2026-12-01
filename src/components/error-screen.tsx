"use client";

import { Suspense, use, useContext, useEffect, useState } from "react";
import { FeedbackContext, type FeedbackChrome } from "@/components/feedback-context";
import { browserContext } from "@/lib/report-context";

/**
 * Words for the moment before the reader's language is known, or when it
 * can't be. Four strings rather than the English catalogue, because this
 * component ships with every page and the catalogue is the whole app's text.
 */
const FALLBACK: Pick<FeedbackChrome["t"], "errorTitle" | "errorBody" | "tryAgain" | "goHome"> = {
  errorTitle: "Something went wrong",
  errorBody: "This page couldn't be shown. Trying again often works.",
  tryAgain: "Try again",
  goHome: "Go to the home page",
};

/**
 * What somebody sees when a page breaks: what happened, the two ways out, and
 * — when "Tell us" is on — a box to say what they were doing.
 *
 * The report is never sent by itself. Somebody who hit an error is shown what
 * goes with a report and decides; a page that quietly phoned home every time
 * it failed would be a different and less honest feature.
 */
export function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    // Still in the console for whoever has it open.
    console.error(error);
  }, [error]);

  const chrome = useContext(FeedbackContext);
  const plain = <ErrorBody t={FALLBACK} retry={retry} />;
  if (!chrome) return plain;
  return (
    <Suspense fallback={plain}>
      <Resolved chrome={chrome} error={error} retry={retry} />
    </Suspense>
  );
}

function Resolved({ chrome, error, retry }: { chrome: Promise<FeedbackChrome>; error: unknown; retry: () => void }) {
  const { enabled, t } = use(chrome);
  return (
    <ErrorBody t={t} retry={retry}>
      {enabled && <ErrorReport error={error} t={t} />}
    </ErrorBody>
  );
}

function ErrorBody({
  t,
  retry,
  children,
}: {
  t: typeof FALLBACK;
  retry: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-xl space-y-5 px-4 py-16">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{t.errorTitle}</h1>
        <p className="mt-2 text-sec">{t.errorBody}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => retry()} className="btn-primary rounded-md px-4 py-2 text-sm text-white">
          {t.tryAgain}
        </button>
        {/* A full load, not a client navigation: after an error, the router's
            own state is the thing least worth trusting. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="text-sm text-accent hover:underline">
          {t.goHome}
        </a>
      </div>
      {children}
    </div>
  );
}

/** What can be said about an error without the reporter's help. */
export function describeError(error: unknown): { digest: string | null; message: string | null } {
  if (error instanceof Error) {
    const digest = "digest" in error && typeof error.digest === "string" ? error.digest : null;
    return { digest, message: `${error.name}: ${error.message}` };
  }
  return { digest: null, message: error === undefined || error === null ? null : String(error) };
}

function ErrorReport({ error, t }: { error: unknown; t: FeedbackChrome["t"] }) {
  const [body, setBody] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setState("sending");
    const { digest, message } = describeError(error);
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "PROBLEM",
          source: "ERROR_PAGE",
          body,
          // The server reduces this to a path and takes any secret out of it.
          path: window.location.pathname,
          errorDigest: digest,
          errorMessage: message,
          ...browserContext(),
        }),
      });
      setState(response.ok ? "sent" : "failed");
    } catch {
      setState("failed");
    }
  }

  if (state === "sent") {
    return (
      <p className="rounded-md border border-sep px-3 py-2 text-sm text-ink" role="status">
        {t.errorSent}
      </p>
    );
  }

  return (
    <form onSubmit={send} className="space-y-2 rounded-lg border border-sep p-4">
      <label className="block text-sm">
        <span className="text-sec">{t.errorTellUs}</span>
        <textarea
          rows={3}
          value={body}
          maxLength={4000}
          onChange={(e) => setBody(e.target.value)}
          className="mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm"
        />
      </label>
      <p className="text-xs text-ter">{t.errorIncludes}</p>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={state === "sending"}
          className="rounded-md border border-sep px-3 py-1.5 text-sm hover:bg-hover disabled:opacity-60"
        >
          {state === "sending" ? t.sending : t.errorSend}
        </button>
        {state === "failed" && (
          <span className="text-sm text-red-600" role="alert">
            {t.couldntSend}
          </span>
        )}
      </div>
    </form>
  );
}
