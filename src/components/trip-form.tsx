"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CLEARANCE_KINDS, kindLabel } from "@/lib/clearance";
import { parseMoney } from "@/lib/giving";
import type { tripDetail } from "@/lib/trips-query";

type Detail = Awaited<ReturnType<typeof tripDetail>>;
type Fund = { id: string; name: string; restricted: boolean };

const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";
const small = "rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-60";
const primary = "btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60";
const pounds = (pence: number) => (pence / 100).toFixed(2);

/** A starting point for what parents agree to — the church edits it to its own policy. */
export const CONSENT_TEMPLATE = [
  "I give permission for my child to go on this trip and take part in its activities.",
  "I have told the leaders about any medical conditions, allergies and medication, and I will tell them if anything changes before the trip.",
  "If I can't be reached in an emergency, I agree to a leader giving consent for any treatment a doctor says is needed.",
  "I understand my child is expected to follow the leaders' instructions, and that if their behaviour puts anyone at risk I may be asked to collect them.",
].join("\n\n");

type Form = {
  title: string;
  summary: string;
  description: string;
  startsOn: string;
  endsOn: string;
  departs: string;
  returns: string;
  venue: string;
  address: string;
  minAge: string;
  maxAge: string;
  places: string;
  closesOn: string;
  published: boolean;
  price: string;
  fundId: string;
  consentText: string;
  ratio: string;
  leadersRequire: string[];
  wipeAfterDays: string;
  instalments: { dueOn: string; amount: string }[];
};

function formFrom(trip: Detail["trip"] | null): Form {
  if (!trip) {
    return {
      title: "",
      summary: "",
      description: "",
      startsOn: "",
      endsOn: "",
      departs: "",
      returns: "",
      venue: "",
      address: "",
      minAge: "",
      maxAge: "",
      places: "",
      closesOn: "",
      published: false,
      price: "",
      fundId: "",
      consentText: CONSENT_TEMPLATE,
      ratio: "8",
      leadersRequire: ["BACKGROUND_CHECK"],
      wipeAfterDays: "14",
      instalments: [],
    };
  }
  return {
    title: trip.title,
    summary: trip.summary ?? "",
    description: trip.description ?? "",
    startsOn: trip.startsOn,
    endsOn: trip.endsOn,
    departs: trip.departs ?? "",
    returns: trip.returns ?? "",
    venue: trip.venue ?? "",
    address: trip.address ?? "",
    minAge: trip.minAge === null ? "" : String(trip.minAge),
    maxAge: trip.maxAge === null ? "" : String(trip.maxAge),
    places: trip.places === null ? "" : String(trip.places),
    closesOn: trip.closesOnSet ?? "",
    published: trip.published,
    price: trip.price ? pounds(trip.price) : "",
    fundId: trip.fundId ?? "",
    consentText: trip.consentText,
    ratio: String(trip.ratio),
    leadersRequire: trip.leadersRequire,
    wipeAfterDays: String(trip.wipeAfterDays),
    instalments: trip.plan.map((row) => ({ dueOn: row.dueOn, amount: pounds(row.amount) })),
  };
}

const whole = (text: string) => (text.trim() === "" ? null : Number.parseInt(text, 10));

