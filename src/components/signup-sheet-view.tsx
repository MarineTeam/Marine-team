"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { dayLabel, MAX_NOTE, placesLine } from "@/lib/signups";

type Slot = {
  id: string;
  label: string;
  on: string | null;
  places: number;
  taken: number;
  people: { name: string; note: string | null; you: boolean }[];
  mine: { note: string | null } | null;
  canTake: boolean;
  canLeave: boolean;
};

/**
 * The slots, grouped by day, with a place to put your name down. What people
 * said they'd bring is shown to everybody, so the fourth person can see there
 * are already three lasagnes.
 */
export function SignupSheetView({
  slug,
  kind,
  slots,
}: {
  slug: string;
  kind: "SHEET" | "MEAL_TRAIN";
  slots: Slot[];
}) {
  const days: { on: string | null; slots: Slot[] }[] = [];
  for (const slot of slots) {
    const last = days[days.length - 1];
    if (last && last.on === slot.on) last.slots.push(slot);
    else days.push({ on: slot.on, slots: [slot] });
  }

  return (
    <div className="space-y-6">
      {days.map((day) => (
        <section key={day.on ?? "undated"} className="space-y-2">
          {day.on && (
            <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">{dayLabel(day.on)}</h2>
          )}
          <ul className="divide-y divide-sep rounded-lg border border-sep">
            {day.slots.map((slot) => (
              <SlotRow key={slot.id} slug={slug} slot={slot} askWhat={kind === "MEAL_TRAIN"} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function SlotRow({ slug, slot, askWhat }: { slug: string; slot: Slot; askWhat: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(slot.mine?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(method: "POST" | "DELETE") {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/signups/${slug}/slots/${slot.id}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "POST" ? JSON.stringify({ note }) : undefined,
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? "That didn't work. Try again.");
      setEditing(false);
      router.refresh();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="space-y-2 px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-ink">{slot.label}</span>
        <span className={`text-xs ${slot.taken >= slot.places ? "text-ter" : "text-sec"}`}>
          {placesLine(slot.taken, slot.places)}
        </span>
      </div>

      {slot.people.length > 0 && (
        <ul className="space-y-0.5 text-sm">
          {slot.people.map((person, index) => (
            <li key={index} className={person.you ? "text-accent" : "text-sec"}>
              {person.you ? "You" : person.name}
              {person.note && <span className="text-ter"> — {person.note}</span>}
            </li>
          ))}
        </ul>
      )}

      {editing ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send("POST");
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={MAX_NOTE}
            placeholder={askWhat ? "What you'll bring (optional)" : "A note (optional)"}
            aria-label={askWhat ? "What you'll bring" : "A note"}
            className="min-w-48 flex-1 rounded-md border border-sep px-3 py-1.5 text-sm"
          />
          <button type="submit" disabled={busy} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60">
            {busy ? "…" : slot.mine ? "Save" : "Put my name down"}
          </button>
          <button type="button" onClick={() => setEditing(false)} className="text-sm text-sec hover:text-ink">
            Cancel
          </button>
        </form>
      ) : (
        <div className="flex flex-wrap gap-3">
          {slot.canTake && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="btn-primary rounded-md px-3 py-1.5 text-sm text-white"
            >
              I&apos;ll do this
            </button>
          )}
          {slot.mine && slot.canLeave && (
            <>
              <button type="button" onClick={() => setEditing(true)} className="text-sm text-accent hover:underline">
                Change note
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void send("DELETE")}
                className="text-sm text-sec hover:text-ink disabled:opacity-60"
              >
                Take my name off
              </button>
            </>
          )}
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </li>
  );
}
