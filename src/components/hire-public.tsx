"use client";

import { useMemo, useState } from "react";
import { addIsoDays, type IsoDate } from "@/lib/dates";
import { formatMoney } from "@/lib/giving";

type Room = { id: string; name: string; capacity: number | null; hourlyRate: number; communityRate: number; deposit: number; blurb: string | null };
type Busy = { id: string; busy: { startsAt: string; endsAt: string }[] }[];

const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";
const money = (pence: number) => formatMoney(pence, "GBP", "en-GB");
const DAY_FROM = 8;
const DAY_TO = 23;
const clock = (at: Date) => at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** Local midnight for an ISO day, in the browser's own zone. */
const localDay = (iso: IsoDate) => {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
};

export function HirePublic({ rooms, initialFrom, initialBusy, agreement }: { rooms: Room[]; initialFrom: IsoDate; initialBusy: Busy; agreement: string }) {
  const [from, setFrom] = useState(initialFrom);
  const [busy, setBusy] = useState(initialBusy);
  const [roomId, setRoomId] = useState(rooms[0].id);
  const [loading, setLoading] = useState(false);
  const room = rooms.find((option) => option.id === roomId)!;

  async function week(offset: number) {
    const next = addIsoDays(from, offset * 7);
    setLoading(true);
    const response = await fetch(`/api/hire?from=${next}`);
    setLoading(false);
    if (!response.ok) return;
    const json = await response.json();
    setFrom(json.from);
    setBusy(json.busy);
  }

  const days = useMemo(() => {
    const spans = (busy.find((entry) => entry.id === roomId)?.busy ?? []).map((span) => ({ startsAt: new Date(span.startsAt), endsAt: new Date(span.endsAt) }));
    return Array.from({ length: 7 }, (_, index) => {
      const iso = addIsoDays(from, index);
      const midnight = localDay(iso);
      const open = new Date(midnight.getTime() + DAY_FROM * 3_600_000);
      const close = new Date(midnight.getTime() + DAY_TO * 3_600_000);
      const taken = spans
        .filter((span) => span.startsAt < close && span.endsAt > open)
        .map((span) => ({ startsAt: span.startsAt < open ? open : span.startsAt, endsAt: span.endsAt > close ? close : span.endsAt }));
      return { iso, midnight, open, close, taken };
    });
  }, [busy, from, roomId]);

  const span = (DAY_TO - DAY_FROM) * 3_600_000;

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-2">
        {rooms.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setRoomId(option.id)}
            aria-pressed={option.id === roomId}
            className={`rounded-lg border p-4 text-left ${option.id === roomId ? "border-accent bg-chip" : "border-sep hover:bg-hover"}`}
          >
            <span className="block text-sm font-semibold text-ink">
              {option.name}
              {option.capacity ? <span className="font-normal text-sec"> · up to {option.capacity}</span> : null}
            </span>
            {option.blurb && <span className="mt-0.5 block text-xs text-sec">{option.blurb}</span>}
            <span className="mt-2 block text-sm text-ink">
              {money(option.hourlyRate)} an hour
              {option.communityRate < option.hourlyRate && <span className="text-sec"> · {money(option.communityRate)} for charities and community groups</span>}
            </span>
            {option.deposit > 0 && <span className="block text-xs text-sec">Deposit {money(option.deposit)}, returned after</span>}
          </button>
        ))}
      </div>

      <section className="space-y-3" aria-labelledby="when-free">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="when-free" className="text-sm font-semibold text-ink">
            When {room.name} is free
          </h2>
          <div className="flex items-center gap-2 text-sm">
            <button type="button" onClick={() => week(-1)} disabled={loading || from <= initialFrom} className="rounded-md border border-sep px-2 py-1 text-ink hover:bg-hover disabled:opacity-60">
              ← Earlier
            </button>
            <button type="button" onClick={() => week(1)} disabled={loading} className="rounded-md border border-sep px-2 py-1 text-ink hover:bg-hover disabled:opacity-60">
              Later →
            </button>
          </div>
        </div>
        <ul className="space-y-1.5">
          {days.map((day) => (
            <li key={day.iso} className="grid grid-cols-[6.5rem_1fr] items-center gap-3 text-sm">
              <span className="text-sec">{day.midnight.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</span>
              <div>
                <div className="relative h-5 overflow-hidden rounded bg-emerald-500/15" aria-hidden="true">
                  {day.taken.map((taken) => (
                    <span
                      key={taken.startsAt.toISOString()}
                      className="absolute inset-y-0 rounded bg-zinc-400/70 dark:bg-zinc-500/70"
                      style={{
                        left: `${((taken.startsAt.getTime() - day.open.getTime()) / span) * 100}%`,
                        width: `${((taken.endsAt.getTime() - taken.startsAt.getTime()) / span) * 100}%`,
                      }}
                    />
                  ))}
                </div>
                <span className="sr-only">
                  {day.taken.length === 0 ? "Free all day" : `Taken ${day.taken.map((taken) => `${clock(taken.startsAt)} to ${clock(taken.endsAt)}`).join(", ")}`}
                </span>
              </div>
            </li>
          ))}
        </ul>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-sec" aria-hidden="true">
          <span>
            {String(DAY_FROM).padStart(2, "0")}:00 to {DAY_TO}:00
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block size-3 rounded bg-emerald-500/15" /> free
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block size-3 rounded bg-zinc-400/70" /> taken
          </span>
        </p>
        <TakenList days={days} />
      </section>

      <EnquiryForm rooms={rooms} roomId={roomId} setRoomId={setRoomId} agreement={agreement} />
    </div>
  );
}

