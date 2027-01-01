"use client";

import { useCallback, useEffect, useState } from "react";
import { LoadState, Problem } from "@/components/load-state";
import { WEEKDAYS } from "@/lib/weekly-email";

type State = {
  settings: { weekday: number; intro: string | null };
  pluginOn: boolean;
  emailConfigured: boolean;
  reach: { members: number; reached: number; turnedOff: number; allEmailOff: number };
  nextSendAt: string;
  preview: { subject: string; html: string } | null;
  counts: { news: number; events: number; sermons: number };
  history: {
    id: string;
    weekOf: string;
    status: string;
    summary: string;
    sent: number;
    skipped: number;
    failed: number;
    pending: number;
  }[];
};

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/**
 * The weekly email, for whoever looks after it: which day, a line at the top,
 * what this week's says, and how the last few went.
 *
 * The preview is the real thing — rendered by the same function that renders
 * every copy, for the person looking, with their own rota in it — and shown in
 * a sandboxed frame that runs no scripts.
 */
export function WeeklyEmailManager() {
  const [state, setState] = useState<State | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [weekday, setWeekday] = useState(5);
  const [intro, setIntro] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/weekly-email").catch(() => null);
    if (!response?.ok) {
      setLoadError("Couldn't load the weekly email.");
      return;
    }
    const next: State = await response.json();
    setState(next);
    setWeekday(next.settings.weekday);
    setIntro(next.settings.intro ?? "");
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function act(run: () => Promise<Response>, done: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await run();
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? "That didn't work.");
      setMessage(done.replace("{to}", body.to ?? "you"));
      await load();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  if (!state) return <LoadState error={loadError} />;
  const { reach, counts } = state;
  const dirty = weekday !== state.settings.weekday || intro !== (state.settings.intro ?? "");

  return (
    <div className="space-y-6">
      {!state.pluginOn && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
          The <strong>Weekly email</strong> plugin is switched off, so nothing is sent. Set it up here and read the
          preview, then switch it on at <a href="/admin/plugins" className="underline">Plugins</a>.
        </p>
      )}
      {!state.emailConfigured && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
          Email isn&apos;t set up on this site — <code>RESEND_API_KEY</code> and <code>EMAIL_FROM</code> are needed
          before anything can be sent.
        </p>
      )}

      <section className="space-y-3 rounded-lg border border-sep p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="block text-sec">Goes out on</span>
            <select
              value={weekday}
              onChange={(e) => setWeekday(Number(e.target.value))}
              className="mt-1 rounded-md border border-sep bg-transparent px-2 py-1.5"
            >
              {WEEKDAYS.map((name, index) => (
                <option key={name} value={index}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <p className="pb-1.5 text-sm text-sec">
            early in the morning. {state.pluginOn && <>Next: <strong className="text-ink">{day(state.nextSendAt)}</strong>.</>}
          </p>
        </div>
        <label className="block text-sm">
          <span className="text-sec">A line at the top (optional)</span>
          <textarea
            rows={2}
            maxLength={1000}
            value={intro}
            onChange={(e) => setIntro(e.target.value)}
            placeholder="A word from the minister, a reminder — or nothing."
            className="mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm"
          />
        </label>
        <button
          type="button"
          disabled={busy || !dirty}
          onClick={() =>
            act(
              () =>
                fetch("/api/admin/weekly-email", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ weekday, intro: intro.trim() || null }),
                }),
              "Saved.",
            )
          }
          className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60"
        >
          Save
        </button>
        <p className="text-xs text-ter">
          Goes to {reach.reached} of {reach.members} members.{" "}
          {reach.turnedOff > 0 && `${reach.turnedOff} ${reach.turnedOff === 1 ? "has" : "have"} turned it off. `}
          {reach.allEmailOff > 0 &&
            `${reach.allEmailOff} ${reach.allEmailOff === 1 ? "has" : "have"} turned off church email altogether. `}
          Every copy has a one-click way to stop it.
        </p>
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">This week&apos;s, as you&apos;d get it</h2>
          <button
            type="button"
            disabled={busy || !state.preview || !state.emailConfigured}
            onClick={() => act(() => fetch("/api/admin/weekly-email/test", { method: "POST" }), "Sent to {to}.")}
            className="rounded-md border border-sep px-3 py-1.5 text-sm hover:bg-hover disabled:opacity-60"
          >
            Send me a test
          </button>
        </div>
        <p className="text-xs text-ter">
          {counts.news} news · {counts.events} coming up · {counts.sermons} new to watch — from the last seven days and
          the next seven.
        </p>
        {state.preview ? (
          <iframe
            title="This week's email"
            srcDoc={state.preview.html}
            // No scripts, no forms, no access to this page: it is a picture of an email.
            sandbox=""
            className="h-[560px] w-full rounded-lg border border-sep bg-white"
          />
        ) : (
          <p className="rounded-lg border border-dashed border-sep p-6 text-center text-sm text-sec">
            Nothing to say this week, and you&apos;re not on a rota — a week like this sends nothing at all, rather than
            an empty email.
          </p>
        )}
      </section>

      {error && <Problem>{error}</Problem>}
      {message && (
        <p className="text-sm text-sec" role="status">
          {message}
        </p>
      )}

      {state.history.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-ink">Sent</h2>
          <ul className="divide-y divide-sep rounded-lg border border-sep text-sm">
            {state.history.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <span>
                  <span className="font-medium text-ink">{day(row.weekOf)}</span>
                  <span className="block text-xs text-ter">{row.summary}</span>
                </span>
                <span className="text-xs text-sec">
                  {row.sent} sent{row.skipped > 0 && ` · ${row.skipped} skipped`}
                  {row.failed > 0 && <span className="text-red-600"> · {row.failed} failed</span>}
                  {row.pending > 0 && ` · ${row.pending} still to go`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
