"use client";

import Link from "next/link";
import { useState } from "react";
import { TripForm } from "@/components/trip-form";
import { formatMoney, parseMoney } from "@/lib/giving";
import { METHOD_LABELS } from "@/lib/occasions";
import { longDate, STATUS_LABELS } from "@/lib/trips";
import type { tripDetail } from "@/lib/trips-query";

type Detail = Awaited<ReturnType<typeof tripDetail>>;
type Signup = Detail["signups"][number];
type Call = (path: string, method: string, body?: unknown, done?: string) => Promise<boolean>;

const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";
const small = "rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-60";
const card = "space-y-3 rounded-lg border border-sep p-4";
const money = (pence: number) => formatMoney(pence, "GBP", "en-GB");
const today = () => new Date().toISOString().slice(0, 10);

/** One trip, for whoever runs the trips: leaders and the ratio, every sign-up and its money, the counts, and the trip itself. */
export function TripAdmin({ initial }: { initial: Detail }) {
  const [detail, setDetail] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const { trip, ratio } = detail;

  const call: Call = async (path, method, body, done) => {
    setBusy(true);
    setError(null);
    setSaved(null);
    const response = await fetch(`/api/admin/trips/${trip.id}${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(json.error === "Invalid request" ? "Something in the form isn't right." : (json.error ?? "That didn't save."));
      return false;
    }
    setDetail(json);
    if (done) setSaved(done);
    return true;
  };

  const groups: [string, Signup[]][] = [
    ["Going", detail.signups.filter((row) => row.status === "PLACE")],
    ["Waiting list", detail.signups.filter((row) => row.status === "WAITING")],
    ["Withdrawn", detail.signups.filter((row) => row.status === "WITHDRAWN")],
  ];

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/trips" className="text-sm text-sec hover:text-ink">
          ← Youth trips
        </Link>
        <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight text-ink">
          {trip.title}
          <span className={`rounded px-2 py-0.5 text-sm font-medium ${trip.published ? "bg-accent text-white" : "bg-chip text-ink"}`}>{trip.published ? "Up at /trips" : "Not up yet"}</span>
        </h1>
        <p className="text-sm text-sec">
          {trip.when}
          {trip.ages ? ` · ${trip.ages}` : ""} ·{" "}
          {trip.published && (
            <>
              <Link href={`/trips/${trip.slug}`} className="text-accent hover:underline">
                Its page
              </Link>{" "}
              ·{" "}
            </>
          )}
          <Link href={`/trips/lead/${trip.id}`} className="text-accent hover:underline">
            Register
          </Link>{" "}
          ·{" "}
          <Link href={`/trips/lead/${trip.id}/sheet`} className="text-accent hover:underline">
            Emergency sheet
          </Link>
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
          {saved}
        </p>
      )}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Going", `${ratio.children}${trip.places !== null ? ` of ${trip.places}` : ""}`],
          ["Waiting", String(detail.signups.filter((row) => row.status === "WAITING").length)],
          ["Paid in", `${money(detail.money.paid)} of ${money(detail.money.due)}`],
          ["Behind", String(detail.money.behind)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-sep px-3 py-2">
            <dt className="text-xs text-sec">{label}</dt>
            <dd className="text-lg font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <Leaders detail={detail} busy={busy} call={call} />

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-ink">Sign-ups</h2>
        {trip.wiped && <p className="text-sm text-sec">The children&apos;s medical and contact details were deleted on {longDate(trip.wipeOn)}, as planned.</p>}
        {!trip.wiped && <p className="text-xs text-sec">Medical and contact details are deleted on {longDate(trip.wipeOn)}.</p>}
        {detail.signups.length === 0 && <p className="text-sm text-sec">Nobody has signed up yet.</p>}
        {groups.map(([label, rows]) =>
          rows.length === 0 ? null : (
            <div key={label} className="space-y-2">
              <h3 className="text-sm font-semibold text-sec">
                {label} · {rows.length}
              </h3>
              {rows.map((signup) => (
                <SignupCard key={signup.id} signup={signup} price={trip.price} busy={busy} call={call} />
              ))}
            </div>
          ),
        )}
      </section>

      {detail.headcounts.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-ink">Headcounts</h2>
          <ul className="divide-y divide-sep rounded-lg border border-sep text-sm">
            {detail.headcounts.map((count) => (
              <li key={count.id} className="px-4 py-2">
                <span className="font-medium text-ink">{count.label}</span>
                <span className="text-sec">
                  {" "}
                  · {new Date(count.takenAt).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {count.present} of {count.expected}
                  {count.missing.length > 0 ? ` · missing ${count.missing.join(", ")}` : " · everyone"} · {count.takenBy}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={card}>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-ink">The trip</h2>
          <button type="button" className={small} onClick={() => setEditing(!editing)}>
            {editing ? "Close" : "Change it"}
          </button>
        </div>
        {editing ? (
          <TripForm
            funds={detail.funds}
            trip={trip}
            onSaved={(next) => {
              setDetail(next);
              setEditing(false);
              setSaved("Saved.");
            }}
          />
        ) : (
          <p className="text-sm text-sec">
            {trip.price > 0 ? money(trip.price) : "Free"}
            {trip.plan.length > 1 ? ` in ${trip.plan.length} payments` : ""} · 1:{trip.ratio} · sign up by {longDate(trip.closesOn)}
            {trip.venue ? ` · ${trip.venue}` : ""}
          </p>
        )}
      </section>
    </div>
  );
}

function Leaders({ detail, busy, call }: { detail: Detail; busy: boolean; call: Call }) {
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const { ratio, trip } = detail;
  return (
    <section className={card}>
      <h2 className="font-semibold text-ink">Leaders</h2>
      <p className={`rounded-md px-3 py-2 text-sm ${ratio.short > 0 ? "bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100" : "bg-chip text-ink"}`}>
        {ratio.children === 0
          ? `No children going yet. At 1:${trip.ratio}, it takes one cleared leader per ${trip.ratio} children, and never fewer than two.`
          : `${ratio.children} ${ratio.children === 1 ? "child needs" : "children need"} ${ratio.needed} cleared leaders (1:${trip.ratio}, never fewer than two). ${ratio.cleared} ${ratio.cleared === 1 ? "is" : "are"} cleared${ratio.short > 0 ? ` — ${ratio.short} short.` : "."}`}
      </p>
      {detail.leaders.length > 0 && (
        <ul className="divide-y divide-sep text-sm">
          {detail.leaders.map((leader) => (
            <li key={leader.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                <span className="font-medium text-ink">{leader.name}</span>
                {leader.phone && <span className="text-sec"> · {leader.phone}</span>}
                <span className={`block text-xs ${leader.cleared ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>
                  {leader.cleared ? "Cleared for this trip" : `Not counted: ${leader.reason}`}
                </span>
              </span>
              <button
                type="button"
                className="text-xs text-sec hover:text-ink"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`Take ${leader.name} off this trip?`)) void call(`/leaders/${leader.id}`, "DELETE", undefined, "Taken off.");
                }}
              >
                Take off
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={async (event) => {
          event.preventDefault();
          if (await call("/leaders", "POST", { email, phone }, "Added.")) {
            setEmail("");
            setPhone("");
          }
        }}
      >
        <label className="min-w-48 flex-1 text-sm text-sec">
          Add a leader by their email
          <input className={field} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="text-sm text-sec">
          Their phone on the trip
          <input className={field} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        <button type="submit" className={small} disabled={busy}>
          Add
        </button>
      </form>
      <p className="text-xs text-sec">Leaders see the register and emergency sheet at /trips once their safeguarding records cover the trip.</p>
    </section>
  );
}

