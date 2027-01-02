"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { checkLabel, shareLine } from "@/lib/next-steps";
import type { nextStepsForAdmin } from "@/lib/next-steps-query";

type Data = Awaited<ReturnType<typeof nextStepsForAdmin>>;
type Check = Data["steps"][number]["check"];
type NewcomerRow = Data["newcomers"][number];

async function send(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.error ?? "That didn't work. Try again.");
  return json;
}

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      router.refresh();
      return result;
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "That didn't work.");
      return undefined;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

const card = "space-y-3 rounded-lg border border-sep p-4";
const input = "w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm text-ink";
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** The office's view: how far people get, who's on the path now, and the path itself. */
export function NextStepsManager({ data, span }: { data: Data; span: string }) {
  return (
    <div className="space-y-6">
      {data.steps.length > 0 && <Funnel data={data} span={span} />}
      {data.steps.length > 0 && <Newcomers data={data} />}
      <PathEditor data={data} />
    </div>
  );
}

function Funnel({ data, span }: { data: Data; span: string }) {
  const { funnel } = data;
  const spans = [
    ["3", "3 months"],
    ["6", "6 months"],
    ["12", "12 months"],
    ["all", "Everybody"],
  ] as const;

  return (
    <section className={card} aria-labelledby="funnel-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="funnel-heading" className="text-sm font-semibold text-ink">
          How far people get
        </h2>
        <nav className="flex gap-1 text-xs" aria-label="Who started">
          {spans.map(([value, label]) => (
            <Link
              key={value}
              href={`/admin/next-steps?months=${value}`}
              className={`rounded-md px-2 py-1 ${span === value ? "bg-chip text-ink" : "text-sec hover:text-ink"}`}
              aria-current={span === value ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
      <p className="text-sm text-sec">
        {funnel.started === 0
          ? "Nobody started in this time."
          : `${funnel.started} started${span === "all" ? "" : " in this time"} · ${funnel.finished} finished · ${funnel.stopped} stopped. Everybody who started counts, including those who stopped.`}
      </p>
      {funnel.started > 0 && (
        <ol className="space-y-2">
          {funnel.rows.map((row) => (
            <li
              key={row.stepId}
              className="grid grid-cols-[minmax(8rem,14rem)_1fr] items-center gap-3"
              title={`${row.title}: ${shareLine(row.reached, funnel.started)}`}
            >
              <span className="truncate text-sm text-ink">{row.title}</span>
              <span className="flex items-center gap-2">
                <span className="relative h-4 flex-1" aria-hidden="true">
                  {row.reached > 0 && (
                    <span
                      className="absolute inset-y-0 left-0 rounded-r bg-accent"
                      style={{ width: `${Math.max(row.share * 100, 1)}%` }}
                    />
                  )}
                </span>
                <span className="w-28 shrink-0 text-right text-xs text-sec tabular-nums">
                  {shareLine(row.reached, funnel.started)}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Newcomers({ data }: { data: Data }) {
  const { busy, error, run } = useAction();
  const [show, setShow] = useState<"on" | "finished" | "stopped">("on");
  const [name, setName] = useState("");
  const [startedOn, setStartedOn] = useState("");
  const [cameBy, setCameBy] = useState("");
  const [guideId, setGuideId] = useState("");
  const byName = useMemo(() => new Map(data.people.map((person) => [person.displayName.toLowerCase(), person.id])), [data.people]);

  const shown = data.newcomers.filter((row) =>
    show === "stopped" ? row.stoppedOn : show === "finished" ? row.finishedOn && !row.stoppedOn : !row.stoppedOn && !row.finishedOn,
  );
  const counts = {
    on: data.newcomers.filter((row) => !row.stoppedOn && !row.finishedOn).length,
    finished: data.newcomers.filter((row) => row.finishedOn && !row.stoppedOn).length,
    stopped: data.newcomers.filter((row) => row.stoppedOn).length,
  };

  async function add(event: React.FormEvent) {
    event.preventDefault();
    const personId = byName.get(name.trim().toLowerCase()) ?? null;
    const done = await run(() =>
      send("/api/admin/next-steps/newcomers", "POST", {
        personId,
        name: personId ? null : name,
        startedOn: startedOn || undefined,
        cameBy,
        guideId,
      }),
    );
    if (done) {
      setName("");
      setCameBy("");
    }
  }

  return (
    <section className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">People on the path</h2>
        <div className="flex gap-1 text-xs" role="tablist">
          {(
            [
              ["on", "On the path"],
              ["finished", "Finished"],
              ["stopped", "Stopped"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={show === value}
              onClick={() => setShow(value)}
              className={`rounded-md px-2 py-1 ${show === value ? "bg-chip text-ink" : "text-sec hover:text-ink"}`}
            >
              {label} ({counts[value]})
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={add} className="grid gap-2 rounded-md bg-chip p-3 sm:grid-cols-[2fr_1fr_1.5fr_1.5fr_auto]">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          list="next-steps-people"
          placeholder="Their name"
          aria-label="Name"
          className={input}
        />
        <datalist id="next-steps-people">
          {data.people.map((person) => (
            <option key={person.id} value={person.displayName} />
          ))}
        </datalist>
        <input type="date" value={startedOn} onChange={(event) => setStartedOn(event.target.value)} aria-label="Started on" className={input} />
        <input value={cameBy} onChange={(event) => setCameBy(event.target.value)} placeholder="How they came" aria-label="How they came" className={input} />
        <select value={guideId} onChange={(event) => setGuideId(event.target.value)} aria-label="Walking with them" className={input}>
          <option value="">Nobody yet</option>
          {data.guides.map((guide) => (
            <option key={guide.id} value={guide.id}>
              {guide.name}
            </option>
          ))}
        </select>
        <button type="submit" disabled={busy || !name.trim()} className="btn-primary rounded-md px-4 py-2 text-sm">
          Add
        </button>
      </form>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {shown.length === 0 ? (
        <p className="text-sm text-sec">Nobody here.</p>
      ) : (
        <ul className="divide-y divide-sep rounded-md border border-sep">
          {shown.map((row) => (
            <NewcomerItem key={row.id} row={row} data={data} />
          ))}
        </ul>
      )}
    </section>
  );
}

function NewcomerItem({ row, data }: { row: NewcomerRow; data: Data }) {
  const { busy, error, run } = useAction();
  const base = `/api/admin/next-steps/newcomers/${row.id}`;

  return (
    <li className="space-y-2 px-3 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-ink">
          {row.name}
          {!row.hasAccount && <span className="ml-2 text-xs font-normal text-ter">no account</span>}
        </p>
        <p className="text-xs text-sec">
          {[`Started ${shortDate(row.startedOn)}`, row.cameBy, row.finishedOn ? `finished ${shortDate(row.finishedOn)}` : null]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      {row.stoppedOn && (
        <p className="text-xs text-sec">
          Stopped {shortDate(row.stoppedOn)}
          {row.stoppedWhy ? ` — ${row.stoppedWhy}` : ""}
        </p>
      )}
      {row.stall && (
        <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
          {row.stall.days} days at &ldquo;{row.stall.step}&rdquo;
        </p>
      )}

      <ol className="flex flex-wrap gap-1.5" aria-label={`${row.name}'s steps`}>
        {data.steps.map((step) => {
          const tick = row.ticks[step.id];
          const label = tick
            ? `${step.title}: done ${shortDate(tick.doneOn)}${tick.auto ? ", seen by the app" : ""}. Untick`
            : `${step.title}: not yet. Tick`;
          return (
            <li key={step.id}>
              <button
                type="button"
                disabled={busy}
                title={label}
                aria-label={label}
                aria-pressed={Boolean(tick)}
                onClick={() => {
                  if (tick && !window.confirm(`Untick "${step.title}" for ${row.name}?`)) return;
                  void run(() => send(`${base}/steps/${step.id}`, "PUT", { ticked: !tick }));
                }}
                className={`rounded-full border px-2.5 py-0.5 text-xs ${
                  tick ? "border-accent bg-accent/10 text-accent" : row.current === step.title ? "border-ink text-ink" : "border-sep text-ter hover:text-sec"
                }`}
              >
                {tick ? "✓ " : ""}
                {step.title}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label className="flex items-center gap-1 text-sec">
          Walking with them
          <select
            value={row.guideId ?? ""}
            disabled={busy}
            onChange={(event) => run(() => send(base, "PATCH", { guideId: event.target.value || null }))}
            className="rounded-md border border-sep bg-transparent px-2 py-1 text-xs text-ink"
          >
            <option value="">Nobody yet</option>
            {data.guides.map((guide) => (
              <option key={guide.id} value={guide.id}>
                {guide.name}
              </option>
            ))}
          </select>
        </label>
        {row.stoppedOn ? (
          <button type="button" disabled={busy} onClick={() => run(() => send(base, "PATCH", { stop: null }))} className="text-sec hover:text-ink">
            Back on the path
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const why = window.prompt(`Why has ${row.name} stopped? (moved away, settled elsewhere…)`, "");
              if (why === null) return;
              void run(() => send(base, "PATCH", { stop: { why } }));
            }}
            className="text-sec hover:text-ink"
          >
            Stop
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            window.confirm(`Take ${row.name} off the path altogether? Their ticks go too; "Stop" keeps them in the figures.`) &&
            run(() => send(base, "DELETE"))
          }
          className="text-sec hover:text-red-600"
        >
          Remove
        </button>
        {error && <span className="text-red-600">{error}</span>}
      </div>
    </li>
  );
}

type Draft = {
  key: string;
  id: string | null;
  title: string;
  detail: string;
  check: Check;
  eventId: string;
  nudgeAfterDays: string;
};

const CHECKS: Check[] = ["MANUAL", "ACCOUNT", "EVENT", "GROUP", "SERVING", "MEMBER"];

function PathEditor({ data }: { data: Data }) {
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    data.steps.map((step) => ({
      key: step.id,
      id: step.id,
      title: step.title,
      detail: step.detail ?? "",
      check: step.check,
      eventId: step.eventId ?? "",
      nudgeAfterDays: step.nudgeAfterDays === null ? "" : String(step.nudgeAfterDays),
    })),
  );
  const change = (key: string, patch: Partial<Draft>) => {
    setSaved(null);
    setDrafts(drafts.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)));
  };
  const move = (index: number, by: number) => {
    const next = [...drafts];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    setSaved(null);
    setDrafts(next);
  };

  async function save() {
    const removed = data.steps.filter((step) => !drafts.some((draft) => draft.id === step.id));
    const ticked = removed.filter((step) => data.newcomers.some((row) => row.ticks[step.id]));
    if (ticked.length > 0 && !window.confirm(`Removing ${ticked.map((step) => `"${step.title}"`).join(", ")} takes away everybody's ticks on it. Carry on?`)) {
      return;
    }
    const done = await run(() =>
      send("/api/admin/next-steps/steps", "PUT", {
        steps: drafts.map((draft) => ({
          id: draft.id,
          title: draft.title,
          detail: draft.detail,
          check: draft.check,
          eventId: draft.check === "EVENT" ? draft.eventId || null : null,
          nudgeAfterDays: draft.nudgeAfterDays ? Number(draft.nudgeAfterDays) : null,
        })),
      }),
    );
    if (done) {
      setDrafts(
        done.steps.map((step: Data["steps"][number]) => ({
          key: step.id,
          id: step.id,
          title: step.title,
          detail: step.detail ?? "",
          check: step.check,
          eventId: step.eventId ?? "",
          nudgeAfterDays: step.nudgeAfterDays === null ? "" : String(step.nudgeAfterDays),
        })),
      );
      setSaved("Saved.");
    }
  }

  return (
    <section className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">The path</h2>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            const result = await run(() => send("/api/admin/next-steps/refresh", "POST"));
            if (result) setSaved(`Checked: ${result.ticked} ticked, ${result.raised} follow-up${result.raised === 1 ? "" : "s"} raised.`);
          }}
          className="text-xs text-accent hover:underline"
        >
          Check now
        </button>
      </div>
      <p className="text-xs text-ter">
        In the order most people take them. Ticks are never taken away by the app — somebody who joined a group and left
        it did join a group. A step with a number of days raises a follow-up when somebody has been on it that long
        since their last step.
      </p>
      <ol className="space-y-2">
        {drafts.map((draft, index) => (
          <li key={draft.key} className="space-y-2 rounded-md border border-sep p-3">
            <div className="flex gap-2">
              <span className="pt-2 text-xs text-ter tabular-nums">{index + 1}.</span>
              <input
                value={draft.title}
                onChange={(event) => change(draft.key, { title: event.target.value })}
                placeholder="Come to a newcomers' lunch"
                aria-label={`Step ${index + 1}`}
                className={input}
              />
            </div>
            <textarea
              value={draft.detail}
              onChange={(event) => change(draft.key, { detail: event.target.value })}
              rows={2}
              placeholder="What it is and how to do it — the newcomer reads this"
              aria-label={`Step ${index + 1}: what it means`}
              className={input}
            />
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={draft.check}
                onChange={(event) => change(draft.key, { check: event.target.value as Check })}
                aria-label={`Step ${index + 1}: how it ticks`}
                className="rounded-md border border-sep bg-transparent px-2 py-1.5 text-xs text-ink"
              >
                {CHECKS.map((check) => (
                  <option key={check} value={check}>
                    {/* The event is chosen beside it, so this says "an event", not "any". */}
                    {check === "EVENT" ? "Ticks when they sign up for an event" : checkLabel(check)}
                  </option>
                ))}
              </select>
              {draft.check === "EVENT" && (
                <select
                  value={draft.eventId}
                  onChange={(event) => change(draft.key, { eventId: event.target.value })}
                  aria-label={`Step ${index + 1}: which event`}
                  className="max-w-64 rounded-md border border-sep bg-transparent px-2 py-1.5 text-xs text-ink"
                >
                  <option value="">Any event</option>
                  {data.events.map((event) => (
                    <option key={event.id} value={event.id}>
                      {event.title} ({shortDate(event.on)})
                    </option>
                  ))}
                </select>
              )}
              <label className="flex items-center gap-1 text-sec">
                Follow up after
                <input
                  type="number"
                  min={1}
                  max={730}
                  value={draft.nudgeAfterDays}
                  onChange={(event) => change(draft.key, { nudgeAfterDays: event.target.value })}
                  className="w-16 rounded-md border border-sep bg-transparent px-2 py-1 text-xs text-ink"
                />
                days
              </label>
              <span className="ml-auto flex gap-2">
                <button type="button" disabled={index === 0} onClick={() => move(index, -1)} className="text-sec hover:text-ink disabled:opacity-30" aria-label={`Move step ${index + 1} up`}>
                  ↑
                </button>
                <button type="button" disabled={index === drafts.length - 1} onClick={() => move(index, 1)} className="text-sec hover:text-ink disabled:opacity-30" aria-label={`Move step ${index + 1} down`}>
                  ↓
                </button>
                <button type="button" onClick={() => { setSaved(null); setDrafts(drafts.filter((item) => item.key !== draft.key)); }} className="text-sec hover:text-red-600">
                  Remove
                </button>
              </span>
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            setSaved(null);
            setDrafts([
              ...drafts,
              { key: `new-${Date.now()}`, id: null, title: "", detail: "", check: "MANUAL", eventId: "", nudgeAfterDays: "" },
            ]);
          }}
          className="text-sm text-accent hover:underline"
        >
          + Add a step
        </button>
        <button type="button" disabled={busy || drafts.some((draft) => !draft.title.trim())} onClick={save} className="btn-primary rounded-md px-4 py-2 text-sm">
          Save the path
        </button>
        {saved && <span className="text-sm text-sec">{saved}</span>}
        {error && <span className="text-sm text-red-600">{error}</span>}
      </div>
    </section>
  );
}
