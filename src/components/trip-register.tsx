"use client";

import { useEffect, useMemo, useState } from "react";
import {
  keepOffline,
  newCountId,
  offlineTrip,
  queueCount,
  queuedCounts,
  removeOffline,
  sendQueued,
  type QueuedCount,
} from "@/lib/offline-trips";
import { longDate } from "@/lib/trips";
import type { tripPack } from "@/lib/trips-query";

type Pack = Awaited<ReturnType<typeof tripPack>>;
type Child = Pack["children"][number];

const small = "rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-60";
const primary = "btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60";
const PLACES = ["Leaving", "On the coach", "Stop", "Arrived", "Lights out", "Going home"];
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const dayTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" });

/**
 * Headcounts, and each child's details, on a phone that may have no signal.
 *
 * Once the page is open it needs no connection: ticking and saving a count
 * happen on the phone, and counts wait in a queue until there is signal. Kept
 * on the phone, the same register opens in the offline shell too.
 */
export function TripRegister({ pack }: { pack: Pack }) {
  const { trip, children } = pack;
  const [label, setLabel] = useState("");
  const [present, setPresent] = useState<Set<string>>(new Set());
  const [queued, setQueued] = useState<QueuedCount[]>([]);
  const [kept, setKept] = useState(false);
  const [online, setOnline] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const offlineCopy = useMemo(
    () => ({
      id: trip.id,
      title: trip.title,
      when: trip.when,
      departs: trip.departs,
      returns: trip.returns,
      venue: trip.venue,
      address: trip.address,
      keepUntil: trip.keepUntil,
      leaders: pack.leaders,
      children: children.map((child) => ({
        id: child.id,
        name: child.name,
        age: child.age,
        parentName: child.parentName,
        parentPhone: child.parentPhone,
        photoConsent: child.photoConsent,
        note: child.note,
        details: child.details,
      })),
    }),
    [trip, children, pack.leaders],
  );

  useEffect(() => {
    const sync = async () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) await sendQueued();
      setQueued(queuedCounts(trip.id));
    };
    // A copy already on the phone is brought up to date with what's just loaded.
    if (offlineTrip(trip.id)) {
      keepOffline(offlineCopy);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reads device storage, which the server can't
      setKept(true);
    }
    void sync();
    const wentOffline = () => setOnline(false);
    window.addEventListener("online", sync);
    window.addEventListener("offline", wentOffline);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", wentOffline);
    };
  }, [trip.id, offlineCopy]);

  const missing = children.filter((child) => !present.has(child.id));
  const toggle = (id: string) => {
    const next = new Set(present);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPresent(next);
  };

  const save = async () => {
    const count: QueuedCount = {
      tripId: trip.id,
      clientId: newCountId(),
      label: label.trim(),
      takenAt: new Date().toISOString(),
      present: [...present],
    };
    queueCount(count);
    setQueued(queuedCounts(trip.id));
    setPresent(new Set());
    setLabel("");
    const { left } = await sendQueued();
    setQueued(queuedCounts(trip.id));
    setNotice(
      missing.length === 0
        ? `Saved: everyone's here${left ? " — it'll send when there's signal" : ""}.`
        : `Saved: ${missing.length} missing${left ? " — it'll send when there's signal" : ""}.`,
    );
  };

  const history = [
    ...queued.map((row) => ({ key: row.clientId, label: row.label, takenAt: row.takenAt, present: row.present.length, expected: children.length, waiting: true })),
    ...pack.headcounts
      .filter((row) => !queued.some((waiting) => waiting.clientId === row.clientId))
      .map((row) => ({ key: row.clientId, label: row.label, takenAt: row.takenAt, present: row.present.length, expected: row.expected, waiting: false })),
  ].sort((a, b) => b.takenAt.localeCompare(a.takenAt));

  return (
    <div className="space-y-6">
      <section className="space-y-2 rounded-lg border border-sep p-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-ink">
            {kept ? "Kept on this phone — it opens with no signal." : "Keep it on this phone to open it with no signal, on the coach or at the site."}
            <span className="block text-xs text-sec">
              {kept ? `It removes itself on ${longDate(trip.keepUntil)}, when the details are deleted.` : "It holds the children's medical details, so only keep it on a phone that locks."}
            </span>
          </p>
          {kept ? (
            <button
              type="button"
              className={small}
              onClick={() => {
                removeOffline(trip.id);
                setKept(false);
              }}
            >
              Remove from this phone
            </button>
          ) : (
            <button
              type="button"
              className={small}
              disabled={trip.wiped}
              onClick={() => {
                keepOffline(offlineCopy);
                setKept(true);
              }}
            >
              Keep on this phone
            </button>
          )}
        </div>
        {!online && <p className="text-xs font-medium text-amber-700 dark:text-amber-400">No signal. Counts are kept here and sent when it comes back.</p>}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink">Headcount</h2>
        <div className="flex flex-wrap gap-2">
          {PLACES.map((place) => (
            <button key={place} type="button" className={`${small} ${label === place ? "bg-chip" : ""}`} onClick={() => setLabel(place)}>
              {place}
            </button>
          ))}
        </div>
        <label className="block text-sm text-sec">
          Where
          <input className="mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Services at Leigh Delamere" />
        </label>

        <p aria-live="polite" className={`rounded-md px-3 py-2 text-sm font-medium ${missing.length === 0 && children.length > 0 ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-chip text-ink"}`}>
          {present.size} of {children.length} here
          {missing.length === 0 && children.length > 0 ? " — everyone" : missing.length <= 5 ? ` · missing: ${missing.map((child) => child.name).join(", ")}` : ""}
        </p>

        <ul className="grid gap-2 sm:grid-cols-2">
          {children.map((child) => (
            <li key={child.id}>
              <button
                type="button"
                aria-pressed={present.has(child.id)}
                onClick={() => toggle(child.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-4 py-3 text-left text-sm ${
                  present.has(child.id) ? "border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100" : "border-sep text-ink hover:bg-hover"
                }`}
              >
                <span>
                  <span className="font-medium">{child.name}</span>
                  {child.details?.allergies && <span className="ml-2 rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">Allergy</span>}
                  {child.details?.medication && <span className="ml-1 rounded bg-amber-500 px-1.5 py-0.5 text-[11px] font-semibold text-white">Meds</span>}
                </span>
                <span aria-hidden className="text-lg">{present.has(child.id) ? "✓" : ""}</span>
              </button>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap gap-2">
          <button type="button" className={primary} disabled={!label.trim() || children.length === 0} onClick={save}>
            Save count
          </button>
          <button type="button" className={small} onClick={() => setPresent(new Set(children.map((child) => child.id)))}>
            Tick everyone
          </button>
          <button type="button" className={small} onClick={() => setPresent(new Set())}>
            Start again
          </button>
        </div>
        {notice && (
          <p role="status" className="text-sm text-ink">
            {notice}
          </p>
        )}

        {history.length > 0 && (
          <ul className="space-y-1 text-sm">
            {history.map((row) => (
              <li key={row.key} className="text-sec">
                <span className="text-ink">{row.label}</span>, {dayTime(row.takenAt)}: {row.present} of {row.expected}
                {row.waiting ? " · waiting to send" : ""}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ink">The children</h2>
        {trip.wiped && <p className="text-sm text-sec">Their medical and contact details were deleted after the trip.</p>}
        <ul className="divide-y divide-sep rounded-lg border border-sep">
          {children.map((child) => (
            <ChildRow key={child.id} child={child} open={open === child.id} onToggle={() => setOpen(open === child.id ? null : child.id)} />
          ))}
        </ul>
        {pack.leaders.length > 0 && (
          <p className="text-xs text-sec">
            Leaders: {pack.leaders.map((leader) => `${leader.name}${leader.phone ? ` (${leader.phone})` : ""}`).join(", ")}
          </p>
        )}
        <p className="text-xs text-sec">Last loaded {time(new Date().toISOString())}.</p>
      </section>
    </div>
  );
}

function ChildRow({ child, open, onToggle }: { child: Child; open: boolean; onToggle: () => void }) {
  const d = child.details;
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-center justify-between px-4 py-3 text-left text-sm hover:bg-hover">
        <span>
          <span className="font-medium text-ink">{child.name}</span>
          {child.age !== null && <span className="text-sec"> · {child.age}</span>}
          {!child.photoConsent && <span className="text-sec"> · no photos</span>}
        </span>
        <span aria-hidden className="text-sec">
          {open ? "−" : "+"}
        </span>
      </button>
      {open && (
        <div className="space-y-1 px-4 pb-3 text-sm">
          {d?.allergies && <p className="font-semibold text-red-700 dark:text-red-400">Allergies: {d.allergies}</p>}
          {d?.medical && <p className="text-ink">Conditions: {d.medical}</p>}
          {d?.medication && <p className="text-ink">Medication: {d.medication}</p>}
          {d?.dietary && <p className="text-ink">Diet: {d.dietary}</p>}
          {d?.doctor && <p className="text-ink">Doctor: {d.doctor}</p>}
          {child.note && <p className="italic text-ink">{child.note}</p>}
          <p className="text-ink">
            {child.parentName}
            {child.parentPhone && (
              <>
                {" · "}
                <a href={`tel:${child.parentPhone}`} className="text-accent hover:underline">
                  {child.parentPhone}
                </a>
              </>
            )}
          </p>
          {d?.contacts.map((contact) => (
            <p key={contact.phone} className="text-ink">
              {contact.name}
              {contact.relation ? ` (${contact.relation})` : ""} ·{" "}
              <a href={`tel:${contact.phone}`} className="text-accent hover:underline">
                {contact.phone}
              </a>
            </p>
          ))}
        </div>
      )}
    </li>
  );
}
