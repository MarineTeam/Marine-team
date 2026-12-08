"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { dateOfDay, progressLine, progressOf, readingLink, type Progress } from "@/lib/reading-plans";

type Day = {
  day: number;
  passages: string;
  note: string | null;
  parts: { passage: string; sermons: string | null }[];
};

export type PlanForView = {
  slug: string;
  title: string;
  version: string | null;
  startsOn: string | null;
  days: Day[];
  enrolment: {
    startedOn: string;
    reminders: boolean;
    current: number;
    done: number[];
    progress: Progress;
  } | null;
  defaultStart: string;
};

/**
 * A calendar day as a short label. Fixed to UTC on both sides — the value is
 * a plain date, not an instant — so the server and the browser render the
 * same text and the page doesn't flicker on load.
 */
function shortDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/**
 * A plan's days, and following it.
 *
 * Ticking is optimistic: the box changes at once and the request follows,
 * and the numbers are worked out here from the same rules the server uses —
 * so the bar moves under the thumb rather than after a round trip. If the
 * request fails, the tick goes back and says so.
 */
export function ReadingPlanView({ plan, signedIn }: { plan: PlanForView; signedIn: boolean }) {
  const router = useRouter();
  const enrolment = plan.enrolment;
  const [done, setDone] = useState<Set<number>>(() => new Set(enrolment?.done ?? []));
  const [reminders, setReminders] = useState(enrolment?.reminders ?? true);
  const [start, setStart] = useState(enrolment?.startedOn ?? plan.defaultStart);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const length = plan.days.length;
  const progress = useMemo(
    () => (enrolment ? progressOf(plan.days, [...done], enrolment.current) : null),
    [enrolment, plan.days, done],
  );

  async function send(path: string, method: string, body?: unknown) {
    const response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      throw new Error((await response.json().catch(() => ({}))).error ?? "That didn't work. Try again.");
    }
  }

  async function begin() {
    setBusy(true);
    setError(null);
    try {
      await send(`/api/plans/${plan.slug}/enrolment`, "POST", {
        startedOn: plan.startsOn ? null : start,
        reminders,
      });
      router.refresh();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    if (!window.confirm("Stop reading this plan? What you've ticked will be forgotten.")) return;
    setBusy(true);
    try {
      await send(`/api/plans/${plan.slug}/enrolment`, "DELETE");
      setDone(new Set());
      router.refresh();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleReminders(on: boolean) {
    setReminders(on);
    try {
      await send(`/api/plans/${plan.slug}/enrolment`, "PATCH", { reminders: on });
    } catch (thrown) {
      setReminders(!on);
      setError(thrown instanceof Error ? thrown.message : "That didn't work.");
    }
  }

  async function tick(day: number, read: boolean) {
    setError(null);
    setDone((current) => {
      const next = new Set(current);
      if (read) next.add(day);
      else next.delete(day);
      return next;
    });
    try {
      await send(`/api/plans/${plan.slug}/days/${day}`, "PUT", { read });
    } catch (thrown) {
      setDone((current) => {
        const back = new Set(current);
        if (read) back.delete(day);
        else back.add(day);
        return back;
      });
      setError(thrown instanceof Error ? thrown.message : "That didn't save.");
    }
  }

  const nextDay = progress?.next ? plan.days.find((day) => day.day === progress.next) : null;

  return (
    <div className="space-y-6">
      {!signedIn && (
        <p className="rounded-lg border border-sep p-4 text-sm text-ink">
          <a href={`/auth/login?returnTo=/plans/${plan.slug}`} className="text-accent hover:underline">
            Sign in
          </a>{" "}
          to follow this plan: tick off what you&apos;ve read and get a nudge each morning.
        </p>
      )}

      {signedIn && !enrolment && (
        <div className="space-y-3 rounded-lg border border-sep p-4">
          <p className="text-sm font-medium text-ink">
            {length} {length === 1 ? "day" : "days"}
          </p>
          {plan.startsOn ? (
            <p className="text-sm text-sec">
              Everybody reads this together from <strong>{shortDate(plan.startsOn)}</strong>, so day 1 is that
              day for you too. Starting late is fine — you can catch up at your own pace.
            </p>
          ) : (
            <label className="block text-sm">
              <span className="block text-sec">Start on</span>
              <input
                type="date"
                value={start}
                onChange={(event) => setStart(event.target.value)}
                className="mt-1 rounded-md border border-sep px-3 py-2"
              />
            </label>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={reminders} onChange={(event) => setReminders(event.target.checked)} />
            <span>Remind me each morning</span>
          </label>
          <button
            onClick={begin}
            disabled={busy}
            className="btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60"
          >
            {busy ? "…" : "Start this plan"}
          </button>
        </div>
      )}

      {enrolment && progress && (
        <div className="space-y-3 rounded-lg border border-sep p-4">
          <p className="text-sm font-medium text-ink">{progressLine(progress, enrolment.current, length)}</p>
          <div className="h-2 overflow-hidden rounded-full bg-chip" aria-hidden>
            <div className="h-full bg-accent transition-all" style={{ width: `${progress.percent}%` }} />
          </div>
          <p className="text-xs text-sec">
            {progress.read} of {progress.total} read
          </p>
          {nextDay && (
            <p className="text-sm text-ink">
              Next:{" "}
              <a href={`#day-${nextDay.day}`} className="text-accent hover:underline">
                Day {nextDay.day} — {nextDay.passages}
              </a>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={reminders} onChange={(event) => toggleReminders(event.target.checked)} />
              <span>Remind me each morning</span>
            </label>
            <button onClick={stop} disabled={busy} className="text-sec underline hover:text-ink">
              Stop reading this plan
            </button>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      <ol className="divide-y divide-sep rounded-lg border border-sep">
        {plan.days.map((day) => {
          const isToday = enrolment?.current === day.day;
          const catchUp = day.passages === "";
          return (
            <li
              key={day.day}
              id={`day-${day.day}`}
              className={`flex gap-3 px-4 py-3 ${isToday ? "bg-hover" : ""}`}
            >
              {enrolment && (
                <input
                  type="checkbox"
                  aria-label={`Day ${day.day} read`}
                  disabled={catchUp}
                  checked={done.has(day.day)}
                  onChange={(event) => tick(day.day, event.target.checked)}
                  className="mt-1 shrink-0"
                />
              )}
              <div className="min-w-0">
                <p className="text-xs text-ter">
                  Day {day.day}
                  {enrolment && ` · ${shortDate(dateOfDay(enrolment.startedOn, day.day))}`}
                  {isToday && " · today"}
                </p>
                {catchUp ? (
                  <p className="text-sm text-sec">Catch-up day</p>
                ) : (
                  <p className="text-sm text-ink">
                    {day.parts.map((part, index) => {
                      const link = readingLink(part.passage, plan.version);
                      return (
                        <span key={`${index}-${part.passage}`}>
                          {index > 0 && "; "}
                          {link ? (
                            <a href={link} target="_blank" rel="noopener noreferrer" className="hover:underline">
                              {part.passage}
                            </a>
                          ) : (
                            part.passage
                          )}
                          {part.sermons && (
                            <a
                              href={`/scripture/${encodeURIComponent(part.sermons)}`}
                              className="ml-1.5 text-xs text-accent hover:underline"
                              title={`Sermons on ${part.sermons}`}
                            >
                              sermons
                            </a>
                          )}
                        </span>
                      );
                    })}
                  </p>
                )}
                {day.note && <p className="mt-0.5 text-sm text-sec italic">{day.note}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {plan.version && (
        <p className="text-xs text-ter">Passages open at Bible Gateway, in the {plan.version} translation.</p>
      )}
    </div>
  );
}
