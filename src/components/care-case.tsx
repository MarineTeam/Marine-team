"use client";

import { useState } from "react";
import { CareFieldsEditor, field, fieldsPayload, type CareFields } from "@/components/care-fields";
import { compareIsoDates, formatIsoDate } from "@/lib/dates";
import { dueLine, everyLabel, STATE_LABELS } from "@/lib/pastoral";
import type { careCase } from "@/lib/pastoral-query";

type Case = Awaited<ReturnType<typeof careCase>>;

const small = "rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-60";
const day = (iso: string) => formatIsoDate(iso, { weekday: false, year: true });
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const toFields = (entry: Case): CareFields => ({
  situation: entry.situation,
  startedOn: entry.startedOn,
  whereToVisit: entry.whereToVisit ?? "",
  forVisitors: entry.forVisitors ?? "",
  visitEveryDays: entry.visitEveryDays,
  communionEveryDays: entry.communionEveryDays,
  bereavementOn: entry.bereavementOn ?? "",
  rota: entry.rota.map((member) => member.id),
});

/** One person on the care list: what a visitor needs, the visits, and for leads the notes and the settings. */
export function CareCaseView({ initial, today, me }: { initial: Case; today: string; me: string }) {
  const [entry, setEntry] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lead = entry.role === "lead";
  const closed = entry.closedAt !== null;

  async function send(path: string, method: string, payload: unknown) {
    setBusy(true);
    setError(null);
    const response = await fetch(`/api/care/${entry.id}${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const json = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(json.error === "Invalid request" ? "Something in the form isn't right." : (json.error ?? "That didn't save."));
      return false;
    }
    setEntry(json);
    return true;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{entry.name}</h1>
        <p className="text-sm text-sec">
          {entry.situationLabel} · on the list since {day(entry.startedOn)}
          {closed && entry.closedAt ? ` · taken off ${new Date(entry.closedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : ""}
        </p>
      </div>

      <section className="space-y-3 rounded-lg border border-sep p-4 text-sm">
        {!closed && (
          <div>
            <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
              {dueLine(entry.due, today)}
              {entry.state !== "later" && (
                <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold text-white ${entry.state === "overdue" ? "bg-red-600" : "bg-amber-500"}`}>
                  {STATE_LABELS[entry.state]}
                </span>
              )}
            </p>
            <p className="text-sec">
              {entry.turn ? (entry.turn.id === me ? "Your turn" : `${entry.turn.name}'s turn`) : "Nobody on the rota"} · {everyLabel(entry.visitEveryDays).toLowerCase()}
            </p>
          </div>
        )}
        {(entry.whereToVisit || entry.address) && (
          <div>
            <p className="text-xs font-semibold text-sec">Where</p>
            {entry.whereToVisit && <p className="text-ink">{entry.whereToVisit}</p>}
            {entry.address && <p className="whitespace-pre-line text-ink">{entry.whereToVisit ? `Home: ${entry.address}` : entry.address}</p>}
          </div>
        )}
        {entry.forVisitors && (
          <div>
            <p className="text-xs font-semibold text-sec">What visitors should know</p>
            <p className="whitespace-pre-line text-ink">{entry.forVisitors}</p>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold text-sec">Who visits, in turn</p>
            {entry.rota.length === 0 ? (
              <p className="text-sec">Nobody yet.</p>
            ) : (
              <ol className="list-inside list-decimal text-ink">
                {entry.rota.map((member) => (
                  <li key={member.id} className={member.id === entry.turn?.id ? "font-semibold" : undefined}>
                    {member.name}
                    {member.id === entry.turn?.id && !closed ? " — next" : ""}
                  </li>
                ))}
              </ol>
            )}
          </div>
          {entry.communionEveryDays !== null && (
            <div>
              <p className="text-xs font-semibold text-sec">Home communion</p>
              <p className="text-ink">
                {everyLabel(entry.communionEveryDays)}
                {entry.lastCommunionOn ? ` · last brought ${day(entry.lastCommunionOn)}` : " · not brought yet"}
              </p>
              {entry.communionDue && !closed && <p className="text-sec">{dueLine(entry.communionDue, today, "communion")}</p>}
            </div>
          )}
          {entry.milestones.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-sec">After the death{entry.bereavementOn ? ` on ${day(entry.bereavementOn)}` : ""}</p>
              <ul className="text-ink">
                {entry.milestones.map((milestone) => (
                  <li key={milestone.key} className={compareIsoDates(milestone.on, today) < 0 ? "text-sec" : undefined}>
                    {milestone.label}: {day(milestone.on)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {!closed && <RecordVisit today={today} busy={busy} send={send} />}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-ink">Visits</h2>
        {entry.visits.length === 0 ? (
          <p className="text-sm text-sec">Nobody has visited yet.</p>
        ) : (
          <ul className="space-y-2">
            {entry.visits.map((visit) => (
              <li key={visit.id} className="rounded-lg border border-sep px-4 py-2.5">
                <p className="text-xs text-sec">
                  <span className="font-semibold text-ink">{day(visit.on)}</span> · {visit.by}
                  {visit.communion ? " · brought communion" : ""}
                </p>
                {visit.note && <p className="mt-1 text-sm whitespace-pre-line text-ink">{visit.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {lead && entry.notes && <Notes entry={entry} busy={busy} send={send} />}
      {lead && <LeadControls entry={entry} busy={busy} send={send} />}

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

type Send = (path: string, method: string, payload: unknown) => Promise<boolean>;

function RecordVisit({ today, busy, send }: { today: string; busy: boolean; send: Send }) {
  const [visitedOn, setVisitedOn] = useState(today);
  const [communion, setCommunion] = useState(false);
  const [note, setNote] = useState("");
  const [forLeads, setForLeads] = useState("");
  const [done, setDone] = useState<string | null>(null);

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (await send("/visits", "POST", { visitedOn, communion, note, forLeads })) {
          setDone(forLeads.trim() ? "Recorded. Your note has gone to the pastoral leads." : "Recorded. Thank you.");
          setNote("");
          setForLeads("");
          setCommunion(false);
        }
      }}
      className="space-y-3 rounded-lg border border-sep p-4"
    >
      <h2 className="text-sm font-semibold text-ink">Record a visit</h2>
      <div className="flex flex-wrap items-end gap-4">
        <label className="block text-sm">
          <span className="text-sec">When</span>
          <input type="date" required max={today} value={visitedOn} onChange={(event) => setVisitedOn(event.target.value)} className={field} />
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm text-ink">
          <input type="checkbox" checked={communion} onChange={(event) => setCommunion(event.target.checked)} className="size-4" />
          Brought communion
        </label>
      </div>
      <label className="block text-sm">
        <span className="text-sec">For the next visitor</span>
        <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} placeholder="In good spirits. Would like a copy of the notice sheet." className={field} />
        <span className="mt-1 block text-xs text-ter">The whole care team reads this.</span>
      </label>
      <label className="block text-sm">
        <span className="text-sec">For the pastoral leads only</span>
        <textarea value={forLeads} onChange={(event) => setForLeads(event.target.value)} rows={2} className={field} />
        <span className="mt-1 block text-xs text-ter">Anything the minister should know. Only the leads see it — you won&apos;t be able to read it back.</span>
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60">
          Record the visit
        </button>
        {done && (
          <span role="status" className="text-xs text-sec">
            {done}
          </span>
        )}
      </div>
    </form>
  );
}

function Notes({ entry, busy, send }: { entry: Case; busy: boolean; send: Send }) {
  const [body, setBody] = useState("");
  return (
    <section className="space-y-2 rounded-lg border border-accent/40 p-4">
      <h2 className="text-sm font-semibold text-ink">Pastoral notes</h2>
      <p className="text-xs text-sec">Only the pastoral leads see these — not the care team, and not admins unless they&apos;re leads too. They can&apos;t be changed afterwards.</p>
      {entry.notes!.length === 0 && <p className="text-sm text-sec">No notes yet.</p>}
      <ol className="space-y-2">
        {entry.notes!.map((note) => (
          <li key={note.id} className="border-l-2 border-sep pl-3">
            <p className="text-xs text-sec">
              {note.by} · {when(note.at)}
              {note.fromVisit ? " · from a visit" : ""}
            </p>
            <p className="text-sm whitespace-pre-line text-ink">{note.body}</p>
          </li>
        ))}
      </ol>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (await send("/notes", "POST", { body })) setBody("");
        }}
        className="space-y-2"
      >
        <textarea required value={body} onChange={(event) => setBody(event.target.value)} rows={3} aria-label="Note" className={field} />
        <button type="submit" disabled={busy} className={small}>
          Add a note
        </button>
      </form>
    </section>
  );
}

function LeadControls({ entry, busy, send }: { entry: Case; busy: boolean; send: Send }) {
  const [fields, setFields] = useState<CareFields>(toFields(entry));
  const [closing, setClosing] = useState("");
  const closed = entry.closedAt !== null;

  return (
    <section className="space-y-4">
      {!closed && (
        <details className="rounded-lg border border-sep p-4">
          <summary className="cursor-pointer text-sm font-semibold text-ink">Change the details or the rota</summary>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              await send("", "PATCH", { action: "update", ...fieldsPayload(fields) });
            }}
            className="mt-4 space-y-4"
          >
            <CareFieldsEditor value={fields} onChange={setFields} team={entry.team} />
            <button type="submit" disabled={busy} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60">
              Save
            </button>
          </form>
        </details>
      )}
      {closed ? (
        <button type="button" disabled={busy} onClick={() => send("", "PATCH", { action: "reopen" })} className={small}>
          Put back on the list
        </button>
      ) : (
        <details className="rounded-lg border border-sep p-4">
          <summary className="cursor-pointer text-sm font-semibold text-ink">Take off the list</summary>
          <div className="mt-3 space-y-2">
            <textarea
              value={closing}
              onChange={(event) => setClosing(event.target.value)}
              rows={2}
              placeholder="Home and well. / Moved to be near family."
              aria-label="Why, for the notes"
              className={field}
            />
            <p className="text-xs text-ter">Goes in the pastoral notes. Visits stop and nobody is reminded — except, after a death, at a month, six months and a year.</p>
            <button type="button" disabled={busy} onClick={() => send("", "PATCH", { action: "close", note: closing })} className={small}>
              Take off the list
            </button>
          </div>
        </details>
      )}
    </section>
  );
}
