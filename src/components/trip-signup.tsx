"use client";

import { useState } from "react";
import { formatMoney, parseMoney } from "@/lib/giving";
import { longDate, STATUS_LABELS } from "@/lib/trips";
import type { tripPage } from "@/lib/trips-query";

type Data = Awaited<ReturnType<typeof tripPage>>;
type Mine = Data["mine"][number];

const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";
const small = "rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-60";
const primary = "btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60";
const money = (pence: number) => formatMoney(pence, "GBP", "en-GB");

type Contact = { name: string; relation: string; phone: string };
type Details = {
  medical: string;
  medication: string;
  allergies: string;
  dietary: string;
  doctor: string;
  contacts: Contact[];
  photoConsent: boolean;
  parentPhone: string;
};

const blankContacts = (): Contact[] => [
  { name: "", relation: "", phone: "" },
  { name: "", relation: "", phone: "" },
];

function detailsFrom(mine: Mine | null, parentPhone = ""): Details {
  const d = mine?.details;
  const contacts = blankContacts();
  d?.contacts.forEach((row, index) => (contacts[index] = { ...row }));
  return {
    medical: d?.medical ?? "",
    medication: d?.medication ?? "",
    allergies: d?.allergies ?? "",
    dietary: d?.dietary ?? "",
    doctor: d?.doctor ?? "",
    contacts,
    photoConsent: mine?.photoConsent ?? false,
    parentPhone: mine?.parentPhone ?? parentPhone,
  };
}

function payload(details: Details) {
  return {
    ...details,
    contacts: details.contacts.filter((row) => row.name.trim() || row.phone.trim()),
  };
}

/** The medical, dietary and contact boxes, shared by signing up and changing details later. */
function DetailsFields({ value, onChange }: { value: Details; onChange: (next: Details) => void }) {
  const set = (patch: Partial<Details>) => onChange({ ...value, ...patch });
  const setContact = (index: number, patch: Partial<Contact>) =>
    set({ contacts: value.contacts.map((row, at) => (at === index ? { ...row, ...patch } : row)) });
  return (
    <>
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-ink">Health</legend>
        <p className="text-xs text-sec">Only the trip&apos;s leaders see these, and they&apos;re deleted a couple of weeks after the trip.</p>
        <label className="block text-sm text-sec">
          Medical conditions
          <textarea className={field} rows={2} value={value.medical} onChange={(e) => set({ medical: e.target.value })} placeholder="Asthma, epilepsy, anything a leader should know" />
        </label>
        <label className="block text-sm text-sec">
          Medication, and when it&apos;s taken
          <textarea className={field} rows={2} value={value.medication} onChange={(e) => set({ medication: e.target.value })} placeholder="Inhaler as needed; carries it" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-sec">
            Allergies
            <input className={field} value={value.allergies} onChange={(e) => set({ allergies: e.target.value })} placeholder="Peanuts — carries an EpiPen" />
          </label>
          <label className="block text-sm text-sec">
            Dietary needs
            <input className={field} value={value.dietary} onChange={(e) => set({ dietary: e.target.value })} placeholder="Vegetarian" />
          </label>
        </div>
        <label className="block text-sm text-sec">
          Doctor&apos;s surgery (optional)
          <input className={field} value={value.doctor} onChange={(e) => set({ doctor: e.target.value })} />
        </label>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-ink">Who to ring in an emergency</legend>
        {value.contacts.map((row, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-3">
            <label className="block text-sm text-sec">
              {index === 0 ? "Name" : "Second contact (optional)"}
              <input className={field} value={row.name} onChange={(e) => setContact(index, { name: e.target.value })} />
            </label>
            <label className="block text-sm text-sec">
              Relationship
              <input className={field} value={row.relation} onChange={(e) => setContact(index, { relation: e.target.value })} placeholder="Mum, Grandad" />
            </label>
            <label className="block text-sm text-sec">
              Phone
              <input className={field} type="tel" value={row.phone} onChange={(e) => setContact(index, { phone: e.target.value })} />
            </label>
          </div>
        ))}
        <label className="block text-sm text-sec">
          Your phone, during the trip
          <input className={field} type="tel" value={value.parentPhone} onChange={(e) => set({ parentPhone: e.target.value })} />
        </label>
      </fieldset>

      <label className="flex items-start gap-2 text-sm text-ink">
        <input type="checkbox" className="mt-1" checked={value.photoConsent} onChange={(e) => set({ photoConsent: e.target.checked })} />
        <span>Photos of them on the trip may be used by the church</span>
      </label>
    </>
  );
}