function TakenList({ days }: { days: { iso: string; midnight: Date; taken: { startsAt: Date; endsAt: Date }[] }[] }) {
  const any = days.some((day) => day.taken.length > 0);
  if (!any) return <p className="text-sm text-sec">Free all week.</p>;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-sec">The times, written out</summary>
      <ul className="mt-2 space-y-0.5 text-ink">
        {days
          .filter((day) => day.taken.length > 0)
          .map((day) => (
            <li key={day.iso}>
              {day.midnight.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}: taken{" "}
              {day.taken.map((taken) => `${clock(taken.startsAt)}–${clock(taken.endsAt)}`).join(", ")}
            </li>
          ))}
      </ul>
    </details>
  );
}

function EnquiryForm({ rooms, roomId, setRoomId, agreement }: { rooms: Room[]; roomId: string; setRoomId: (id: string) => void; agreement: string }) {
  const blank = {
    organisation: "",
    contactName: "",
    contactEmail: "",
    contactPhone: "",
    purpose: "",
    expected: "",
    message: "",
    date: "",
    start: "19:00",
    end: "21:00",
    weekly: false,
    weeks: "10",
    claimsCommunity: false,
    agreed: false,
    website: "",
  };
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const set = (patch: Partial<typeof blank>) => setForm((current) => ({ ...current, ...patch }));

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const response = await fetch("/api/hire", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resourceId: roomId,
        organisation: form.organisation,
        contactName: form.contactName,
        contactEmail: form.contactEmail,
        contactPhone: form.contactPhone,
        claimsCommunity: form.claimsCommunity,
        purpose: form.purpose,
        expected: form.expected ? Number(form.expected) : null,
        message: form.message,
        ask: { date: form.date, start: form.start, end: form.end, weeks: form.weekly ? Number(form.weeks) : 1 },
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        agreed: form.agreed,
        website: form.website,
      }),
    });
    const json = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(json.error === "Invalid request" ? "Something in the form isn't right — check the email address and the times." : (json.error ?? "That didn't send. Try again."));
      return;
    }
    setSent(true);
    setForm(blank);
  }

  if (sent) {
    return (
      <p role="status" className="rounded-lg border border-sep bg-chip px-4 py-3 text-sm text-ink">
        Thank you — we&apos;ve got your enquiry. It isn&apos;t a booking yet: we&apos;ll check the dates and be in touch to confirm, with the price.{" "}
        <button type="button" onClick={() => setSent(false)} className="text-accent hover:underline">
          Ask about something else
        </button>
      </p>
    );
  }

  return (
    <form onSubmit={send} className="space-y-4 rounded-lg border border-sep p-4">
      <h2 className="text-sm font-semibold text-ink">Ask about hiring</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="text-sec">Room</span>
          <select value={roomId} onChange={(event) => setRoomId(event.target.value)} className={field}>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-sec">Group or organisation</span>
          <input required value={form.organisation} onChange={(event) => set({ organisation: event.target.value })} placeholder="Or your own name, for a party" className={field} />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="text-sec">What it&apos;s for</span>
          <input required value={form.purpose} onChange={(event) => set({ purpose: event.target.value })} placeholder="Weekly yoga class" className={field} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">Date</span>
          <input type="date" required value={form.date} onChange={(event) => set({ date: event.target.value })} className={field} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">
            <span className="text-sec">From</span>
            <input type="time" required value={form.start} onChange={(event) => set({ start: event.target.value })} className={field} />
          </label>
          <label className="block text-sm">
            <span className="text-sec">Until</span>
            <input type="time" required value={form.end} onChange={(event) => set({ end: event.target.value })} className={field} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm sm:col-span-2">
          <label className="flex items-center gap-2 text-ink">
            <input type="checkbox" checked={form.weekly} onChange={(event) => set({ weekly: event.target.checked })} className="size-4" />
            Every week, for
          </label>
          <input
            type="number"
            min={2}
            max={52}
            value={form.weeks}
            onChange={(event) => set({ weeks: event.target.value })}
            disabled={!form.weekly}
            aria-label="How many weeks"
            className="w-20 rounded-md border border-sep bg-transparent px-2 py-1 text-sm disabled:opacity-50"
          />
          <span className="text-ink">weeks</span>
        </div>
        <label className="block text-sm">
          <span className="text-sec">How many people (roughly)</span>
          <input type="number" min={1} value={form.expected} onChange={(event) => set({ expected: event.target.value })} className={field} />
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink">
          <input type="checkbox" checked={form.claimsCommunity} onChange={(event) => set({ claimsCommunity: event.target.checked })} className="size-4" />
          We&apos;re a charity or community group
        </label>
        <label className="block text-sm">
          <span className="text-sec">Your name</span>
          <input required value={form.contactName} onChange={(event) => set({ contactName: event.target.value })} className={field} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">Phone (optional)</span>
          <input type="tel" value={form.contactPhone} onChange={(event) => set({ contactPhone: event.target.value })} className={field} />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="text-sec">Email</span>
          <input type="email" required value={form.contactEmail} onChange={(event) => set({ contactEmail: event.target.value })} className={field} />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="text-sec">Anything else</span>
          <textarea value={form.message} onChange={(event) => set({ message: event.target.value })} rows={3} placeholder="Using the kitchen, setting up early…" className={field} />
        </label>
      </div>
      {agreement.trim() && (
        <details className="rounded-md bg-chip px-3 py-2 text-sm">
          <summary className="cursor-pointer font-medium text-ink">The hire agreement</summary>
          <p className="mt-2 whitespace-pre-line text-ink">{agreement}</p>
        </details>
      )}
      <label className="flex items-start gap-2 text-sm text-ink">
        <input type="checkbox" required checked={form.agreed} onChange={(event) => set({ agreed: event.target.checked })} className="mt-0.5 size-4" />
        I&apos;ve read the hire agreement and will keep to it
      </label>
      <label className="hidden" aria-hidden="true">
        Website
        <input tabIndex={-1} autoComplete="off" value={form.website} onChange={(event) => set({ website: event.target.value })} />
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={busy} className="btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60">
        Send
      </button>
    </form>
  );
}
