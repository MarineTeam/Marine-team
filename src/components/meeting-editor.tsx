"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { papersText } from "@/lib/meetings";
import type { meetingForAdmin } from "@/lib/meetings-query";

type Data = NonNullable<Awaited<ReturnType<typeof meetingForAdmin>>>;
type MotionRow = Data["motions"][number];

async function send(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(json.error ?? "That didn't work. Try again."), { code: json.code });
  return json;
}

/** `datetime-local` wants local time without a zone; the API wants an instant. */
function toLocalInput(value: string): string {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

const input = "w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm text-ink";
const card = "space-y-3 rounded-lg border border-sep p-4";
const label = "block space-y-1 text-sm text-sec";

/**
 * The secretary's page for one meeting, in the order the job goes: the
 * details and the constitution's rules, the notice, the register on the
 * night, the votes, and the minutes.
 */
export function MeetingEditor({ data }: { data: Data }) {
  const router = useRouter();

  // On the night the register and the vote counts change by the minute.
  useEffect(() => {
    if (!data.started || data.meeting.minutesPublishedAt) return;
    const timer = setInterval(() => router.refresh(), 10_000);
    return () => clearInterval(timer);
  }, [data.started, data.meeting.minutesPublishedAt, router]);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-ink">{data.meeting.title}</h1>
          <p className="text-sm text-sec">
            {data.meeting.when}
            {data.meeting.noticeSentAt && (
              <>
                {" · "}
                <a href={`/meetings/${data.meeting.slug}`} className="text-accent hover:underline">
                  /meetings/{data.meeting.slug}
                </a>
              </>
            )}
          </p>
        </div>
        <DeleteMeeting data={data} />
      </div>
      <Details data={data} />
      <Notice data={data} />
      <Register data={data} />
      <Motions data={data} />
      <Minutes data={data} />
    </div>
  );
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
  return { busy, error, setError, run };
}

function Details({ data }: { data: Data }) {
  const { meeting } = data;
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState({
    title: meeting.title,
    startsAt: toLocalInput(meeting.startsAt),
    place: meeting.place,
    agenda: meeting.agenda,
    papers: papersText(meeting.papers),
    rollDate: meeting.rollDate,
    quorumPercent: String(meeting.quorumPercent),
    quorumMinimum: String(meeting.quorumMinimum),
    proxiesCount: meeting.proxiesCount,
    maxProxies: String(meeting.maxProxies),
    noticeDays: String(meeting.noticeDays),
  });
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setSaved(false);
    setForm({ ...form, [key]: event.target.type === "checkbox" ? (event.target as HTMLInputElement).checked : event.target.value });
  };

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const done = await run(() =>
      send(`/api/admin/meetings/${meeting.id}`, "PATCH", {
        title: form.title,
        startsAt: new Date(form.startsAt).toISOString(),
        place: form.place,
        agenda: form.agenda,
        papers: form.papers,
        ...(meeting.noticeSentAt ? {} : { rollDate: form.rollDate }),
        quorumPercent: Number(form.quorumPercent) || 0,
        quorumMinimum: Number(form.quorumMinimum) || 0,
        proxiesCount: form.proxiesCount,
        maxProxies: Number(form.maxProxies) || 0,
        noticeDays: Number(form.noticeDays) || 0,
      }),
    );
    if (done) setSaved(true);
  }

  return (
    <form onSubmit={save} className={card}>
      <h2 className="text-sm font-semibold text-ink">The meeting</h2>
      <label className={label}>
        <span>Title</span>
        <input value={form.title} onChange={set("title")} className={input} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>
          <span>When</span>
          <input type="datetime-local" value={form.startsAt} onChange={set("startsAt")} className={input} />
        </label>
        <label className={label}>
          <span>Where</span>
          <input value={form.place} onChange={set("place")} placeholder="The church hall, and on Zoom" className={input} />
        </label>
      </div>
      <label className={label}>
        <span>Agenda</span>
        <textarea value={form.agenda} onChange={set("agenda")} rows={6} className={input} />
      </label>
      <label className={label}>
        <span>Papers — one a line, as &ldquo;Title | link&rdquo;</span>
        <textarea
          value={form.papers}
          onChange={set("papers")}
          rows={3}
          placeholder={"Accounts for 2026 | /files/accounts-2026\nTrustees' report | https://…"}
          className={input}
        />
      </label>

      <h3 className="pt-2 text-sm font-semibold text-ink">Who votes, and the constitution&apos;s rules</h3>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className={label}>
          <span>On the membership roll on</span>
          <input
            type="date"
            value={form.rollDate}
            onChange={set("rollDate")}
            disabled={meeting.noticeSentAt !== null}
            className={input}
          />
        </label>
        <label className={label}>
          <span>Quorum: % of the roll</span>
          <input type="number" min={0} max={100} value={form.quorumPercent} onChange={set("quorumPercent")} className={input} />
        </label>
        <label className={label}>
          <span>…or at least this many</span>
          <input type="number" min={0} value={form.quorumMinimum} onChange={set("quorumMinimum")} className={input} />
        </label>
        <label className={label}>
          <span>Proxies one person may hold</span>
          <input type="number" min={0} max={50} value={form.maxProxies} onChange={set("maxProxies")} className={input} />
        </label>
        <label className={label}>
          <span>Days&apos; notice needed</span>
          <input type="number" min={0} max={365} value={form.noticeDays} onChange={set("noticeDays")} className={input} />
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-sec">
          <input type="checkbox" checked={form.proxiesCount} onChange={set("proxiesCount")} />
          Proxies count towards the quorum
        </label>
      </div>
      <p className="text-xs text-ter">
        {data.roll.length} on the roll on that day, so the quorum is {data.quorum.needed}.{" "}
        {meeting.noticeSentAt ? "The roll date was fixed when the notice went." : "The roll date is fixed when the notice goes."}
      </p>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className="btn-primary rounded-md px-4 py-2 text-sm">
          Save
        </button>
        {saved && <span className="text-sm text-sec">Saved.</span>}
        {error && <span className="text-sm text-red-600">{error}</span>}
      </div>
    </form>
  );
}