/** A parent's sign-ups for this trip, and the form to sign another child up. */
export function TripSignup({ initial, slug }: { initial: Data; slug: string }) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { trip } = data;

  const reload = async () => {
    const response = await fetch(`/api/trips/${slug}`);
    if (response.ok) setData(await response.json());
  };

  const call = async (path: string, method: string, body?: unknown): Promise<Record<string, unknown> | null> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    const response = await fetch(path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(json.error === "Invalid request" ? "Something in the form isn't right." : (json.error ?? "That didn't work."));
      return null;
    }
    return json;
  };

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
          {notice}
        </p>
      )}

      {data.mine.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-ink">Signed up</h2>
          {data.mine.map((mine) => (
            <MineCard key={mine.id} mine={mine} payOnline={data.payOnline} busy={busy} call={call} reload={reload} setData={setData} setNotice={setNotice} />
          ))}
        </section>
      )}

      {!data.parent ? (
        <p className="rounded-lg border border-sep p-4 text-sm text-ink">
          <a href={`/auth/login?returnTo=/trips/${slug}`} className="font-medium text-accent hover:underline">
            Sign in
          </a>{" "}
          to sign a child up. A parent or carer gives consent, so it needs an account.
        </p>
      ) : trip.open ? (
        <SignupForm
          data={data}
          busy={busy}
          onSubmit={async (body) => {
            const json = await call(`/api/trips/${slug}`, "POST", body);
            if (!json) return false;
            await reload();
            setNotice(json.status === "WAITING" ? "The trip is full, so they're on the waiting list. We've emailed you." : "They're signed up. We've emailed you the details.");
            return true;
          }}
        />
      ) : (
        <p className="text-sm text-sec">Sign-up for this trip has closed.</p>
      )}
    </div>
  );
}