/** Setting a trip up, or changing it. */
export function TripForm({ funds, trip = null, onSaved }: { funds: Fund[]; trip?: Detail["trip"] | null; onSaved?: (detail: Detail) => void }) {
  const router = useRouter();
  const [form, setForm] = useState<Form>(() => formFrom(trip));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });
  const setRow = (index: number, patch: Partial<Form["instalments"][number]>) =>
    set({ instalments: form.instalments.map((row, at) => (at === index ? { ...row, ...patch } : row)) });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const price = form.price.trim() ? parseMoney(form.price) : 0;
    if (price === null) return setError("The price isn't an amount of money.");
    const instalments = [];
    for (const row of form.instalments) {
      const amount = parseMoney(row.amount);
      if (amount === null || !row.dueOn) return setError("Each payment needs a date and an amount.");
      instalments.push({ dueOn: row.dueOn, amount });
    }
    const body = {
      title: form.title,
      summary: form.summary,
      description: form.description,
      startsOn: form.startsOn,
      endsOn: form.endsOn || form.startsOn,
      departs: form.departs,
      returns: form.returns,
      venue: form.venue,
      address: form.address,
      minAge: whole(form.minAge),
      maxAge: whole(form.maxAge),
      places: whole(form.places),
      closesOn: form.closesOn || null,
      published: form.published,
      price,
      fundId: form.fundId || null,
      consentText: form.consentText,
      ratio: whole(form.ratio) ?? 8,
      leadersRequire: form.leadersRequire,
      wipeAfterDays: whole(form.wipeAfterDays) ?? 14,
      instalments,
    };
    setBusy(true);
    setError(null);
    const response = await fetch(trip ? `/api/admin/trips/${trip.id}` : "/api/admin/trips", {
      method: trip ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) return setError(json.error === "Invalid request" ? "Something in the form isn't right." : (json.error ?? "That didn't save."));
    if (trip) onSaved?.(json);
    else router.push(`/admin/trips/${json.id}`);
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      {error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}
      <label className="block text-sm text-sec">
        Name
        <input className={field} required value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="Summer camp at Lee Abbey" />
      </label>
      <label className="block text-sm text-sec">
        In a line
        <input className={field} value={form.summary} onChange={(e) => set({ summary: e.target.value })} placeholder="A week under canvas: games, the beach, and Bible in the big top" />
      </label>
      <label className="block text-sm text-sec">
        More about it
        <textarea className={field} rows={4} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="What to bring, what happens each day" />
      </label>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm text-sec">
          First day
          <input className={field} type="date" required value={form.startsOn} onChange={(e) => set({ startsOn: e.target.value })} />
        </label>
        <label className="block text-sm text-sec">
          Last day
          <input className={field} type="date" value={form.endsOn} onChange={(e) => set({ endsOn: e.target.value })} />
        </label>
        <label className="block text-sm text-sec">
          Sign up by (optional)
          <input className={field} type="date" value={form.closesOn} onChange={(e) => set({ closesOn: e.target.value })} />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm text-sec">
          Leaving
          <input className={field} value={form.departs} onChange={(e) => set({ departs: e.target.value })} placeholder="Church car park, Friday 5pm" />
        </label>
        <label className="block text-sm text-sec">
          Back
          <input className={field} value={form.returns} onChange={(e) => set({ returns: e.target.value })} placeholder="Sunday about 4pm" />
        </label>
        <label className="block text-sm text-sec">
          Where
          <input className={field} value={form.venue} onChange={(e) => set({ venue: e.target.value })} />
        </label>
        <label className="block text-sm text-sec">
          Address, for the emergency sheet
          <input className={field} value={form.address} onChange={(e) => set({ address: e.target.value })} />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm text-sec">
          Youngest age
          <input className={field} inputMode="numeric" value={form.minAge} onChange={(e) => set({ minAge: e.target.value })} />
        </label>
        <label className="block text-sm text-sec">
          Oldest age
          <input className={field} inputMode="numeric" value={form.maxAge} onChange={(e) => set({ maxAge: e.target.value })} />
        </label>
        <label className="block text-sm text-sec">
          Places (blank for no limit)
          <input className={field} inputMode="numeric" value={form.places} onChange={(e) => set({ places: e.target.value })} />
        </label>
      </div>

      <fieldset className="space-y-3 rounded-lg border border-sep p-4">
        <legend className="px-1 text-sm font-semibold text-ink">Money</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-sec">
            Price per child, £ (blank for free)
            <input className={field} inputMode="decimal" value={form.price} onChange={(e) => set({ price: e.target.value })} />
          </label>
          <label className="block text-sm text-sec">
            The money goes into
            <select className={field} value={form.fundId} onChange={(e) => set({ fundId: e.target.value })}>
              <option value="">General (unrestricted)</option>
              {funds.map((fund) => (
                <option key={fund.id} value={fund.id}>
                  {fund.name}
                  {fund.restricted ? " (restricted)" : ""}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-xs text-sec">Split it into payments, or leave it as one paid on signing up. The payments must add up to the price.</p>
        {form.instalments.map((row, index) => (
          <div key={index} className="flex flex-wrap items-end gap-2">
            <label className="text-sm text-sec">
              By
              <input className={field} type="date" value={row.dueOn} onChange={(e) => setRow(index, { dueOn: e.target.value })} />
            </label>
            <label className="text-sm text-sec">
              £
              <input className={`${field} w-28`} inputMode="decimal" value={row.amount} onChange={(e) => setRow(index, { amount: e.target.value })} />
            </label>
            <button type="button" className={small} onClick={() => set({ instalments: form.instalments.filter((_, at) => at !== index) })}>
              Remove
            </button>
          </div>
        ))}
        <button type="button" className={small} onClick={() => set({ instalments: [...form.instalments, { dueOn: "", amount: "" }] })}>
          Add a payment
        </button>
      </fieldset>

      <fieldset className="space-y-3 rounded-lg border border-sep p-4">
        <legend className="px-1 text-sm font-semibold text-ink">Safeguarding</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-sec">
            Children per leader (8 means 1:8)
            <input className={field} inputMode="numeric" value={form.ratio} onChange={(e) => set({ ratio: e.target.value })} />
          </label>
          <label className="block text-sm text-sec">
            Delete medical details this many days after
            <input className={field} inputMode="numeric" value={form.wipeAfterDays} onChange={(e) => set({ wipeAfterDays: e.target.value })} />
          </label>
        </div>
        <div className="space-y-1 text-sm text-ink">
          <p className="text-sec">A leader counts once they hold, on the last day of the trip:</p>
          {CLEARANCE_KINDS.map((kind) => (
            <label key={kind} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.leadersRequire.includes(kind)}
                onChange={(e) =>
                  set({ leadersRequire: e.target.checked ? [...form.leadersRequire, kind] : form.leadersRequire.filter((row) => row !== kind) })
                }
              />
              {kindLabel(kind).replace(/^a /, "A ").replace(/^./, (c) => c.toUpperCase())}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="block text-sm text-sec">
        What parents agree to
        <textarea className={field} rows={8} value={form.consentText} onChange={(e) => set({ consentText: e.target.value })} />
        <span className="text-xs">Each sign-up keeps a copy of this as it was agreed, so changing it later doesn&apos;t change what anybody agreed to.</span>
      </label>

      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={form.published} onChange={(e) => set({ published: e.target.checked })} />
        Show it at /trips, so parents can sign up
      </label>

      <button type="submit" className={primary} disabled={busy}>
        {trip ? "Save" : "Create the trip"}
      </button>
    </form>
  );
}