function Notice({ data }: { data: Data }) {
  const { busy, error, run } = useAction();
  const [unreached, setUnreached] = useState<{ name: string; householdName: string | null }[] | null>(null);
  const withoutAccount = data.roll.filter((member) => !member.hasAccount);
  const days = data.daysAway;

  async function sendNotice() {
    const result = await run(() => send(`/api/admin/meetings/${data.meeting.id}/notice`, "POST"));
    if (result) setUnreached(result.withoutAccount);
  }

  return (
    <section className={card}>
      <h2 className="text-sm font-semibold text-ink">Notice</h2>
      {data.notice.sent ? (
        <p className={`text-sm ${data.notice.enough ? "text-ink" : "text-amber-700 dark:text-amber-300"}`}>
          {data.notice.days === 0
            ? "Sent on the day of the meeting"
            : `Sent ${data.notice.days} day${data.notice.days === 1 ? "" : "s"} before the meeting`}
          {data.notice.enough ? "." : ` — the constitution asks for ${data.meeting.noticeDays}.`}
        </p>
      ) : (
        <>
          <p className="text-sm text-sec">
            Sends the agenda and papers to the {data.roll.length - withoutAccount.length} members on the roll with an
            account here, and fixes the roll.
            {days < data.meeting.noticeDays &&
              ` The meeting is ${Math.max(days, 0)} days away; the constitution asks for ${data.meeting.noticeDays} days' notice.`}
          </p>
          <button
            type="button"
            disabled={busy || data.roll.length === 0}
            onClick={sendNotice}
            className="btn-primary rounded-md px-4 py-2 text-sm"
          >
            Send the notice
          </button>
        </>
      )}
      {(unreached ?? (data.notice.sent ? withoutAccount : [])).length > 0 && (
        <div className="space-y-1">
          <p className="text-sm text-ink">These members have no account here, so their notice has to go another way:</p>
          <ul className="text-sm text-sec">
            {(unreached ?? withoutAccount).map((member) => (
              <li key={member.name + member.householdName}>
                {member.name}
                {member.householdName ? ` (${member.householdName})` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
      {data.roll.length === 0 && (
        <p className="text-sm text-sec">
          Nobody is on the membership roll on the roll date. Add members at{" "}
          <a href="/admin/membership" className="underline">Membership roll</a>.
        </p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}

function Register({ data }: { data: Data }) {
  const { busy, error, run } = useAction();
  const [filter, setFilter] = useState("");
  const [proxyFor, setProxyFor] = useState("");
  const [proxyHolder, setProxyHolder] = useState("");
  const shown = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return needle ? data.roll.filter((member) => member.name.toLowerCase().includes(needle)) : data.roll;
  }, [data.roll, filter]);

  const mark = (personId: string, status: "PRESENT" | "APOLOGIES" | null) =>
    run(() => send(`/api/admin/meetings/${data.meeting.id}/attendance`, "PUT", { personId, status }));

  return (
    <section className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">Register</h2>
        <p className={`text-sm font-medium ${data.quorum.met ? "text-green-700 dark:text-green-400" : "text-amber-700 dark:text-amber-300"}`}>
          {data.present} present
          {data.quorum.counted > data.present ? ` + ${data.quorum.counted - data.present} by proxy` : ""} ·{" "}
          {data.quorum.needed} needed · {data.quorum.met ? "quorate" : "not quorate"}
        </p>
      </div>
      <input
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
        placeholder="Find a name"
        className={input}
        aria-label="Find a name"
      />
      <ul className="max-h-96 divide-y divide-sep overflow-y-auto rounded-md border border-sep">
        {shown.map((member) => (
          <li key={member.personId} className="flex flex-wrap items-center gap-2 px-3 py-2">
            <span className="min-w-0 flex-1 text-sm text-ink">
              {member.name}
              {member.proxyHolder && <span className="ml-2 text-xs text-ter">proxy: {member.proxyHolder}</span>}
              {member.holdsFor.length > 0 && (
                <span className="ml-2 text-xs text-ter">holds for {member.holdsFor.join(", ")}</span>
              )}
            </span>
            {(["PRESENT", "APOLOGIES"] as const).map((status) => (
              <button
                key={status}
                type="button"
                disabled={busy}
                onClick={() => mark(member.personId, member.status === status ? null : status)}
                className={`rounded-md border px-2 py-1 text-xs ${
                  member.status === status ? "border-accent bg-accent/10 text-accent" : "border-sep text-sec hover:bg-hover"
                }`}
                aria-pressed={member.status === status}
              >
                {status === "PRESENT" ? "Present" : "Apologies"}
              </button>
            ))}
          </li>
        ))}
      </ul>

      {data.meeting.maxProxies > 0 && !data.started && (
        <div className="space-y-1">
          <p className="text-sm text-sec">A proxy form handed in on paper</p>
          <div className="flex flex-wrap gap-2">
            <select value={proxyFor} onChange={(event) => setProxyFor(event.target.value)} className="rounded-md border border-sep bg-transparent px-2 py-1.5 text-sm text-ink" aria-label="Member giving the proxy">
              <option value="">From…</option>
              {data.roll.map((member) => (
                <option key={member.personId} value={member.personId}>{member.name}</option>
              ))}
            </select>
            <select value={proxyHolder} onChange={(event) => setProxyHolder(event.target.value)} className="rounded-md border border-sep bg-transparent px-2 py-1.5 text-sm text-ink" aria-label="Member holding the proxy">
              <option value="">To…</option>
              {data.roll.filter((member) => member.personId !== proxyFor).map((member) => (
                <option key={member.personId} value={member.personId}>{member.name}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy || !proxyFor || !proxyHolder}
              onClick={async () => {
                await run(() => send(`/api/admin/meetings/${data.meeting.id}/proxies`, "PUT", { grantorId: proxyFor, holderId: proxyHolder }));
                setProxyFor("");
                setProxyHolder("");
              }}
              className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover"
            >
              Record it
            </button>
          </div>
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}

const blankMotion = { title: "", text: "", kind: "RESOLUTION" as "RESOLUTION" | "ELECTION", candidates: "", seats: "1", threshold: "SIMPLE" as "SIMPLE" | "TWO_THIRDS" };

function MotionForm({
  initial,
  onSave,
  onCancel,
  busy,
}: {
  initial: typeof blankMotion;
  onSave: (value: typeof blankMotion) => void;
  onCancel?: () => void;
  busy: boolean;
}) {
  const [form, setForm] = useState(initial);
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm({ ...form, [key]: event.target.value });

  return (
    <div className="space-y-2 rounded-md bg-chip p-3">
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <input value={form.title} onChange={set("title")} placeholder="That the accounts for 2026 be adopted" className={input} aria-label="Motion" />
        <select value={form.kind} onChange={set("kind")} className="rounded-md border border-sep bg-transparent px-2 py-2 text-sm text-ink" aria-label="Kind">
          <option value="RESOLUTION">For / against</option>
          <option value="ELECTION">An election</option>
        </select>
      </div>
      <textarea value={form.text} onChange={set("text")} rows={2} placeholder="The wording, or a note (optional)" className={input} aria-label="Wording" />
      {form.kind === "ELECTION" ? (
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <textarea value={form.candidates} onChange={set("candidates")} rows={3} placeholder="Candidates, one a line" className={input} aria-label="Candidates" />
          <label className={label}>
            <span>Places</span>
            <input type="number" min={1} max={30} value={form.seats} onChange={set("seats")} className="w-20 rounded-md border border-sep bg-transparent px-2 py-2 text-sm text-ink" />
          </label>
        </div>
      ) : (
        <select value={form.threshold} onChange={set("threshold")} className="rounded-md border border-sep bg-transparent px-2 py-2 text-sm text-ink" aria-label="Majority needed">
          <option value="SIMPLE">More for than against</option>
          <option value="TWO_THIRDS">Two thirds of those voting</option>
        </select>
      )}
      <div className="flex gap-2">
        <button type="button" disabled={busy || !form.title.trim()} onClick={() => onSave(form)} className="btn-primary rounded-md px-3 py-1.5 text-sm">
          Save
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded-md px-3 py-1.5 text-sm text-sec hover:text-ink">
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}

function motionBody(form: typeof blankMotion) {
  return {
    title: form.title,
    text: form.text,
    kind: form.kind,
    candidates: form.candidates,
    seats: Number(form.seats) || 1,
    threshold: form.threshold,
  };
}

function Motions({ data }: { data: Data }) {
  const { busy, error, run } = useAction();
  const [adding, setAdding] = useState(false);
  const base = `/api/admin/meetings/${data.meeting.id}/motions`;

  return (
    <section className={card}>
      <h2 className="text-sm font-semibold text-ink">Votes</h2>
      <p className="text-xs text-ter">
        Members vote on their phones while a vote is open; nobody, you included, sees the online count until it closes.
        When you close it, add the hands counted in the room — from people who didn&apos;t vote on a phone.
      </p>
      {data.motions.map((motion) => (
        <MotionAdmin key={motion.id} data={data} motion={motion} />
      ))}
      {adding ? (
        <MotionForm
          initial={blankMotion}
          busy={busy}
          onCancel={() => setAdding(false)}
          onSave={async (form) => {
            const done = await run(() => send(base, "POST", motionBody(form)));
            if (done) setAdding(false);
          }}
        />
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="text-sm text-accent hover:underline">
          + Add a motion or an election
        </button>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}

function MotionAdmin({ data, motion }: { data: Data; motion: MotionRow }) {
  const { busy, error, setError, run } = useAction();
  const [editing, setEditing] = useState(false);
  const [room, setRoom] = useState<Record<string, string>>({});
  const url = `/api/admin/meetings/${data.meeting.id}/motions/${motion.id}`;
  const answerLabel = (answer: string) =>
    ({ FOR: "For", AGAINST: "Against", ABSTAIN: "Abstain" })[answer] ?? answer;

  async function open(overrideQuorum: boolean) {
    setError(null);
    try {
      await send(url, "PATCH", { action: "open", overrideQuorum });
      await run(async () => undefined);
    } catch (thrown) {
      const code = (thrown as { code?: string }).code;
      if (code === "not_quorate" && window.confirm(`${(thrown as Error).message} Open the vote anyway?`)) {
        await run(() => send(url, "PATCH", { action: "open", overrideQuorum: true }));
      } else {
        setError((thrown as Error).message);
      }
    }
  }

  if (editing) {
    return (
      <MotionForm
        initial={{
          title: motion.title,
          text: motion.text,
          kind: motion.kind,
          candidates: motion.candidates.join("\n"),
          seats: String(motion.seats),
          threshold: motion.threshold,
        }}
        busy={busy}
        onCancel={() => setEditing(false)}
        onSave={async (form) => {
          const done = await run(() => send(url, "PATCH", motionBody(form)));
          if (done) setEditing(false);
        }}
      />
    );
  }

  return (
    <article className="space-y-2 rounded-md border border-sep p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium text-ink">{motion.title}</h3>
        <span className="text-xs text-ter">
          {motion.kind === "ELECTION" ? `Election · ${motion.seats} place${motion.seats === 1 ? "" : "s"}` : motion.threshold === "TWO_THIRDS" ? "Two thirds" : "Simple majority"}
        </span>
      </div>
      {motion.kind === "ELECTION" && <p className="text-xs text-sec">{motion.candidates.join(", ")}</p>}

      {motion.status === "DRAFT" && (
        <div className="flex flex-wrap gap-3 text-sm">
          <button type="button" disabled={busy || !data.started || !data.meeting.noticeSentAt} onClick={() => open(false)} className="btn-primary rounded-md px-3 py-1.5">
            Open the vote
          </button>
          <button type="button" onClick={() => setEditing(true)} className="text-sec hover:text-ink">
            Change
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => window.confirm("Remove this motion?") && run(() => send(url, "DELETE"))}
            className="text-sec hover:text-red-600"
          >
            Remove
          </button>
          {!data.started && <span className="self-center text-xs text-ter">Votes open once the meeting has started.</span>}
        </div>
      )}

      {motion.status === "OPEN" && (
        <div className="space-y-2">
          <p className="text-sm text-ink">
            Voting is open · {motion.votesCast} vote{motion.votesCast === 1 ? "" : "s"} cast online
            {motion.byProxy > 0 ? `, ${motion.byProxy} of them by proxy` : ""}
          </p>
          <div className="flex flex-wrap items-end gap-2">
            {motion.answers.map((answer) => (
              <label key={answer} className="space-y-1 text-xs text-sec">
                <span className="block">{answerLabel(answer)} — in the room</span>
                <input
                  type="number"
                  min={0}
                  value={room[answer] ?? ""}
                  onChange={(event) => setRoom({ ...room, [answer]: event.target.value })}
                  className="w-24 rounded-md border border-sep bg-transparent px-2 py-1.5 text-sm text-ink"
                />
              </label>
            ))}
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                window.confirm("Close the vote? The result is worked out once and kept.") &&
                run(() =>
                  send(url, "PATCH", {
                    action: "close",
                    roomCounts: Object.fromEntries(
                      Object.entries(room).filter(([, value]) => value !== "").map(([answer, value]) => [answer, Number(value)]),
                    ),
                  }),
                )
              }
              className="btn-primary rounded-md px-3 py-1.5 text-sm"
            >
              Close the vote
            </button>
          </div>
        </div>
      )}

      {motion.status === "CLOSED" && motion.result && (
        <div className="space-y-1">
          <p className="text-sm font-medium text-ink">{motion.line}</p>
          <p className="text-xs text-ter">
            Online: {countsLine(motion.answers, motion.result.online, answerLabel)}
            {" · "}In the room: {countsLine(motion.answers, motion.result.room, answerLabel)}
          </p>
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </article>
  );
}

/** Counts in the motion's own order — for, against, abstain; or the candidates as listed. */
function countsLine(answers: string[], counts: Record<string, number>, name: (answer: string) => string): string {
  return (
    answers
      .filter((answer) => counts[answer])
      .map((answer) => `${name(answer)} ${counts[answer]}`)
      .join(", ") || "none"
  );
}

function Minutes({ data }: { data: Data }) {
  const { busy, error, run } = useAction();
  const [minutes, setMinutes] = useState(data.meeting.minutes);
  const [saved, setSaved] = useState(false);
  const url = `/api/admin/meetings/${data.meeting.id}`;

  return (
    <section className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">Minutes</h2>
        {data.meeting.minutesPublishedAt && <span className="text-xs text-ter">Published — members on the roll can read them.</span>}
      </div>
      <textarea
        value={minutes}
        onChange={(event) => {
          setMinutes(event.target.value);
          setSaved(false);
        }}
        rows={10}
        className={input}
        aria-label="Minutes"
      />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            if (minutes.trim() && !window.confirm("Replace what's there with a fresh draft?")) return;
            const draft = await run(() => send(`${url}/minutes-draft`, "GET"));
            if (draft) setMinutes(draft.minutes);
          }}
          className="rounded-md border border-sep px-3 py-1.5 text-ink hover:bg-hover"
        >
          Draft from the meeting
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            if (await run(() => send(url, "PATCH", { minutes }))) setSaved(true);
          }}
          className="rounded-md border border-sep px-3 py-1.5 text-ink hover:bg-hover"
        >
          Save
        </button>
        {data.meeting.minutesPublishedAt ? (
          <button type="button" disabled={busy} onClick={() => run(() => send(url, "PATCH", { minutes, publishMinutes: false }))} className="text-sec hover:text-ink">
            Take down
          </button>
        ) : (
          <button type="button" disabled={busy || !minutes.trim()} onClick={() => run(() => send(url, "PATCH", { minutes, publishMinutes: true }))} className="btn-primary rounded-md px-3 py-1.5">
            Save and publish
          </button>
        )}
        {saved && <span className="text-sec">Saved.</span>}
        {error && <span className="text-red-600">{error}</span>}
      </div>
    </section>
  );
}

function DeleteMeeting({ data }: { data: Data }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  if (data.motions.some((motion) => motion.status !== "DRAFT")) return null;
  return (
    <div className="text-right">
      <button
        type="button"
        onClick={async () => {
          if (!window.confirm("Delete this meeting, its register and its proxies?")) return;
          try {
            await send(`/api/admin/meetings/${data.meeting.id}`, "DELETE");
            router.push("/admin/meetings");
          } catch (thrown) {
            setError(thrown instanceof Error ? thrown.message : "Couldn't delete it.");
          }
        }}
        className="text-sm text-red-600 hover:underline"
      >
        Delete
      </button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