function SignupCard({ signup, price, busy, call }: { signup: Signup; price: number; busy: boolean; call: Call }) {
  const [open, setOpen] = useState(false);
  const [tell, setTell] = useState(true);
  const [note, setNote] = useState(signup.note ?? "");
  const [amountDue, setAmountDue] = useState((signup.amountDue / 100).toFixed(2));
  const [pay, setPay] = useState({ amount: "", method: "CASH", paidOn: today(), note: "" });
  const d = signup.details;

  return (
    <article className="rounded-lg border border-sep">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left text-sm hover:bg-hover">
        <span>
          <span className="font-medium text-ink">{signup.childName}</span>
          {signup.age !== null && <span className="text-sec"> · {signup.age}</span>}
          {d?.allergies && <span className="ml-2 rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">Allergy</span>}
          <span className="block text-xs text-sec">
            {signup.parentName} · {signup.parentEmail}
          </span>
        </span>
        {signup.status !== "WITHDRAWN" && signup.amountDue > 0 && (
          <span className={`text-right text-xs ${signup.behind ? "font-medium text-amber-700 dark:text-amber-400" : "text-sec"}`}>
            {money(signup.paid)} of {money(signup.amountDue)}
            {signup.amountDue < price && " (funded)"}
            <span className="block">{signup.behind ? `${money(signup.dueNow)} overdue` : signup.owed <= 0 ? "Paid" : signup.next ? `Next ${longDate(signup.next.dueOn)}` : ""}</span>
          </span>
        )}
      </button>

      {open && (
        <div className="space-y-4 border-t border-sep px-4 py-3 text-sm">
          {d ? (
            <div className="space-y-1">
              {d.allergies && <p className="font-semibold text-red-700 dark:text-red-400">Allergies: {d.allergies}</p>}
              {d.medical && <p className="text-ink">Conditions: {d.medical}</p>}
              {d.medication && <p className="text-ink">Medication: {d.medication}</p>}
              {d.dietary && <p className="text-ink">Diet: {d.dietary}</p>}
              {d.doctor && <p className="text-ink">Doctor: {d.doctor}</p>}
              {d.contacts.map((contact) => (
                <p key={contact.phone} className="text-ink">
                  {contact.name}
                  {contact.relation ? ` (${contact.relation})` : ""} · {contact.phone}
                </p>
              ))}
              {signup.parentPhone && <p className="text-ink">Parent&apos;s phone: {signup.parentPhone}</p>}
            </div>
          ) : (
            <p className="text-sec">Medical and contact details deleted.</p>
          )}
          <p className="text-xs text-sec">
            Consent given by {signup.consentBy}, {new Date(signup.consentAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. Photos:{" "}
            {signup.photoConsent ? "yes" : "no"}. Signed up as {STATUS_LABELS[signup.status].toLowerCase()}.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {signup.status !== "PLACE" && (
              <button type="button" className={small} disabled={busy} onClick={() => call(`/signups/${signup.id}`, "PATCH", { action: "move", to: "PLACE", tell }, "Given a place.")}>
                Give a place
              </button>
            )}
            {signup.status === "PLACE" && (
              <button type="button" className={small} disabled={busy} onClick={() => call(`/signups/${signup.id}`, "PATCH", { action: "move", to: "WAITING", tell }, "Moved to the waiting list.")}>
                To the waiting list
              </button>
            )}
            {signup.status !== "WITHDRAWN" && (
              <button type="button" className={small} disabled={busy} onClick={() => call(`/signups/${signup.id}`, "PATCH", { action: "move", to: "WITHDRAWN", tell }, "Withdrawn.")}>
                Withdraw
              </button>
            )}
            <label className="flex items-center gap-1 text-xs text-sec">
              <input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} /> Tell the parent
            </label>
          </div>

          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void call(`/signups/${signup.id}`, "PATCH", { action: "note", note }, "Noted.");
            }}
          >
            <label className="min-w-48 flex-1 text-sm text-sec">
              Note for the leaders
              <input className={field} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Collected early on Sunday by Gran" />
            </label>
            <button type="submit" className={small} disabled={busy}>
              Save
            </button>
          </form>

          {price > 0 && signup.status !== "WITHDRAWN" && (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const pence = parseMoney(amountDue);
                if (pence !== null) void call(`/signups/${signup.id}`, "PATCH", { action: "amount", amountDue: pence }, "Their price is changed.");
              }}
            >
              <label className="text-sm text-sec">
                They pay, £
                <input className={`${field} w-28`} inputMode="decimal" value={amountDue} onChange={(e) => setAmountDue(e.target.value)} />
              </label>
              <button type="submit" className={small} disabled={busy}>
                Set
              </button>
              <span className="text-xs text-sec">Lower it for a funded place; their payments scale to match.</span>
            </form>
          )}

          {(signup.payments.length > 0 || price > 0) && (
            <div className="space-y-2">
              <p className="font-medium text-ink">Payments</p>
              {signup.payments.length > 0 && (
                <ul className="space-y-1">
                  {signup.payments.map((payment) => (
                    <PaymentRow key={payment.id} payment={payment} busy={busy} call={call} />
                  ))}
                </ul>
              )}
              {signup.status !== "WITHDRAWN" && price > 0 && (
                <form
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const amount = parseMoney(pay.amount);
                    if (amount === null) return;
                    if (await call(`/signups/${signup.id}/payments`, "POST", { ...pay, amount }, "Payment recorded.")) setPay({ ...pay, amount: "", note: "" });
                  }}
                >
                  <label className="text-sm text-sec">
                    £
                    <input className={`${field} w-24`} inputMode="decimal" required value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
                  </label>
                  <label className="text-sm text-sec">
                    How
                    <select className={field} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
                      {(["CASH", "CHEQUE", "BANK_TRANSFER", "OTHER"] as const).map((method) => (
                        <option key={method} value={method}>
                          {METHOD_LABELS[method]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm text-sec">
                    On
                    <input className={field} type="date" max={today()} value={pay.paidOn} onChange={(e) => setPay({ ...pay, paidOn: e.target.value })} />
                  </label>
                  <button type="submit" className={small} disabled={busy}>
                    Record
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function PaymentRow({ payment, busy, call }: { payment: Signup["payments"][number]; busy: boolean; call: Call }) {
  const [refunding, setRefunding] = useState(false);
  const [refund, setRefund] = useState((payment.refunded / 100).toFixed(2));
  return (
    <li className="flex flex-wrap items-center gap-2 text-sec">
      <span className="text-ink">{money(payment.amount)}</span>
      {METHOD_LABELS[payment.method]}, {longDate(payment.paidOn)}
      {payment.refunded > 0 && <span className="text-amber-700 dark:text-amber-400">· {money(payment.refunded)} refunded</span>}
      <button type="button" className="text-xs hover:text-ink" onClick={() => setRefunding(!refunding)}>
        Refund
      </button>
      {!payment.online && (
        <button
          type="button"
          className="text-xs hover:text-ink"
          disabled={busy}
          onClick={() => {
            if (window.confirm("Take this payment off? Only for one recorded by mistake.")) void call(`/payments/${payment.id}`, "DELETE", undefined, "Taken off.");
          }}
        >
          Take off
        </button>
      )}
      {refunding && (
        <form
          className="flex w-full flex-wrap items-end gap-2"
          onSubmit={async (event) => {
            event.preventDefault();
            const pence = parseMoney(refund);
            if (pence !== null && (await call(`/payments/${payment.id}`, "PATCH", { refunded: pence }, "Refund recorded."))) setRefunding(false);
          }}
        >
          <label className="text-sm text-sec">
            Refunded in all, £
            <input className={`${field} w-24`} inputMode="decimal" value={refund} onChange={(e) => setRefund(e.target.value)} />
          </label>
          <button type="submit" className={small} disabled={busy}>
            Save
          </button>
          {payment.online && <span className="text-xs">Refund it in the payment processor too; it will keep this in step.</span>}
        </form>
      )}
    </li>
  );
}
