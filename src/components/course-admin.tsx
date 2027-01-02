"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MembershipChange } from "@prisma/client";
import { ROLL_JOINING, STATUS_LABELS, type CourseStatus } from "@/lib/courses";
import { formatIsoDate } from "@/lib/dates";
import { CHANGE_LABELS } from "@/lib/membership";
import type { courseForAdmin } from "@/lib/courses-query";

type Course = Awaited<ReturnType<typeof courseForAdmin>>;

type DraftSession = { key: string; id: string | null; title: string; startsAt: string; location: string; materials: string };

/** An ISO instant as the `datetime-local` input wants it, in this browser's zone. */
function forInput(iso: string): string {
  const at = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

/** A week after the last session, same time — how most courses go. */
function weekAfter(local: string): string {
  if (!local) return "";
  const at = new Date(local);
  at.setDate(at.getDate() + 7);
  return forInput(at.toISOString());
}

const input = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";
const small = "rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-60";

let keys = 0;
const toDraft = (course: Course): DraftSession[] =>
  course.sessions.map((session) => ({
    key: `s${keys++}`,
    id: session.id,
    title: session.title,
    startsAt: forInput(session.startsAt),
    location: session.location ?? "",
    materials: session.materials ?? "",
  }));

/**
 * One course, for whoever runs it: the details and sessions, the register for
 * each session, and who has finished. Every save returns the whole course, so
 * the three parts never disagree.
 */
export function CourseAdmin({ initial }: { initial: Course }) {
  const router = useRouter();
  const [course, setCourse] = useState(initial);
  const [tab, setTab] = useState<"details" | "register" | "people">(initial.sessions.length === 0 ? "details" : "people");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-ink">{course.title}</h1>
          <p className="text-sm text-sec">
            {STATUS_LABELS[course.status]} · {course.people.filter((person) => !person.left).length}
            {course.capacity !== null ? ` of ${course.capacity}` : ""} signed up
            {course.status !== "DRAFT" && (
              <>
                {" · "}
                <Link href={`/courses/${course.slug}`} className="text-accent hover:underline">
                  See it as members do
                </Link>
              </>
            )}
          </p>
        </div>
        <div role="tablist" className="flex gap-1 rounded-md border border-sep p-0.5 text-sm">
          {(["details", "register", "people"] as const).map((name) => (
            <button
              key={name}
              role="tab"
              type="button"
              aria-selected={tab === name}
              onClick={() => setTab(name)}
              className={`rounded px-3 py-1 ${tab === name ? "bg-chip font-medium text-ink" : "text-sec hover:text-ink"}`}
            >
              {name === "details" ? "Details and sessions" : name === "register" ? "Register" : "People"}
            </button>
          ))}
        </div>
      </div>

      {tab === "details" && <Details course={course} onSaved={setCourse} onDeleted={() => router.push("/admin/courses")} />}
      {tab === "register" && <Register course={course} onSaved={setCourse} />}
      {tab === "people" && <People course={course} onSaved={setCourse} />}
    </div>
  );
}

async function send(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.error ?? "That didn't save. Try again.");
  return json;
}

