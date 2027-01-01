"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { RegistrationState } from "@/lib/events";
import { format, type Messages } from "@/lib/i18n";
import { amountFor, ticketMoney } from "@/lib/tickets";

type Mine = {
  id: string;
  status: string;
  guests: number;
  name: string;
  /** For a held place: where to pay, and until when it's held. */
  payPath?: string | null;
  heldUntil?: string | null;
  /** What the place cost, when it cost anything. */
  owes?: number | null;
} | null;

/**
 * The sign-up form, and the answer.
 *
 * Deliberately asks for a name and an email even from somebody signed in: the
 * name on a door list is often not the name on an account ("Liz", not
 * "Elizabeth Okonkwo"), and the address a reminder should go to is often not
 * the one they log in with. Both are prefilled, so agreeing takes no typing.
 *
 * On a paid event the button holds a place and goes straight to the payment
 * page; the price shown is the whole amount, guests included, so the number
 * on the button is the number on the card statement.
 */
export function EventSignup({
  slug,
  state,
  maxGuests,
  message,
  mine,
  defaults,
  price = null,
  paymentsOff = false,
  t,
}: {
  slug: string;
  state: RegistrationState;
  maxGuests: number;
  message: string;
  mine: Mine;
  /** Pence a place; null for a free event. */
  price?: number | null;
  /** A paid event that can't take payments right now. */
  paymentsOff?: boolean;
  defaults: { name: string; email: string } | null;
  /** Passed in rather than resolved here: the locale lives in a cookie the
      server has already read, and a client component reading it again would
      render English first and correct itself. */
  t: Messages["events"];
  }) {
  const router = useRouter();
  const [name, setName] = useState(mine?.name ?? defaults?.name ?? "");
  const [email, setEmail] = useState(defaults?.email ?? "");
  const [phone, setPhone] = useState("");
  const [guests, setGuests] = useState(mine?.guests ?? 0);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const closed = state !== "open" && state !== "waitlist-only";

  async function submit(formEvent: React.FormEvent) {
    formEvent.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/events/${slug}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone: phone || null, guests, note: note || null }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Couldn't sign you up.");
      if (body.status === "HELD") {
        // Straight to the payment page. If that couldn't be opened, the pay
        // page can try again — the place is held either way.
        if (typeof body.checkoutUrl === "string") window.location.assign(body.checkoutUrl);
        else router.push(body.payPage);
        return;
      }
      setDone(body.status === "GOING" ? t.youreSignedUp : t.youreWaiting);
      router.refresh();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "Couldn't sign you up.");
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!window.confirm(price !== null && mine?.owes ? t.cancelPaid : "Cancel your place?")) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/events/${slug}/register`, { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json()).error ?? "Couldn't cancel.");
      setDone(null);
      router.refresh();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "Couldn't cancel.");
    } finally {
      setBusy(false);
    }
  }

  if (state === "off") return null;

  if (mine && !done) {
    return (
      <div className="space-y-2 rounded-lg border border-sep p-4">
        {mine.status === "HELD" ? (
          <>
            <p className="text-sm font-medium text-ink">
              {format(t.placeHeld, { time: mine.heldUntil ?? "" })}
              {mine.guests > 0 && ` Bringing ${mine.guests}.`}
            </p>
            {mine.payPath && (
              <Link
                href={mine.payPath}
                className="btn-primary inline-block rounded-md px-4 py-2 text-sm text-white"
              >
                {format(t.payNow, { amount: ticketMoney(mine.owes ?? 0) })}
              </Link>
            )}
          </>
        ) : (
          <p className="text-sm font-medium text-ink">
            {mine.status === "GOING" ? `✓ ${price !== null && mine.owes ? t.youreBooked : t.youreSignedUp}` : t.youreWaiting}
            {mine.guests > 0 && ` Bringing ${mine.guests}.`}
          </p>
        )}
        {mine.status === "WAITLIST" && price !== null && <p className="text-xs text-sec">{t.paidWaitlist}</p>}
        <button
          onClick={cancel}
          disabled={busy}
          className="rounded-md border border-sep px-3 py-1.5 text-sm hover:bg-hover disabled:opacity-60"
        >
          {busy ? "…" : t.cancelPlace}
        </button>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    );
  }

  if (done) {
    return <p className="rounded-lg border border-sep p-4 text-sm text-ink">{done}</p>;
  }

  if (closed) {
    return <p className="rounded-lg border border-dashed border-sep p-4 text-sm text-sec">{message}</p>;
  }

  if (paymentsOff) {
    return (
      <p className="rounded-lg border border-dashed border-sep p-4 text-sm text-sec">
        Booking is paused because paying online isn&apos;t available at the moment. The church office can book you in.
      </p>
    );
  }

  const total = price !== null ? ticketMoney(amountFor(price, guests)) : null;

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-sep p-4">
      <p className="text-sm font-medium text-ink">
        {state === "waitlist-only" ? t.joinWaitingList : t.signUp}
      </p>
      {message && <p className="text-xs text-sec">{message}</p>}
      {price !== null && state === "waitlist-only" && <p className="text-xs text-sec">{t.paidWaitlist}</p>}

      <label className="block text-sm">
        <span className="text-sec">{t.yourName}</span>
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 w-full rounded-md border border-sep px-3 py-2"
        />
      </label>
      <label className="block text-sm">
        <span className="text-sec">{t.email}</span>
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1 w-full rounded-md border border-sep px-3 py-2"
        />
      </label>
      <label className="block text-sm">
        <span className="text-sec">{t.phone}</span>
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="mt-1 w-full rounded-md border border-sep px-3 py-2"
        />
      </label>
      {maxGuests > 0 && (
        <label className="block text-sm">
          <span className="block text-sec">{format(t.bringing, { count: maxGuests })}</span>
          <input
            type="number"
            min={0}
            max={maxGuests}
            value={guests}
            onChange={(e) => setGuests(Number(e.target.value))}
            className="mt-1 w-24 rounded-md border border-sep px-3 py-2"
          />
        </label>
      )}
      <label className="block text-sm">
        <span className="text-sec">{t.anythingToKnow}</span>
        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="mt-1 w-full rounded-md border border-sep px-3 py-2"
        />
      </label>

      <button
        type="submit"
        disabled={busy}
        className="btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60"
      >
        {busy
          ? "…"
          : state === "waitlist-only"
            ? t.joinWaitingList
            : total
              ? format(t.bookAndPay, { amount: total })
              : t.signMeUp}
      </button>
      {total && state !== "waitlist-only" && (
        <p className="text-xs text-ter">
          You pay on the payment processor&apos;s own page. Your card details never reach the church&apos;s app.
        </p>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </form>
  );
}
