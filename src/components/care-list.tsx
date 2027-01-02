"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CareFieldsEditor, field, fieldsPayload, type CareFields } from "@/components/care-fields";
import { formatIsoDate } from "@/lib/dates";
import { dueLine, STATE_LABELS } from "@/lib/pastoral";
import type { careList } from "@/lib/pastoral-query";

type Data = Awaited<ReturnType<typeof careList>>;
type Person = { id: string; name: string; household: string | null; onList: boolean };

const badge = (tone: "red" | "amber" | "accent" | "chip") =>
  `rounded px-1.5 py-0.5 text-[11px] font-semibold ${
    tone === "red" ? "bg-red-600 text-white" : tone === "amber" ? "bg-amber-500 text-white" : tone === "accent" ? "bg-accent text-white" : "bg-chip text-ink"
  }`;

/** The list, soonest visit first, and for leads a form to put somebody on it. */
export function CareList({ initial, today }: { initial: Data; today: string }) {
  const data = initial;

  return (
    <div className="space-y-6">
      {data.open.length === 0 ? (
        <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">Nobody is on the care list.</p>
      ) : (
        <ul className="divide-y divide-sep rounded-lg border border-sep">
          {data.open.map((entry) => (
            <li key={entry.id}>
              <Link href={`/care/${entry.id}`} className="block px-4 py-3 hover:bg-hover">
                <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                  {entry.name}
                  <span className="font-normal text-sec">· {entry.situationLabel}</span>
                  {entry.state === "overdue" && <span className={badge("red")}>{STATE_LABELS.overdue}</span>}
                  {(entry.state === "due" || entry.state === "soon") && <span className={badge("amber")}>{STATE_LABELS[entry.state]}</span>}
                  {entry.turn?.id === data.me && <span className={badge("accent")}>Your turn</span>}
                  {entry.communionState && ["overdue", "due"].includes(entry.communionState) && <span className={badge("chip")}>Communion due</span>}
                </span>
                <span className="block text-xs text-sec">
                  {dueLine(entry.due, today)}
                  {entry.turn ? ` · ${entry.turn.id === data.me ? "your turn" : `${entry.turn.name}'s turn`}` : " · nobody on the rota"}
                  {entry.lastVisit ? ` · last visited ${formatIsoDate(entry.lastVisit.on, { weekday: false })} by ${entry.lastVisit.by}` : " · not visited yet"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {data.role === "lead" && <OpenCase team={data.team} today={today} />}

      {data.closed.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm text-sec">Taken off the list ({data.closed.length})</summary>
          <ul className="mt-2 divide-y divide-sep rounded-lg border border-sep">
            {data.closed.map((entry) => (
              <li key={entry.id}>
                <Link href={`/care/${entry.id}`} className="block px-4 py-2.5 text-sm hover:bg-hover">
                  <span className="text-ink">{entry.name}</span>
                  <span className="text-sec">
                    {" "}
                    · {entry.situationLabel} · off {entry.closedAt ? new Date(entry.closedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function OpenCase({ team, today }: { team: { id: string; name: string }[]; today: string }) {
  const router = useRouter();
  const blank: CareFields = {
    situation: "HOSPITAL",
    startedOn: today,
    whereToVisit: "",
    forVisitors: "",
    visitEveryDays: 7,
    communionEveryDays: null,
    bereavementOn: "",
    rota: [],
  };
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [person, setPerson] = useState<{ id: string | null; name: string } | null>(null);
  const [fields, setFields] = useState<CareFields>(blank);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (person || query.trim().length < 2) return;
    const timer = setTimeout(async () => {
      const response = await fetch(`/api/care/people?q=${encodeURIComponent(query.trim())}`);
      if (response.ok) setPeople((await response.json()).people);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, person]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!person) {
      setError("Choose who it is first.");
      return;
    }
    setBusy(true);
    setError(null);
    const response = await fetch("/api/care", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...fieldsPayload(fields), personId: person.id, name: person.id ? null : person.name, note }),
    });
    const json = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(json.error === "Invalid request" ? "Something in the form isn't right." : (json.error ?? "That didn't save."));
      return;
    }
    router.push(`/care/${json.id}`);
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white">
        Put somebody on the list
      </button>
    );
  }

  return (
    <form onSubmit={save} className="space-y-4 rounded-lg border border-sep p-4">
      <h2 className="text-sm font-semibold text-ink">Put somebody on the list</h2>
      {person ? (
        <p className="text-sm text-ink">
          {person.name}
          {!person.id && <span className="text-sec"> (new to the people list)</span>}{" "}
          <button type="button" onClick={() => setPerson(null)} className="text-xs text-accent hover:underline">
            Change
          </button>
        </p>
      ) : (
        <div>
          <label className="block text-sm">
            <span className="text-sec">Who</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Start typing a name" className={field} autoFocus />
          </label>
          {query.trim().length >= 2 && (
            <ul className="mt-1 divide-y divide-sep rounded-md border border-sep text-sm">
              {people.map((candidate) => (
                <li key={candidate.id}>
                  <button
                    type="button"
                    disabled={candidate.onList}
                    onClick={() => setPerson({ id: candidate.id, name: candidate.name })}
                    className="block w-full px-3 py-2 text-left hover:bg-hover disabled:opacity-60"
                  >
                    {candidate.name}
                    <span className="text-xs text-sec">
                      {candidate.household ? ` · ${candidate.household}` : ""}
                      {candidate.onList ? " · already on the list" : ""}
                    </span>
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => setPerson({ id: null, name: query.trim() })} className="block w-full px-3 py-2 text-left text-accent hover:bg-hover">
                  Add “{query.trim()}” as somebody new
                </button>
              </li>
            </ul>
          )}
        </div>
      )}
      <CareFieldsEditor value={fields} onChange={setFields} team={team} />
      <label className="block text-sm">
        <span className="text-sec">Why they&apos;re on the list</span>
        <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} className={field} />
        <span className="mt-1 block text-xs text-ter">Only the pastoral leads see this.</span>
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60">
          Put on the list
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-md px-3 py-1.5 text-sm text-sec hover:text-ink">
          Cancel
        </button>
      </div>
    </form>
  );
}
