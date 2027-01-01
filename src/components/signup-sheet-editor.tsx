"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { dayLabel, mealTrainSlots, MAX_LABEL, placesLine } from "@/lib/signups";

type Entry = { id: string; name: string; email: string; note: string | null };
type Slot = { id: string; label: string; on: string | null; places: number; entries: Entry[] };
type Sheet = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  kind: "SHEET" | "MEAL_TRAIN";
  published: boolean;
  closesAt: string | null;
  deliveryDetails: string | null;
  dietaryNotes: string | null;
  household: { id: string; name: string } | null;
  followUp: { id: string; title: string } | null;
  slots: Slot[];
};

/** A row being edited. `key` is stable for React; `id` is the saved slot's, when it has one. */
type Row = { key: string; id?: string; label: string; on: string; places: number };

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function rowsOf(slots: Slot[]): Row[] {
  return slots.map((slot) => ({
    key: slot.id,
    id: slot.id,
    label: slot.label,
    on: slot.on ?? "",
    places: slot.places,
  }));
}

/** `datetime-local` wants local time without a zone; the API wants an instant. */
function toLocalInput(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function SignupSheetEditor({ sheet, householdAddress }: { sheet: Sheet; householdAddress: string | null }) {
  const router = useRouter();
  const meals = sheet.kind === "MEAL_TRAIN";
  const [title, setTitle] = useState(sheet.title);
  const [description, setDescription] = useState(sheet.description ?? "");
  const [delivery, setDelivery] = useState(sheet.deliveryDetails ?? "");
  const [dietary, setDietary] = useState(sheet.dietaryNotes ?? "");
  const [closesAt, setClosesAt] = useState(toLocalInput(sheet.closesAt));
  const [rows, setRows] = useState<Row[]>(rowsOf(sheet.slots));
  const [announce, setAnnounce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  // The meal train generator.
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [weekdays, setWeekdays] = useState<number[]>([1, 3, 5]);
  const [mealLabel, setMealLabel] = useState("Dinner");

  function update(key: string, change: Partial<Row>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)));
  }

  function addRow() {
    setRows((current) => [
      ...current,
      { key: `new-${Date.now()}-${current.length}`, label: "", on: "", places: meals ? 1 : 2 },
    ]);
  }

  function generate() {
    const result = mealTrainSlots(from, to, weekdays, mealLabel.trim() || "A meal");
    if (!result.ok) {
      setMessage({ tone: "error", text: result.message });
      return;
    }
    const existing = new Set(rows.map((row) => `${row.on}|${row.label}`));
    const added = result.slots
      .filter((slot) => !existing.has(`${slot.on}|${slot.label}`))
      .map((slot, index) => ({
        key: `gen-${Date.now()}-${index}`,
        label: slot.label,
        on: slot.on ?? "",
        places: slot.places,
      }));
    setRows((current) => [...current, ...added].sort((a, b) => a.on.localeCompare(b.on)));
    setMessage({ tone: "ok", text: `Added ${added.length} ${added.length === 1 ? "day" : "days"}. Save to keep them.` });
  }

  async function save(publish?: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/signups/${sheet.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          deliveryDetails: meals ? delivery : undefined,
          dietaryNotes: meals ? dietary : undefined,
          closesAt: closesAt ? new Date(closesAt).toISOString() : null,
          slots: rows.map((row) => ({ id: row.id, label: row.label, on: row.on || null, places: row.places })),
          ...(publish !== undefined ? { published: publish, announce: publish && announce } : {}),
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        const first = body.details?.problems?.[0];
        const where = first && first.index >= 0 ? ` (slot ${first.index + 1})` : "";
        throw new Error(`${body.error ?? "Couldn't save that."}${where}`);
      }
      setRows(rowsOf(body.sheet.slots));
      setMessage({ tone: "ok", text: publish === true ? "Published." : publish === false ? "Taken down." : "Saved." });
      router.refresh();
    } catch (thrown) {
      setMessage({ tone: "error", text: thrown instanceof Error ? thrown.message : "Couldn't save that." });
    } finally {
      setBusy(false);
    }
  }

  async function takeOff(entry: Entry) {
    if (!confirm(`Take ${entry.name} off? They'll be told.`)) return;
    const response = await fetch(`/api/admin/signups/${sheet.id}/entries/${entry.id}`, { method: "DELETE" });
    if (response.ok) router.refresh();
    else setMessage({ tone: "error", text: (await response.json().catch(() => ({}))).error ?? "Couldn't do that." });
  }

  async function remove() {
    if (!confirm("Delete this sheet and every name on it? Nobody is told.")) return;
    const response = await fetch(`/api/admin/signups/${sheet.id}`, { method: "DELETE" });
    if (response.ok) router.push("/admin/signups");
  }

  const input = "mt-1 w-full rounded-md border border-sep px-3 py-2 text-sm";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">{sheet.title}</h1>
          <p className="text-sm text-sec">
            {meals ? "Meal train" : "Sign-up sheet"}
            {sheet.household && ` for ${sheet.household.name}`}
            {" · "}
            {sheet.published ? (
              <a href={`/signups/${sheet.slug}`} className="text-accent hover:underline">
                published at /signups/{sheet.slug}
              </a>
            ) : (
              "draft"
            )}
          </p>
          {sheet.followUp && <p className="text-xs text-ter">Started from the follow-up “{sheet.followUp.title}”.</p>}
        </div>
        <button type="button" onClick={remove} className="text-sm text-red-600 hover:underline">
          Delete
        </button>
      </div>

      <section className="space-y-3 rounded-lg border border-sep p-4">
        <label className="block text-sm">
          <span className="text-sec">Title</span>
          <input value={title} onChange={(event) => setTitle(event.target.value)} className={input} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">What it&apos;s for (everybody who can see the sheet reads this)</span>
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={3} className={input} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">Stop sign-ups at (optional)</span>
          <input
            type="datetime-local"
            value={closesAt}
            onChange={(event) => setClosesAt(event.target.value)}
            className="mt-1 block rounded-md border border-sep px-3 py-2 text-sm"
          />
        </label>
      </section>

      {meals && (
        <section className="space-y-3 rounded-lg border border-sep p-4">
          <div>
            <h2 className="text-sm font-semibold text-ink">Where to take it, and what they eat</h2>
            <p className="text-xs text-sec">
              Shown only to the family, to you, and to people with a place, until a week after the last day. Check
              with the family before putting their address here.
            </p>
          </div>
          <label className="block text-sm">
            <span className="text-sec">Delivery details</span>
            <textarea
              value={delivery}
              onChange={(event) => setDelivery(event.target.value)}
              rows={3}
              placeholder="12 Mill Lane. Drop off 5–6pm; leave it in the cool box by the door if nobody answers."
              className={input}
            />
          </label>
          {householdAddress && !delivery.includes(householdAddress) && (
            <button
              type="button"
              onClick={() => setDelivery((current) => (current ? `${householdAddress}\n${current}` : householdAddress))}
              className="text-sm text-accent hover:underline"
            >
              Use the address on the household record
            </button>
          )}
          <label className="block text-sm">
            <span className="text-sec">Food</span>
            <textarea
              value={dietary}
              onChange={(event) => setDietary(event.target.value)}
              rows={2}
              placeholder="Four eating, two small. No nuts. They love anything with rice."
              className={input}
            />
          </label>
        </section>
      )}

      <section className="space-y-3 rounded-lg border border-sep p-4">
        <h2 className="text-sm font-semibold text-ink">Slots</h2>

        {meals && (
          <div className="flex flex-wrap items-end gap-2 rounded-md bg-chip p-3 text-sm">
            <label>
              <span className="block text-xs text-sec">From</span>
              <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="rounded-md border border-sep px-2 py-1" />
            </label>
            <label>
              <span className="block text-xs text-sec">To</span>
              <input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="rounded-md border border-sep px-2 py-1" />
            </label>
            <fieldset className="flex gap-1">
              <legend className="mb-1 block text-xs text-sec">On</legend>
              {WEEKDAYS.map((name, day) => (
                <label key={name} className="flex items-center gap-0.5 text-xs">
                  <input
                    type="checkbox"
                    checked={weekdays.includes(day)}
                    onChange={(event) =>
                      setWeekdays((current) =>
                        event.target.checked ? [...current, day] : current.filter((value) => value !== day),
                      )
                    }
                  />
                  {name}
                </label>
              ))}
            </fieldset>
            <label>
              <span className="block text-xs text-sec">Called</span>
              <input value={mealLabel} onChange={(event) => setMealLabel(event.target.value)} className="w-28 rounded-md border border-sep px-2 py-1" />
            </label>
            <button type="button" onClick={generate} className="rounded-md border border-sep px-3 py-1 hover:bg-hover">
              Add these days
            </button>
          </div>
        )}

        {rows.length === 0 ? (
          <p className="text-sm text-sec">No slots yet.</p>
        ) : (
          <ul className="space-y-3">
            {rows.map((row) => {
              // Counted from the saved sheet rather than kept in the row, so taking
              // somebody off (which refreshes the page) frees the slot here too.
              const saved = sheet.slots.find((slot) => slot.id === row.id);
              const people = saved?.entries.length ?? 0;
              return (
                <li key={row.key} className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={row.label}
                      maxLength={MAX_LABEL}
                      onChange={(event) => update(row.key, { label: event.target.value })}
                      placeholder={meals ? "Dinner" : "Set up chairs 9–10am"}
                      aria-label="What the slot is for"
                      className="min-w-48 flex-1 rounded-md border border-sep px-2 py-1 text-sm"
                    />
                    <input
                      type="date"
                      value={row.on}
                      onChange={(event) => update(row.key, { on: event.target.value })}
                      aria-label="Day"
                      className="rounded-md border border-sep px-2 py-1 text-sm"
                    />
                    <label className="flex items-center gap-1 text-xs text-sec">
                      <input
                        type="number"
                        min={Math.max(1, people)}
                        value={row.places}
                        onChange={(event) => update(row.key, { places: Number(event.target.value) })}
                        className="w-16 rounded-md border border-sep px-2 py-1 text-sm"
                      />
                      places
                    </label>
                    {people > 0 ? (
                      <span className="text-xs text-ter">{placesLine(people, row.places)}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setRows((current) => current.filter((other) => other.key !== row.key))}
                        className="text-xs text-sec hover:text-red-600"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {saved && saved.entries.length > 0 && (
                    <ul className="ml-2 space-y-0.5 text-sm">
                      {saved.entries.map((entry) => (
                        <li key={entry.id} className="text-sec">
                          {entry.name} <span className="text-xs text-ter">{entry.email}</span>
                          {entry.note && <span className="text-ter"> — {entry.note}</span>}
                          <button type="button" onClick={() => void takeOff(entry)} className="ml-2 text-xs text-sec hover:text-red-600">
                            Take off
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <button type="button" onClick={addRow} className="text-sm text-accent hover:underline">
          + Add a slot
        </button>
        {rows.some((row) => row.on) && (
          <p className="text-xs text-ter">
            Everyone with a place on a day is reminded the afternoon before. The sheet closes by itself after{" "}
            {dayLabel(rows.map((row) => row.on).filter(Boolean).sort().at(-1)!)}.
          </p>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy} onClick={() => void save()} className="rounded-md border border-sep px-4 py-2 text-sm hover:bg-hover disabled:opacity-60">
          Save
        </button>
        {sheet.published ? (
          <button type="button" disabled={busy} onClick={() => void save(false)} className="text-sm text-sec hover:text-ink disabled:opacity-60">
            Take down
          </button>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => void save(true)} className="btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60">
              Save and publish
            </button>
            <label className="flex items-center gap-1 text-sm text-sec">
              <input type="checkbox" checked={announce} onChange={(event) => setAnnounce(event.target.checked)} />
              Tell every member it&apos;s up
            </label>
          </>
        )}
        {message && (
          <p className={`text-sm ${message.tone === "ok" ? "text-green-700 dark:text-green-400" : "text-red-600"}`}>{message.text}</p>
        )}
      </div>
    </div>
  );
}