function MineCard({
  mine,
  payOnline,
  busy,
  call,
  reload,
  setData,
  setNotice,
}: {
  mine: Mine;
  payOnline: boolean;
  busy: boolean;
  call: (path: string, method: string, body?: unknown) => Promise<Record<string, unknown> | null>;
  reload: () => Promise<void>;
  setData: (data: Data) => void;
  setNotice: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [details, setDetails] = useState(() => detailsFrom(mine));
  const suggested = mine.dueNow || mine.next?.amount || Math.max(0, mine.owed);
  const [amount, setAmount] = useState(suggested > 0 ? (suggested / 100).toFixed(2) : "");
  // What has been paid by the end of each instalment, to tick the ones covered.
  const covered = mine.schedule.map((_, index) => mine.schedule.slice(0, index + 1).reduce((sum, row) => sum + row.amount, 0) <= mine.paid);

  return (
    <article className="space-y-3 rounded-lg border border-sep p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold text-ink">{mine.childName}</h3>
        <span className={`rounded px-2 py-0.5 text-xs font-medium ${mine.status === "PLACE" ? "bg-accent text-white" : "bg-chip text-ink"}`}>{STATUS_LABELS[mine.status]}</span>
      </div>

      {mine.status !== "WITHDRAWN" && mine.total > 0 && (
        <div className="space-y-1 text-sm">
          <p className="text-ink">
            Paid {money(mine.paid)} of {money(mine.total)}
            {mine.paidUp ? " — all paid, thank you." : ""}
          </p>
          {mine.schedule.length > 1 && (
            <ul className="text-xs text-sec">
              {mine.schedule.map((row, index) => (
                <li key={row.dueOn}>
                  {money(row.amount)} by {longDate(row.dueOn)}
                  {covered[index] ? " · paid" : ""}
                </li>
              ))}
            </ul>
          )}
          {mine.dueNow > 0 && <p className="font-medium text-amber-700 dark:text-amber-400">{money(mine.dueNow)} is due now.</p>}
          {mine.dueNow === 0 && mine.next && <p className="text-sec">Next: {money(mine.next.amount)} by {longDate(mine.next.dueOn)}.</p>}
          {mine.status === "WAITING" && <p className="text-sec">Nothing to pay unless a place comes up.</p>}
          {mine.status === "PLACE" && mine.owed > 0 &&
            (payOnline ? (
              <form
                className="flex flex-wrap items-end gap-2 pt-1"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const pence = parseMoney(amount);
                  if (pence === null) return;
                  const json = await call(`/api/trips/signups/${mine.id}/pay`, "POST", { amount: pence });
                  if (json?.url) window.location.href = json.url as string;
                }}
              >
                <label className="text-sm text-sec">
                  Pay, £
                  <input className={`${field} w-28`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </label>
                <button type="submit" className={small} disabled={busy}>
                  Pay by card
                </button>
              </form>
            ) : (
              <p className="text-xs text-sec">Pay the church directly — cash, or a bank transfer with {mine.childName}&apos;s name as the reference. A leader will mark it here.</p>
            ))}
        </div>
      )}

      {mine.details === null && mine.status !== "WITHDRAWN" && <p className="text-xs text-sec">Their medical and contact details have been deleted, as they are after every trip.</p>}

      {mine.editable && !editing && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={small} onClick={() => setEditing(true)}>
            Change their details
          </button>
          <button
            type="button"
            className={small}
            disabled={busy}
            onClick={async () => {
              if (!window.confirm(`Withdraw ${mine.childName} from this trip?`)) return;
              const json = await call(`/api/trips/signups/${mine.id}`, "DELETE");
              if (json) {
                setData(json as Data);
                setNotice(`${mine.childName} is withdrawn. If you've paid anything, a leader will be in touch.`);
              }
            }}
          >
            Withdraw
          </button>
        </div>
      )}

      {editing && (
        <form
          className="space-y-4 border-t border-sep pt-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const json = await call(`/api/trips/signups/${mine.id}`, "PATCH", payload(details));
            if (json) {
              setData(json as Data);
              setEditing(false);
              setNotice("Saved.");
            }
          }}
        >
          <DetailsFields value={details} onChange={setDetails} />
          <div className="flex gap-2">
            <button type="submit" className={primary} disabled={busy}>
              Save
            </button>
            <button
              type="button"
              className={small}
              onClick={() => {
                setDetails(detailsFrom(mine));
                setEditing(false);
                void reload();
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </article>
  );
}

function SignupForm({ data, busy, onSubmit }: { data: Data; busy: boolean; onSubmit: (body: unknown) => Promise<boolean> }) {
  const { trip, children } = data;
  const [personId, setPersonId] = useState("");
  const [childName, setChildName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [details, setDetails] = useState<Details>(() => detailsFrom(null));
  const [consentBy, setConsentBy] = useState("");
  const [agreed, setAgreed] = useState(false);

  const pick = (id: string) => {
    setPersonId(id);
    const child = children.find((row) => row.id === id);
    if (child) {
      setChildName(child.name);
      setDateOfBirth(child.dateOfBirth ?? "");
      if (child.medicalNotes && !details.medical) setDetails({ ...details, medical: child.medicalNotes });
    }
  };

  return (
    <form
      className="space-y-5 rounded-lg border border-sep p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const ok = await onSubmit({
          personId: personId || null,
          childName,
          dateOfBirth: dateOfBirth || null,
          ...payload(details),
          consentBy,
          agreed,
        });
        if (ok) {
          setPersonId("");
          setChildName("");
          setDateOfBirth("");
          setDetails(detailsFrom(null, details.parentPhone));
          setConsentBy("");
          setAgreed(false);
        }
      }}
    >
      <h2 className="text-lg font-semibold text-ink">Sign a child up</h2>
      {trip.placesLeft === 0 && <p className="text-sm text-sec">The trip is full: they&apos;ll go on the waiting list, and we&apos;ll tell you if a place comes up.</p>}

      {children.length > 0 && (
        <label className="block text-sm text-sec">
          Who
          <select className={field} value={personId} onChange={(e) => pick(e.target.value)}>
            <option value="">Someone not listed</option>
            {children.map((child) => (
              <option key={child.id} value={child.id}>
                {child.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm text-sec">
          Child&apos;s name
          <input className={field} required value={childName} onChange={(e) => setChildName(e.target.value)} autoComplete="off" />
        </label>
        <label className="block text-sm text-sec">
          Date of birth{trip.ages ? "" : " (optional)"}
          <input className={field} type="date" required={Boolean(trip.ages)} value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} />
        </label>
      </div>

      <DetailsFields value={details} onChange={setDetails} />

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-ink">Consent</legend>
        {trip.consentText && <p className="max-h-56 overflow-y-auto whitespace-pre-line rounded-md bg-chip px-3 py-2 text-sm text-ink">{trip.consentText}</p>}
        <label className="flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" className="mt-1" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} required />
          <span>I&apos;m their parent or carer, and I agree to the above</span>
        </label>
        <label className="block text-sm text-sec">
          Type your full name
          <input className={field} required value={consentBy} onChange={(e) => setConsentBy(e.target.value)} autoComplete="name" />
        </label>
      </fieldset>

      <button type="submit" className={primary} disabled={busy || !agreed}>
        {trip.placesLeft === 0 ? "Join the waiting list" : "Sign up"}
      </button>
    </form>
  );
}
