"use client";

import Link from "next/link";
import { useState } from "react";
import { formatIsoDate } from "@/lib/dates";
import { formatMoney, parseMoney } from "@/lib/giving";
import { DEPOSIT_LABELS, STATUS_LABELS, type HireStatus } from "@/lib/hire";
import type { hireDetail } from "@/lib/hire-query";
import { METHOD_LABELS } from "@/lib/occasions";

type Hire = Awaited<ReturnType<typeof hireDetail>>;
type Send = (payload: unknown, done?: string, path?: string, method?: string) => Promise<boolean>;

const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";
const small = "rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-60";
const primary = "btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60";
const card = "space-y-3 rounded-lg border border-sep p-4";
const money = (pence: number) => formatMoney(pence, "GBP", "en-GB");
const pounds = (pence: number) => (pence / 100).toFixed(2);
const today = () => new Date().toISOString().slice(0, 10);
const day = (iso: string) => formatIsoDate(iso, { weekday: false, year: true });

/** One hire: what they asked, the terms, the dates, where it's got to, the money and the hirer. */
export function HireAdmin({ initial }: { initial: Hire }) {
  const [hire, setHire] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const send: Send = async (payload, done, path = "", method = "PATCH") => {
    setBusy(true);
    setError(null);
    setSaved(null);
    const response = await fetch(`/api/admin/hire/${hire.id}${path}`, {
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
    setHire(json);
    if (done) setSaved(done);
    return true;
  };

  const closed = hire.status === "DECLINED" || hire.status === "CANCELLED";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight text-ink">
          {hire.hirer?.name ?? hire.organisation}
          <span className="rounded bg-chip px-2 py-0.5 text-sm font-medium text-ink">{hire.room.name}</span>
          <span className="rounded bg-accent px-2 py-0.5 text-sm font-medium text-white">{STATUS_LABELS[hire.status]}</span>
        </h1>
        <p className="text-sm text-sec">
          Asked {new Date(hire.askedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} by {hire.contactName} ·{" "}
          <a href={`mailto:${hire.contactEmail}`} className="hover:underline">
            {hire.contactEmail}
          </a>
          {hire.contactPhone ? ` · ${hire.contactPhone}` : ""}
        </p>
      </div>

      <section className="rounded-lg bg-chip px-4 py-3 text-sm">
        <p className="text-xs font-semibold text-sec">What they asked</p>
        <p className="text-ink">
          {hire.purpose}
          {hire.expected ? `, about ${hire.expected} people` : ""}
          {hire.claimsCommunity ? ". Says they're a charity or community group." : "."}
        </p>
        {hire.message && <p className="mt-1 whitespace-pre-line text-ink">{hire.message}</p>}
        <p className="mt-1 text-xs text-sec">
          Agreed to the hire agreement {new Date(hire.agreedTermsAt).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}.
        </p>
      </section>

      <Hirer hire={hire} busy={busy} send={send} />
      <Dates hire={hire} busy={busy} send={send} closed={closed} />
      <Terms hire={hire} busy={busy} send={send} />
      <Status hire={hire} busy={busy} send={send} />
      {hire.status === "CONFIRMED" && <Invoice hire={hire} busy={busy} send={send} />}
      {hire.deposit > 0 && <Deposit hire={hire} busy={busy} send={send} />}

      <div className="flex flex-wrap gap-2">
        <Link href={`/admin/hire/${hire.id}/agreement`} className={small}>
          Print the agreement
        </Link>
        {hire.invoice && (
          <Link href={`/admin/hire/${hire.id}/invoice`} className={small}>
            Print the invoice
          </Link>
        )}
      </div>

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

function Hirer({ hire, busy, send }: { hire: Hire; busy: boolean; send: Send }) {
  const [choice, setChoice] = useState("");
  const match = hire.options.hirers.find((hirer) => hirer.contactEmail === hire.contactEmail);
  return (
    <section className={card}>
      <h2 className="text-sm font-semibold text-ink">Hirer</h2>
      {hire.hirer ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
          {hire.hirer.name}
          {hire.hirer.community && <span className="rounded bg-chip px-1.5 py-0.5 text-[11px] font-semibold">Community rate</span>}
          <Link href="/admin/hire/hirers" className="text-xs text-accent hover:underline">
            Regular hirers
          </Link>
          <button type="button" disabled={busy} onClick={() => send({ action: "hirer", hirerId: null })} className="text-xs text-sec hover:text-ink">
            Unlink
          </button>
        </p>
      ) : (
        <div className="space-y-2 text-sm">
          <p className="text-sec">Not yet tied to a regular hirer.{match ? ` ${match.name} has the same email address.` : ""}</p>
          <div className="flex flex-wrap items-end gap-2">
            <button type="button" disabled={busy} onClick={() => send({ action: "hirer", create: true }, "Saved as a regular hirer.")} className={small}>
              Save {hire.organisation} as a regular hirer
            </button>
            {hire.options.hirers.length > 0 && (
              <>
                <select value={choice || match?.id || ""} onChange={(event) => setChoice(event.target.value)} aria-label="Regular hirer" className="rounded-md border border-sep bg-transparent px-2 py-1.5 text-sm">
                  <option value="">Choose a regular hirer…</option>
                  {hire.options.hirers.map((hirer) => (
                    <option key={hirer.id} value={hirer.id}>
                      {hirer.name}
                    </option>
                  ))}
                </select>
                <button type="button" disabled={busy || !(choice || match)} onClick={() => send({ action: "hirer", hirerId: choice || match?.id }, "Linked.")} className={small}>
                  Link
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function Dates({ hire, busy, send, closed }: { hire: Hire; busy: boolean; send: Send; closed: boolean }) {
  const [ask, setAsk] = useState({ date: "", start: "19:00", end: "21:00", weeks: "1" });
  const locked = hire.invoice !== null;
  return (
    <section className={card}>
      <h2 className="text-sm font-semibold text-ink">
        Dates <span className="font-normal text-sec">· {hire.sessions.length} · {hire.duration}</span>
      </h2>
      <ul className="space-y-1 text-sm">
        {hire.sessions.map((session) => (
          <li key={session.id} className="flex flex-wrap items-center gap-2">
            <span className="text-ink">{session.line}</span>
            {session.held && <span className="text-xs text-emerald-700 dark:text-emerald-400">room held</span>}
            {!locked && (
              <button
                type="button"
                disabled={busy}
                onClick={() => send(null, "Date taken off.", `/sessions/${session.id}`, "DELETE")}
                className="ml-auto text-xs text-sec hover:text-red-600"
              >
                Take off
              </button>
            )}
          </li>
        ))}
      </ul>
      {hire.sessions.length === 0 && <p className="text-sm text-sec">No dates.</p>}
      <p className="text-xs text-ter">Times are in {hire.timeZone.replace("_", " ")}, where it was asked from.</p>
      {!locked && !closed && (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const ok = await send(
              { ask: { ...ask, weeks: Number(ask.weeks) }, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
              hire.status === "CONFIRMED" ? "Added, and the room held." : "Added.",
              "/sessions",
              "POST",
            );
            if (ok) setAsk({ ...ask, date: "" });
          }}
          className="flex flex-wrap items-end gap-2"
        >
          <label className="block text-sm">
            <span className="text-sec">Add a date</span>
            <input type="date" required value={ask.date} onChange={(event) => setAsk({ ...ask, date: event.target.value })} className={field} />
          </label>
          <label className="block text-sm">
            <span className="text-sec">From</span>
            <input type="time" required value={ask.start} onChange={(event) => setAsk({ ...ask, start: event.target.value })} className={field} />
          </label>
          <label className="block text-sm">
            <span className="text-sec">Until</span>
            <input type="time" required value={ask.end} onChange={(event) => setAsk({ ...ask, end: event.target.value })} className={field} />
          </label>
          <label className="block w-24 text-sm">
            <span className="text-sec">Weeks</span>
            <input type="number" min={1} max={52} value={ask.weeks} onChange={(event) => setAsk({ ...ask, weeks: event.target.value })} className={field} />
          </label>
          <button type="submit" disabled={busy} className={small}>
            Add
          </button>
        </form>
      )}
      {locked && <p className="text-xs text-ter">It&apos;s been invoiced, so the dates are fixed.</p>}
    </section>
  );
}

function Terms({ hire, busy, send }: { hire: Hire; busy: boolean; send: Send }) {
  const [form, setForm] = useState({
    rate: hire.rate === null ? (hire.suggestedRate === null ? "" : pounds(hire.suggestedRate)) : pounds(hire.rate),
    deposit: pounds(hire.deposit),
    fundId: hire.fundId ?? "",
    notes: hire.notes ?? "",
    resourceId: hire.room.id,
  });
  const rate = form.rate.trim() === "" ? null : parseMoney(form.rate);
  const deposit = parseMoney(form.deposit);
  const minutes = hire.minutes;
  const preview = rate === null ? null : Math.round((rate * minutes) / 60);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (deposit === null || (form.rate.trim() !== "" && rate === null)) return;
        await send({ action: "update", rate, deposit, fundId: form.fundId || null, notes: form.notes, resourceId: form.resourceId }, "Saved.");
      }}
      className={card}
    >
      <h2 className="text-sm font-semibold text-ink">Terms</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="text-sec">Rate, £ an hour</span>
          <input inputMode="decimal" value={form.rate} onChange={(event) => setForm({ ...form, rate: event.target.value })} disabled={hire.invoice !== null} className={field} />
          {hire.rate === null && form.rate.trim() !== "" && (
            <span className="mt-1 block text-xs text-amber-600">Suggested from the room&apos;s prices — save to set it.</span>
          )}
          {hire.rates && (
            <span className="mt-1 flex gap-3 text-xs">
              <button type="button" onClick={() => setForm({ ...form, rate: pounds(hire.rates!.hourlyRate) })} className="text-accent hover:underline">
                Usual {money(hire.rates.hourlyRate)}
              </button>
              <button type="button" onClick={() => setForm({ ...form, rate: pounds(hire.rates!.communityRate) })} className="text-accent hover:underline">
                Community {money(hire.rates.communityRate)}
              </button>
            </span>
          )}
        </label>
        <label className="block text-sm">
          <span className="text-sec">Deposit, £</span>
          <input inputMode="decimal" value={form.deposit} onChange={(event) => setForm({ ...form, deposit: event.target.value })} disabled={hire.depositState !== "NONE"} className={field} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">Room</span>
          <select value={form.resourceId} onChange={(event) => setForm({ ...form, resourceId: event.target.value })} disabled={hire.status !== "ENQUIRY"} className={field}>
            {!hire.options.rooms.some((room) => room.id === hire.room.id) && <option value={hire.room.id}>{hire.room.name}</option>}
            {hire.options.rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-sec">The money goes into</span>
          <select value={form.fundId} onChange={(event) => setForm({ ...form, fundId: event.target.value })} className={field}>
            <option value="">General (unrestricted)</option>
            {hire.options.funds.map((fund) => (
              <option key={fund.id} value={fund.id}>
                {fund.name}
                {fund.restricted ? " (restricted)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="text-sec">Notes</span>
          <textarea value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} rows={2} className={field} />
        </label>
      </div>
      <p className="text-sm text-ink">{preview === null ? "Set a rate to see the price." : `${hire.duration} at ${money(rate!)} an hour: ${money(preview)}`}</p>
      <button type="submit" disabled={busy || deposit === null || (form.rate.trim() !== "" && rate === null)} className={primary}>
        Save
      </button>
    </form>
  );
}

function Status({ hire, busy, send }: { hire: Hire; busy: boolean; send: Send }) {
  const [reason, setReason] = useState("");
  const [tell, setTell] = useState(true);
  const move = (to: HireStatus, done: string) => send({ action: "move", to, reason, tell }, done);
  return (
    <section className={card}>
      <h2 className="text-sm font-semibold text-ink">Where it&apos;s got to</h2>
      {hire.closedReason && <p className="text-sm text-sec">Why: {hire.closedReason}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {hire.status === "ENQUIRY" && (
          <button type="button" disabled={busy} onClick={() => move("CONFIRMED", "Confirmed. The room is held for every date.")} className={primary}>
            Confirm, and hold the room
          </button>
        )}
        {(hire.status === "DECLINED" || hire.status === "CANCELLED") && !hire.invoice && (
          <button type="button" disabled={busy} onClick={() => move("ENQUIRY", "Opened again.")} className={small}>
            Open it again
          </button>
        )}
        {(hire.status === "ENQUIRY" || hire.status === "CONFIRMED") && (
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={tell} onChange={(event) => setTell(event.target.checked)} className="size-4" />
            Tell them by email
          </label>
        )}
      </div>
      {(hire.status === "ENQUIRY" || hire.status === "CONFIRMED") && (
        <details className="text-sm">
          <summary className="cursor-pointer text-sec">{hire.status === "ENQUIRY" ? "Decline" : "Cancel"}</summary>
          <div className="mt-2 space-y-2">
            <input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why — it goes in the email if they're told" aria-label="Why" className={field} />
            <button
              type="button"
              disabled={busy}
              onClick={() => move(hire.status === "ENQUIRY" ? "DECLINED" : "CANCELLED", hire.status === "ENQUIRY" ? "Declined." : "Cancelled. The room is free again.")}
              className={small}
            >
              {hire.status === "ENQUIRY" ? "Decline" : "Cancel the hire"}
            </button>
          </div>
        </details>
      )}
    </section>
  );
}

function Invoice({ hire, busy, send }: { hire: Hire; busy: boolean; send: Send }) {
  const [payment, setPayment] = useState({ paidOn: today(), method: "BANK_TRANSFER" });
  const [sendIt, setSendIt] = useState(true);
  return (
    <section className={card}>
      <h2 className="text-sm font-semibold text-ink">Invoice</h2>
      {!hire.invoice ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy || hire.price === null} onClick={() => send({ action: "invoice", send: sendIt }, "Invoiced.")} className={primary}>
            Raise the invoice{hire.price !== null ? ` for ${money(hire.price)}` : ""}
          </button>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={sendIt} onChange={(event) => setSendIt(event.target.checked)} className="size-4" />
            Email it to them
          </label>
        </div>
      ) : (
        <div className="space-y-2 text-sm">
          <p className="text-ink">
            {hire.invoice}: {money(hire.invoiceAmount!)}, raised {day(hire.invoicedOn!)}
            {hire.paidOn ? (
              <span className="text-sec">
                {" "}
                · paid {day(hire.paidOn)}
                {hire.method ? `, ${METHOD_LABELS[hire.method]}` : ""}
                {hire.fund ? ` into ${hire.fund}` : ""}
              </span>
            ) : (
              <span className="font-semibold text-amber-600"> · unpaid</span>
            )}
          </p>
          {hire.paidOn ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => window.confirm("Mark it unpaid? It comes out of the accounts, and the audit log records it.") && send({ action: "unpay" }, "Marked unpaid.")}
              className="text-xs text-sec hover:text-ink"
            >
              Mark unpaid
            </button>
          ) : (
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                await send({ action: "pay", ...payment }, "Recorded. It's in the accounts.");
              }}
              className="flex flex-wrap items-end gap-2"
            >
              <label className="block text-sm">
                <span className="text-sec">Paid on</span>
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
              <button type="submit" disabled={busy} className={small}>
                Record payment
              </button>
            </form>
          )}
        </div>
      )}
      <p className="text-xs text-ter">Paid hire goes in Receipts and payments as Hall hire, in the fund chosen above.</p>
    </section>
  );
}

function Deposit({ hire, busy, send }: { hire: Hire; busy: boolean; send: Send }) {
  const [on, setOn] = useState(today());
  const [note, setNote] = useState("");
  const move = (to: string, done: string) => send({ action: "deposit", to, on, note }, done);
  return (
    <section className={card}>
      <h2 className="text-sm font-semibold text-ink">
        Deposit <span className="font-normal text-sec">· {money(hire.deposit)} · {DEPOSIT_LABELS[hire.depositState].toLowerCase()}</span>
      </h2>
      {hire.depositPaidOn && (
        <p className="text-sm text-ink">
          Taken {day(hire.depositPaidOn)}
          {hire.depositSettledOn ? `; ${hire.depositState === "KEPT" ? "kept" : "returned"} ${day(hire.depositSettledOn)}` : ""}
          {hire.depositNote ? ` — ${hire.depositNote}` : ""}
        </p>
      )}
      {(hire.depositState === "NONE" || hire.depositState === "HELD") && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="block text-sm">
            <span className="text-sec">On</span>
            <input type="date" max={today()} value={on} onChange={(event) => setOn(event.target.value)} className={field} />
          </label>
          {hire.depositState === "NONE" ? (
            <button type="button" disabled={busy} onClick={() => move("HELD", "Deposit taken.")} className={small}>
              Taken
            </button>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={() => move("RETURNED", "Deposit returned.")} className={small}>
                Returned
              </button>
              <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Why it's kept" aria-label="Why it's kept" className="rounded-md border border-sep bg-transparent px-2 py-1.5 text-sm" />
              <button type="button" disabled={busy} onClick={() => move("KEPT", "Deposit kept. It's in the accounts as hall hire.")} className={small}>
                Kept
              </button>
            </>
          )}
        </div>
      )}
      {hire.depositState !== "NONE" && (
        <button
          type="button"
          disabled={busy}
          onClick={() => send({ action: "deposit", to: hire.depositState === "HELD" ? "NONE" : "HELD", on: null, note: null }, "Put back a step.")}
          className="text-xs text-sec hover:text-ink"
        >
          Undo the last step
        </button>
      )}
      <p className="text-xs text-ter">A deposit held or returned isn&apos;t income. One kept is, as Hall hire, on the day it was kept.</p>
    </section>
  );
}
