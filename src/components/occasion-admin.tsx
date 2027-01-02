"use client";

import Link from "next/link";
import { useState } from "react";
import { RegisterEntryForm } from "@/components/register-entry-form";
import { formatIsoDate } from "@/lib/dates";
import { formatPounds, KIND_LABELS, METHOD_LABELS, parsePounds, REGISTER_NAMES, STATUS_LABELS, whenLine, type OccasionStatus } from "@/lib/occasions";
import type { occasionDetail } from "@/lib/occasions-query";

type Occasion = Awaited<ReturnType<typeof occasionDetail>>;

const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";
const small = "rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-60";
const card = "space-y-3 rounded-lg border border-sep p-4";

/** An ISO instant as the value a datetime-local input wants, in the browser's own time. */
function localInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
const toIso = (local: string) => (local ? new Date(local).toISOString() : null);
const today = () => new Date().toISOString().slice(0, 10);

/** One request: what they asked, the booking, where it's got to, preparation, fees and the register. */
export function OccasionAdmin({ initial }: { initial: Occasion }) {
  const [occasion, setOccasion] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  async function send(path: string, method: string, payload?: unknown, done?: string) {
    setBusy(true);
    setError(null);
    setSaved(null);
    const response = await fetch(`/api/admin/occasions/${occasion.id}${path}`, {
      method,
      headers: payload ? { "Content-Type": "application/json" } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const json = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(json.error === "Invalid request" ? "Something in the form isn't right." : (json.error ?? "That didn't save."));
      return false;
    }
    setOccasion(json);
    if (done) setSaved(done);
    return true;
  }

  const closed = occasion.status === "DECLINED" || occasion.status === "WITHDRAWN";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight text-ink">
          {occasion.names}
          <span className="rounded bg-chip px-2 py-0.5 text-sm font-medium text-ink">{KIND_LABELS[occasion.kind]}</span>
          <span className="rounded bg-accent px-2 py-0.5 text-sm font-medium text-white">{STATUS_LABELS[occasion.status]}</span>
        </h1>
        <p className="text-sm text-sec">
          Asked {new Date(occasion.askedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} by {occasion.contactName}
          {occasion.hasAccount ? " (has an account, and can follow it at /occasions)" : ""}
        </p>
      </div>

      {(occasion.message || occasion.preferredDates) && (
        <section className="rounded-lg bg-chip px-4 py-3 text-sm">
          <p className="text-xs font-semibold text-sec">What they said</p>
          {occasion.preferredDates && <p className="text-ink">Dates: {occasion.preferredDates}</p>}
          {occasion.message && <p className="mt-1 whitespace-pre-line text-ink">{occasion.message}</p>}
        </section>
      )}

      {!closed && <Details occasion={occasion} busy={busy} send={send} />}
      <Status occasion={occasion} busy={busy} send={send} />
      {!closed && <Sessions occasion={occasion} busy={busy} send={send} />}
      <Fees occasion={occasion} busy={busy} send={send} />
      {occasion.status === "DONE" && <Register occasion={occasion} onMade={() => send("", "GET")} />}

      {saved && (
        <p role="status" className="text-sm text-sec">
          {saved}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

type Send = (path: string, method: string, payload?: unknown, done?: string) => Promise<boolean>;

function Details({ occasion, busy, send }: { occasion: Occasion; busy: boolean; send: Send }) {
  const minutes = occasion.startsAt && occasion.endsAt ? Math.round((Date.parse(occasion.endsAt) - Date.parse(occasion.startsAt)) / 60_000) : 60;
  const [form, setForm] = useState({
    names: occasion.names,
    contactName: occasion.contactName,
    contactEmail: occasion.contactEmail,
    contactPhone: occasion.contactPhone ?? "",
    preferredDates: occasion.preferredDates ?? "",
    notes: occasion.notes ?? "",
    place: occasion.place ?? "",
    startsAt: localInput(occasion.startsAt),
    durationMinutes: minutes,
    ministerId: occasion.ministerId ?? "",
    roomId: occasion.room?.id ?? "",
  });
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        await send(
          "",
          "PATCH",
          { action: "update", ...form, startsAt: toIso(form.startsAt), ministerId: form.ministerId || null, roomId: form.roomId || null },
          form.roomId ? "Saved. The room is held." : "Saved.",
        );
      }}
      className={card}
    >
      <h2 className="text-sm font-semibold text-ink">Details and booking</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm sm:col-span-2">
          <span className="text-sec">Who it&apos;s for</span>
          <input required value={form.names} onChange={(event) => set({ names: event.target.value })} className={field} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">Contact</span>
          <input required value={form.contactName} onChange={(event) => set({ contactName: event.target.value })} className={field} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">Phone</span>
          <input value={form.contactPhone} onChange={(event) => set({ contactPhone: event.target.value })} className={field} />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="text-sec">Email</span>
          <input type="email" required value={form.contactEmail} onChange={(event) => set({ contactEmail: event.target.value })} className={field} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">Date and time</span>
          <input type="datetime-local" value={form.startsAt} onChange={(event) => set({ startsAt: event.target.value })} className={field} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">How long</span>
          <select value={form.durationMinutes} onChange={(event) => set({ durationMinutes: Number(event.target.value) })} className={field}>
            {[30, 45, 60, 90, 120, 180].map((value) => (
              <option key={value} value={value}>
                {value < 60 ? `${value} minutes` : `${value / 60} hour${value === 60 ? "" : "s"}`}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-sec">Minister</span>
          <select value={form.ministerId} onChange={(event) => set({ ministerId: event.target.value })} className={field}>
            <option value="">Not yet</option>
            {occasion.options.ministers.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
        {occasion.options.rooms.length > 0 ? (
          <label className="block text-sm">
            <span className="text-sec">Hold a room</span>
            <select value={form.roomId} onChange={(event) => set({ roomId: event.target.value })} className={field}>
              <option value="">None</option>
              {occasion.options.rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span />
        )}
        <label className="block text-sm sm:col-span-2">
          <span className="text-sec">Where</span>
          <input value={form.place} onChange={(event) => set({ place: event.target.value })} placeholder="St Mary's, or the crematorium then the churchyard" className={field} />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="text-sec">What they&apos;ve suggested for dates</span>
          <input value={form.preferredDates} onChange={(event) => set({ preferredDates: event.target.value })} className={field} />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="text-sec">Notes</span>
          <textarea value={form.notes} onChange={(event) => set({ notes: event.target.value })} rows={3} className={field} />
          <span className="mt-1 block text-xs text-ter">For whoever arranges it. Never shown to them.</span>
        </label>
      </div>
      <button type="submit" disabled={busy} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60">
        Save
      </button>
    </form>
  );
}

function Status({ occasion, busy, send }: { occasion: Occasion; busy: boolean; send: Send }) {
  const [reason, setReason] = useState("");
  const [tell, setTell] = useState(true);
  const move = (to: OccasionStatus, done: string) => send("", "PATCH", { action: "move", to, reason, tell }, done);

  return (
    <section className={card}>
      <h2 className="text-sm font-semibold text-ink">Where it&apos;s got to</h2>
      {occasion.startsAt && (
        <p className="text-sm text-ink">
          {whenLine(new Date(occasion.startsAt))}
          {occasion.place ? ` · ${occasion.place}` : ""}
          {occasion.minister ? ` · ${occasion.minister}` : ""}
          {occasion.room ? ` · ${occasion.room.name} held` : ""}
        </p>
      )}
      {occasion.closedReason && <p className="text-sm text-sec">Why: {occasion.closedReason}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {occasion.status === "ENQUIRY" && (
          <>
            <button type="button" disabled={busy} onClick={() => move("BOOKED", "Booked.")} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60">
              Book it
            </button>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={tell} onChange={(event) => setTell(event.target.checked)} className="size-4" />
              Tell them by email
            </label>
          </>
        )}
        {occasion.status === "BOOKED" && (
          <>
            <button type="button" disabled={busy} onClick={() => move("DONE", "Marked done. Now enter it in the register.")} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60">
              It&apos;s happened
            </button>
            <button type="button" disabled={busy} onClick={() => move("ENQUIRY", "Back to an enquiry.")} className={small}>
              Back to an enquiry
            </button>
          </>
        )}
        {occasion.status === "DONE" && !occasion.entry && (
          <button type="button" disabled={busy} onClick={() => move("BOOKED", "Back to booked.")} className={small}>
            Not done after all
          </button>
        )}
        {(occasion.status === "DECLINED" || occasion.status === "WITHDRAWN") && (
          <button type="button" disabled={busy} onClick={() => move("ENQUIRY", "Opened again.")} className={small}>
            Open it again
          </button>
        )}
      </div>
      {(occasion.status === "ENQUIRY" || occasion.status === "BOOKED") && (
        <details className="text-sm">
          <summary className="cursor-pointer text-sec">Decline, or they&apos;ve withdrawn</summary>
          <div className="mt-2 space-y-2">
            <input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why, for the record" aria-label="Why" className={field} />
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => move("WITHDRAWN", "Marked withdrawn. Any room held is free again.")} className={small}>
                They&apos;ve withdrawn
              </button>
              <button type="button" disabled={busy} onClick={() => move("DECLINED", "Declined. Any room held is free again.")} className={small}>
                Decline
              </button>
            </div>
          </div>
        </details>
      )}
    </section>
  );
}

function Sessions({ occasion, busy, send }: { occasion: Occasion; busy: boolean; send: Send }) {
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  return (
    <section className={card}>
      <h2 className="text-sm font-semibold text-ink">Preparation</h2>
      {occasion.sessions.length === 0 && <p className="text-sm text-sec">Nothing arranged yet.</p>}
      <ul className="space-y-1">
        {occasion.sessions.map((session) => (
          <li key={session.id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={session.done}
              onChange={(event) => send(`/sessions/${session.id}`, "PATCH", { done: event.target.checked })}
              aria-label={`${session.title} done`}
              className="size-4"
            />
            <span className={session.done ? "text-sec line-through" : "text-ink"}>
              {session.title} — {whenLine(new Date(session.startsAt))}
            </span>
            <button type="button" onClick={() => send(`/sessions/${session.id}`, "DELETE")} className="ml-auto text-xs text-sec hover:text-red-600">
              Remove
            </button>
          </li>
        ))}
      </ul>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (await send("/sessions", "POST", { title, startsAt: toIso(startsAt) })) {
            setTitle("");
            setStartsAt("");
          }
        }}
        className="flex flex-wrap items-end gap-2"
      >
        <label className="block min-w-48 flex-1 text-sm">
          <span className="text-sec">Session</span>
          <input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Baptism visit at home" className={field} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">When</span>
          <input type="datetime-local" required value={startsAt} onChange={(event) => setStartsAt(event.target.value)} className={field} />
        </label>
        <button type="submit" disabled={busy} className={small}>
          Add
        </button>
      </form>
      <p className="text-xs text-ter">They see these at /occasions if they have an account.</p>
    </section>
  );
}

function Fees({ occasion, busy, send }: { occasion: Occasion; busy: boolean; send: Send }) {
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [paying, setPaying] = useState<string | null>(null);
  const [payment, setPayment] = useState({ paidOn: today(), method: "BANK_TRANSFER", fundId: "" });
  const pounds = parsePounds(amount);

  return (
    <section className={card}>
      <h2 className="text-sm font-semibold text-ink">Fees</h2>
      {occasion.fees.length === 0 ? (
        <p className="text-sm text-sec">No fees.</p>
      ) : (
        <ul className="space-y-2">
          {occasion.fees.map((fee) => (
            <li key={fee.id} className="text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-ink">
                  {fee.description}: {formatPounds(fee.amount)}
                </span>
                {fee.paidOn ? (
                  <span className="text-xs text-sec">
                    paid {formatIsoDate(fee.paidOn, { weekday: false, year: true })}
                    {fee.method ? ` · ${METHOD_LABELS[fee.method]}` : ""}
                    {fee.fund ? ` · ${fee.fund}` : ""}
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-amber-600">to pay</span>
                )}
                <span className="ml-auto flex gap-2">
                  {fee.paidOn ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => window.confirm("Mark it unpaid? It comes out of the accounts, and the audit log records it.") && send(`/fees/${fee.id}`, "PATCH", { paid: false })}
                      className="text-xs text-sec hover:text-ink"
                    >
                      Mark unpaid
                    </button>
                  ) : (
                    <>
                      <button type="button" onClick={() => setPaying(paying === fee.id ? null : fee.id)} className="text-xs text-accent hover:underline">
                        Paid
                      </button>
                      <button type="button" disabled={busy} onClick={() => send(`/fees/${fee.id}`, "DELETE")} className="text-xs text-sec hover:text-red-600">
                        Remove
                      </button>
                    </>
                  )}
                </span>
              </div>
              {paying === fee.id && (
                <form
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (await send(`/fees/${fee.id}`, "PATCH", { paid: true, ...payment, fundId: payment.fundId || null }, "Recorded. It's in the accounts.")) setPaying(null);
                  }}
                  className="mt-2 flex flex-wrap items-end gap-2 rounded-md bg-chip p-3"
                >
                  <label className="block text-sm">
                    <span className="text-sec">On</span>
                    <input type="date" required max={today()} value={payment.paidOn} onChange={(event) => setPayment({ ...payment, paidOn: event.target.value })} className={field} />
                  </label>
                  <label className="block text-sm">
                    <span className="text-sec">How</span>
                    <select value={payment.method} onChange={(event) => setPayment({ ...payment, method: event.target.value })} className={field}>
                      {Object.entries(METHOD_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm">
                    <span className="text-sec">Into</span>
                    <select value={payment.fundId} onChange={(event) => setPayment({ ...payment, fundId: event.target.value })} className={field}>
                      <option value="">General (unrestricted)</option>
                      {occasion.options.funds.map((fund) => (
                        <option key={fund.id} value={fund.id}>
                          {fund.name}
                          {fund.restricted ? " (restricted)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="submit" disabled={busy} className={small}>
                    Record payment
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {occasion.fees.length > 0 && (
        <p className="text-sm text-sec">
          {formatPounds(occasion.totals.paid)} of {formatPounds(occasion.totals.total)} paid
          {occasion.totals.owed > 0 ? ` · ${formatPounds(occasion.totals.owed)} to pay` : ""}
        </p>
      )}
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (pounds === null) return;
          if (await send("/fees", "POST", { description, amount: pounds, fundId: null })) {
            setDescription("");
            setAmount("");
          }
        }}
        className="flex flex-wrap items-end gap-2"
      >
        <label className="block min-w-48 flex-1 text-sm">
          <span className="text-sec">Fee</span>
          <input required value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Organist" className={field} />
        </label>
        <label className="block w-28 text-sm">
          <span className="text-sec">£</span>
          <input required inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="80.00" className={field} />
        </label>
        <button type="submit" disabled={busy || pounds === null} className={small}>
          Add
        </button>
      </form>
      <p className="text-xs text-ter">Paid fees go in Receipts and payments, on their own line — never as a gift, and never in a giving statement.</p>
    </section>
  );
}

function Register({ occasion, onMade }: { occasion: Occasion; onMade: () => void }) {
  if (occasion.entry) {
    return (
      <section className={card}>
        <h2 className="text-sm font-semibold text-ink">In the register</h2>
        <p className="text-sm text-ink">
          Entry {occasion.entry.number} in the {REGISTER_NAMES[occasion.kind].toLowerCase()}.
        </p>
        <div className="flex gap-2">
          <Link href={`/admin/occasions/certificate/${occasion.entry.id}`} className={small}>
            Certificate
          </Link>
          <Link href={`/admin/occasions/registers?kind=${occasion.kind.toLowerCase()}`} className={small}>
            The register
          </Link>
        </div>
      </section>
    );
  }
  return (
    <section className={card}>
      <h2 className="text-sm font-semibold text-ink">Enter it in the register</h2>
      <RegisterEntryForm kind={occasion.kind} draft={occasion.draftEntry} occasionId={occasion.id} onMade={onMade} />
    </section>
  );
}
