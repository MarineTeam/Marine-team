"use client";

import Link from "next/link";
import { useState } from "react";
import { RegisterEntryForm } from "@/components/register-entry-form";
import { formatIsoDate } from "@/lib/dates";
import { detailLines, REGISTER_NAMES } from "@/lib/occasions";
import type { register } from "@/lib/occasions-query";

type Book = Awaited<ReturnType<typeof register>>;

const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";
const small = "rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-60";
const day = (iso: string) => formatIsoDate(iso, { weekday: false, year: true });

/** One register: every entry in order, the margin notes, and where the numbering carries on from. */
export function RegisterBook({ initial }: { initial: Book }) {
  const [book, setBook] = useState(initial);
  const [next, setNext] = useState(String(initial.nextNumber));
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const base = `/api/admin/occasions/registers/${book.kind.toLowerCase()}`;

  async function refresh() {
    const response = await fetch(base);
    if (response.ok) setBook(await response.json());
  }

  async function renumber() {
    setError(null);
    const response = await fetch(base, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nextNumber: Number(next) }) });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) setError(json.error ?? "That didn't save.");
    else setBook(json);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">{REGISTER_NAMES[book.kind]}</h1>
          <p className="text-sm text-sec">
            {book.entries.length} {book.entries.length === 1 ? "entry" : "entries"} · the next is number {book.nextNumber}
          </p>
        </div>
        <div className="no-print flex gap-2">
          <a href={`${base}/csv`} className={small}>
            Download as a spreadsheet
          </a>
          <button type="button" onClick={() => window.print()} className={small}>
            Print
          </button>
        </div>
      </div>

      {book.entries.length === 0 ? (
        <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">Nothing in this register yet.</p>
      ) : (
        <ol className="space-y-2">
          {book.entries.map((entry) => (
            <Entry key={entry.id} entry={entry} kind={book.kind} onChange={setBook} />
          ))}
        </ol>
      )}

      <details className="no-print rounded-lg border border-sep p-4" open={adding} onToggle={(event) => setAdding((event.target as HTMLDetailsElement).open)}>
        <summary className="cursor-pointer text-sm font-semibold text-ink">Copy in an entry from a paper register</summary>
        <div className="mt-3">
          <RegisterEntryForm
            kind={book.kind}
            draft={{
              on: "",
              name: "",
              officiant: "",
              details:
                book.kind === "BAPTISM"
                  ? { dateOfBirth: null, parents: "", godparents: null, address: null }
                  : book.kind === "WEDDING"
                    ? { partyA: "", partyB: "", witnesses: null }
                    : { dateOfDeath: null, age: null, disposal: null, restingPlace: null },
            }}
            occasionId={null}
            onMade={async () => {
              setAdding(false);
              await refresh();
            }}
          />
        </div>
      </details>

      <details className="no-print rounded-lg border border-sep p-4">
        <summary className="cursor-pointer text-sm font-semibold text-ink">Carry on the numbering from a paper book</summary>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="block w-40 text-sm">
            <span className="text-sec">Next entry number</span>
            <input type="number" min={1} value={next} onChange={(event) => setNext(event.target.value)} className={field} />
          </label>
          <button type="button" onClick={renumber} className={small}>
            Save
          </button>
        </div>
        <p className="mt-2 text-xs text-ter">It can only go up: a number already used is never given out again.</p>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </details>
    </div>
  );
}

function Entry({ entry, kind, onChange }: { entry: Book["entries"][number]; kind: Book["kind"]; onChange: (book: Book) => void }) {
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);

  return (
    <li className="break-inside-avoid rounded-lg border border-sep px-4 py-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-sm font-bold text-ink">No. {entry.number}</span>
        <span className="text-sm font-medium text-ink">{entry.name}</span>
        <span className="text-sm text-sec">{day(entry.on)}</span>
        <span className="no-print ml-auto flex gap-3 text-xs">
          {entry.occasionId && (
            <Link href={`/admin/occasions/${entry.occasionId}`} className="text-sec hover:text-ink">
              The request
            </Link>
          )}
          <Link href={`/admin/occasions/certificate/${entry.id}`} className="text-accent hover:underline">
            Certificate
          </Link>
        </span>
      </div>
      <dl className="mt-1 grid gap-x-6 text-sm sm:grid-cols-2">
        {[...detailLines(kind, entry.details), ["Minister", entry.officiant] as [string, string]].map(([label, value]) => (
          <div key={label}>
            <dt className="inline text-sec">{label}: </dt>
            <dd className="inline text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      {entry.notes.map((margin) => (
        <p key={margin.id} className="mt-2 border-l-2 border-amber-400 pl-3 text-sm text-ink">
          {margin.body} <span className="text-xs text-sec">— {margin.by}, {new Date(margin.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
        </p>
      ))}
      <div className="no-print mt-2">
        {open ? (
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              const response = await fetch(`/api/admin/occasions/entries/${entry.id}/notes`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ body: note }),
              });
              if (response.ok) {
                onChange(await response.json());
                setNote("");
                setOpen(false);
              }
            }}
            className="flex flex-wrap gap-2"
          >
            <input required value={note} onChange={(event) => setNote(event.target.value)} placeholder="Surname misspelt: should read Carter" aria-label="Note" className={`${field} mt-0 min-w-64 flex-1`} />
            <button type="submit" className={small}>
              Add the note
            </button>
          </form>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className="text-xs text-sec hover:text-ink">
            Note in the margin
          </button>
        )}
      </div>
    </li>
  );
}