function Details({ course, onSaved, onDeleted }: { course: Course; onSaved: (course: Course) => void; onDeleted: () => void }) {
  const [title, setTitle] = useState(course.title);
  const [summary, setSummary] = useState(course.summary ?? "");
  const [description, setDescription] = useState(course.description ?? "");
  const [leaders, setLeaders] = useState(course.leaders ?? "");
  const [location, setLocation] = useState(course.location ?? "");
  const [capacity, setCapacity] = useState(course.capacity?.toString() ?? "");
  const [status, setStatus] = useState<CourseStatus>(course.status);
  const [attendToFinish, setAttendToFinish] = useState(course.attendToFinish?.toString() ?? "");
  const [joinsRollAs, setJoinsRollAs] = useState<MembershipChange | "">(course.joinsRollAs ?? "");
  const [sessions, setSessions] = useState<DraftSession[]>(() => toDraft(course));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const change = (key: string, patch: Partial<DraftSession>) =>
    setSessions((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  function addSession() {
    const last = sessions[sessions.length - 1];
    setSessions((rows) => [
      ...rows,
      { key: `s${keys++}`, id: null, title: "", startsAt: last ? weekAfter(last.startsAt) : "", location: "", materials: "" },
    ]);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const saved: Course = await send(`/api/admin/courses/${course.id}`, "PUT", {
        title,
        summary,
        description,
        leaders,
        location,
        capacity: capacity ? Number(capacity) : null,
        status,
        attendToFinish: attendToFinish ? Number(attendToFinish) : null,
        joinsRollAs: joinsRollAs || null,
        sessions: sessions.map((session) => ({
          id: session.id,
          title: session.title,
          startsAt: session.startsAt ? new Date(session.startsAt).toISOString() : "",
          location: session.location,
          materials: session.materials,
        })),
      });
      onSaved(saved);
      setSessions(toDraft(saved));
      setMessage({ ok: true, text: "Saved." });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "That didn't save." });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete ${course.title}? This can't be undone.`)) return;
    try {
      await send(`/api/admin/courses/${course.id}`, "DELETE");
      onDeleted();
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "Couldn't delete it." });
    }
  }

  return (
    <form onSubmit={save} className="space-y-6">
      <section className="grid gap-3 rounded-lg border border-sep p-4 sm:grid-cols-2">
        <label className="block text-sm sm:col-span-2">
          <span className="text-sec">Name</span>
          <input required value={title} onChange={(event) => setTitle(event.target.value)} className={input} />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="text-sec">One line for the list</span>
          <input value={summary} onChange={(event) => setSummary(event.target.value)} maxLength={200} className={input} />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="text-sec">Who it&apos;s for and what to expect</span>
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={4} className={input} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">Led by</span>
          <input value={leaders} onChange={(event) => setLeaders(event.target.value)} placeholder="Sam and Ruth" className={input} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">Where it meets</span>
          <input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="The hall" className={input} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">Places (blank for no limit)</span>
          <input type="number" min={1} value={capacity} onChange={(event) => setCapacity(event.target.value)} className={input} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">Sign-up</span>
          <select value={status} onChange={(event) => setStatus(event.target.value as CourseStatus)} className={input}>
            {(Object.keys(STATUS_LABELS) as CourseStatus[]).map((value) => (
              <option key={value} value={value}>
                {STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-sec">Sessions to have been at to finish (blank for all)</span>
          <input type="number" min={1} value={attendToFinish} onChange={(event) => setAttendToFinish(event.target.value)} className={input} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">Finishing it leads to the roll as</span>
          <select value={joinsRollAs} onChange={(event) => setJoinsRollAs(event.target.value as MembershipChange | "")} className={input}>
            <option value="">Nothing — it doesn&apos;t</option>
            {ROLL_JOINING.map((value) => (
              <option key={value} value={value}>
                {CHANGE_LABELS[value][0].toUpperCase() + CHANGE_LABELS[value].slice(1)}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-ter">
            Whoever keeps the roll adds people one at a time once they&apos;ve finished. Nobody is added automatically.
          </span>
        </label>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-ink">Sessions</h2>
        {sessions.length === 0 && <p className="text-sm text-sec">No sessions yet. Add the first, and each one after starts a week later.</p>}
        <ol className="space-y-2">
          {sessions.map((session, index) => (
            <li key={session.key} className="space-y-2 rounded-lg border border-sep p-3">
              <div className="flex flex-wrap items-end gap-2">
                <span className="pb-2 text-sm text-ter">{index + 1}.</span>
                <label className="block min-w-48 flex-1 text-sm">
                  <span className="sr-only">Session {index + 1} name</span>
                  <input
                    value={session.title}
                    onChange={(event) => change(session.key, { title: event.target.value })}
                    placeholder="Who is Jesus?"
                    aria-label={`Session ${index + 1} name`}
                    className={input}
                  />
                </label>
                <label className="block text-sm">
                  <span className="sr-only">Session {index + 1} date and time</span>
                  <input
                    type="datetime-local"
                    value={session.startsAt}
                    onChange={(event) => change(session.key, { startsAt: event.target.value })}
                    aria-label={`Session ${index + 1} date and time`}
                    className={input}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setSessions((rows) => rows.filter((row) => row.key !== session.key))}
                  className="pb-2 text-sm text-sec hover:text-ink"
                  aria-label={`Remove session ${index + 1}`}
                >
                  Remove
                </button>
              </div>
              <details className="text-sm" open={Boolean(session.materials || session.location)}>
                <summary className="cursor-pointer text-xs text-sec">Somewhere else, or handouts and readings</summary>
                <div className="mt-2 grid gap-2">
                  <input
                    value={session.location}
                    onChange={(event) => change(session.key, { location: event.target.value })}
                    placeholder={location ? `Somewhere other than ${location}` : "Where, if not the usual place"}
                    aria-label={`Session ${index + 1} place`}
                    className={input}
                  />
                  <textarea
                    value={session.materials}
                    onChange={(event) => change(session.key, { materials: event.target.value })}
                    rows={3}
                    placeholder="Readings, links, what to bring. Only people on the course see this."
                    aria-label={`Session ${index + 1} materials`}
                    className={input}
                  />
                </div>
              </details>
            </li>
          ))}
        </ol>
        <button type="button" onClick={addSession} className={small}>
          Add a session
        </button>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60">
          Save
        </button>
        {message && (
          <p role="status" className={`text-sm ${message.ok ? "text-sec" : "text-red-600"}`}>
            {message.text}
          </p>
        )}
        {course.people.length === 0 && (
          <button type="button" onClick={remove} className="ml-auto text-sm text-red-600 hover:underline">
            Delete course
          </button>
        )}
      </div>
    </form>
  );
}

function Register({ course, onSaved }: { course: Course; onSaved: (course: Course) => void }) {
  const ready = course.sessions.filter((session) => session.canTakeRegister);
  const [sessionId, setSessionId] = useState(ready[ready.length - 1]?.id ?? "");
  const people = course.people.filter((person) => !person.left);
  const marksFor = (id: string) => Object.fromEntries(people.map((person) => [person.enrolmentId, person.marks[id] ?? false]));
  const [marks, setMarks] = useState<Record<string, boolean>>(() => marksFor(sessionId));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (ready.length === 0) {
    return <p className="text-sm text-sec">The register opens an hour before the first session.</p>;
  }
  if (people.length === 0) {
    return <p className="text-sm text-sec">Nobody has signed up yet.</p>;
  }
  const taken = people.some((person) => sessionId in person.marks);

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const saved: Course = await send(`/api/admin/courses/${course.id}/register`, "PUT", {
        sessionId,
        marks: people.map((person) => ({ enrolmentId: person.enrolmentId, present: Boolean(marks[person.enrolmentId]) })),
      });
      onSaved(saved);
      const present = Object.values(marks).filter(Boolean).length;
      setMessage({ ok: true, text: `Saved: ${present} of ${people.length} there.` });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "That didn't save." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="block text-sm">
          <span className="text-sec">Session</span>
          <select
            value={sessionId}
            onChange={(event) => {
              setSessionId(event.target.value);
              setMarks(marksFor(event.target.value));
              setMessage(null);
            }}
            className={input}
          >
            {ready.map((session) => (
              <option key={session.id} value={session.id}>
                {session.title} — {session.when}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => setMarks(Object.fromEntries(people.map((person) => [person.enrolmentId, true])))} className={small}>
          Everybody&apos;s here
        </button>
      </div>
      {!taken && <p className="text-xs text-ter">Not taken yet for this session.</p>}
      <ul className="divide-y divide-sep rounded-lg border border-sep">
        {people.map((person) => (
          <li key={person.enrolmentId}>
            <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 text-sm hover:bg-hover">
              <input
                type="checkbox"
                checked={Boolean(marks[person.enrolmentId])}
                onChange={(event) => setMarks((current) => ({ ...current, [person.enrolmentId]: event.target.checked }))}
                className="size-4"
              />
              <span className="text-ink">{person.name}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-3">
        <button type="button" disabled={busy} onClick={save} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60">
          Save register
        </button>
        {message && (
          <p role="status" className={`text-sm ${message.ok ? "text-sec" : "text-red-600"}`}>
            {message.text}
          </p>
        )}
      </div>
    </div>
  );
}

const ROLL_NOTES: Record<string, string> = {
  added: "On the roll from this course",
  already: "Already on the roll",
  no_person: "Not in the people list",
};

function People({ course, onSaved }: { course: Course; onSaved: (course: Course) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const ready = course.people.filter((person) => person.roll === "ready");

  async function finish(enrolmentId: string, finished: boolean) {
    setBusy(enrolmentId);
    setMessage(null);
    try {
      onSaved(await send(`/api/admin/courses/${course.id}/finished`, "POST", { enrolmentId, finished }));
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "That didn't save." });
    } finally {
      setBusy(null);
    }
  }

  async function addToRoll() {
    const picked = ready.filter((person) => chosen.has(person.enrolmentId));
    if (picked.length === 0) return;
    const how = course.joinsRollAs ? CHANGE_LABELS[course.joinsRollAs] : "";
    if (!window.confirm(`Add ${picked.map((person) => person.name).join(", ")} to the membership roll by ${how}, dated the day each finished?`)) return;
    setBusy("roll");
    setMessage(null);
    try {
      const result: { results: { name: string; ok: boolean; reason?: string }[]; course: Course } = await send(
        `/api/admin/courses/${course.id}/roll`,
        "POST",
        { enrolmentIds: picked.map((person) => person.enrolmentId) },
      );
      onSaved(result.course);
      setChosen(new Set());
      const added = result.results.filter((row) => row.ok).map((row) => row.name);
      const refused = result.results.filter((row) => !row.ok).map((row) => `${row.name} ${row.reason}`);
      setMessage({
        ok: refused.length === 0,
        text: [added.length ? `Added to the roll: ${added.join(", ")}.` : null, ...refused].filter(Boolean).join(" "),
      });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "That didn't save." });
    } finally {
      setBusy(null);
    }
  }

  if (course.people.length === 0) return <p className="text-sm text-sec">Nobody has signed up yet.</p>;

  return (
    <div className="space-y-3">
      <p className="text-sm text-sec">
        Finishing needs {course.needed} {course.needed === 1 ? "session" : "sessions"}. That&apos;s only a suggestion — mark whoever you
        judge has finished.
      </p>
      <ul className="divide-y divide-sep rounded-lg border border-sep">
        {course.people.map((person) => (
          <li key={person.enrolmentId} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${person.left ? "opacity-60" : ""}`}>
            {course.canKeepRoll && course.joinsRollAs && ready.length > 0 && (
              <input
                type="checkbox"
                aria-label={`Choose ${person.name} to add to the roll`}
                disabled={person.roll !== "ready"}
                checked={chosen.has(person.enrolmentId)}
                onChange={(event) =>
                  setChosen((current) => {
                    const next = new Set(current);
                    if (event.target.checked) next.add(person.enrolmentId);
                    else next.delete(person.enrolmentId);
                    return next;
                  })
                }
                className={`size-4 ${person.roll === "ready" ? "" : "invisible"}`}
              />
            )}
            <div className="min-w-48 flex-1">
              <p className="text-sm font-medium text-ink">
                {person.name}
                {person.left && <span className="ml-2 text-xs font-normal text-ter">Left</span>}
                {person.suggested && <span className="ml-2 rounded bg-chip px-1.5 py-0.5 text-xs font-normal text-accent">Ready to finish</span>}
              </p>
              <p className="text-xs text-sec">
                {person.finishedOn ? `Finished ${formatIsoDate(person.finishedOn, { weekday: false, year: true })}` : person.progress}
                {person.roll && person.roll !== "ready" ? ` · ${ROLL_NOTES[person.roll]}` : ""}
              </p>
            </div>
            {!person.left && (
              <button
                type="button"
                disabled={busy !== null || person.roll === "added"}
                onClick={() => finish(person.enrolmentId, !person.finishedOn)}
                className={small}
              >
                {person.finishedOn ? "Not finished" : "Mark finished"}
              </button>
            )}
          </li>
        ))}
      </ul>
      {course.joinsRollAs && course.canKeepRoll && ready.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy !== null || chosen.size === 0}
            onClick={addToRoll}
            className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60"
          >
            Add {chosen.size || ""} to the roll
          </button>
          <span className="text-xs text-ter">By {CHANGE_LABELS[course.joinsRollAs]}, dated the day each finished.</span>
        </div>
      )}
      {course.joinsRollAs && !course.canKeepRoll && ready.length > 0 && (
        <p className="text-xs text-ter">
          {ready.length} {ready.length === 1 ? "person has" : "people have"} finished and could join the roll. Whoever keeps the roll can add them here.
        </p>
      )}
      {message && (
        <p role="status" className={`text-sm ${message.ok ? "text-sec" : "text-red-600"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
