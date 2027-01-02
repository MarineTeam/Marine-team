/**
 * Keeping a trip's register on a leader's phone, for the coach and the field
 * with no signal.
 *
 * Stored in localStorage rather than Cache Storage: it is a few kilobytes, and
 * public/offline.html — the shell the app falls back to with no connection —
 * reads the same keys, so a leader can open the register even if the phone
 * restarts the app halfway up a motorway.
 *
 * It holds children's medical details and their parents' numbers, so it is
 * kept only when a leader asks, and removes itself the day the server wipes
 * those details (`keepUntil`) — checked every time either page opens.
 *
 * Headcounts taken here wait in a queue until there is signal. Each carries
 * an id made on the phone, so sending one twice keeps it once.
 */

export const TRIPS_KEY = "marine-offline-trips";
export const COUNTS_KEY = "marine-offline-trip-counts";

export type OfflineChild = {
  id: string;
  name: string;
  age: number | null;
  parentName: string;
  parentPhone: string | null;
  photoConsent: boolean;
  note: string | null;
  details: {
    medical: string | null;
    medication: string | null;
    allergies: string | null;
    dietary: string | null;
    doctor: string | null;
    contacts: { name: string; relation: string; phone: string }[];
  } | null;
};

export type OfflineTrip = {
  id: string;
  title: string;
  when: string;
  departs: string | null;
  returns: string | null;
  venue: string | null;
  address: string | null;
  keepUntil: string;
  leaders: { name: string; phone: string | null }[];
  children: OfflineChild[];
  savedAt: string;
};

export type QueuedCount = { tripId: string; clientId: string; label: string; takenAt: string; present: string[] };

function read<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(key: string, value: unknown[]) {
  try {
    if (value.length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Full, or private browsing: the register still works while it's open.
  }
}

function todayLocal(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** The trips kept on this phone, having first let go of any past their day. */
export function readOfflineTrips(today = todayLocal()): OfflineTrip[] {
  const all = read<OfflineTrip>(TRIPS_KEY);
  const live = all.filter((trip) => trip.keepUntil > today);
  if (live.length !== all.length) write(TRIPS_KEY, live);
  return live;
}

export function offlineTrip(id: string): OfflineTrip | null {
  return readOfflineTrips().find((trip) => trip.id === id) ?? null;
}

export function keepOffline(trip: Omit<OfflineTrip, "savedAt">) {
  const others = readOfflineTrips().filter((row) => row.id !== trip.id);
  write(TRIPS_KEY, [...others, { ...trip, savedAt: new Date().toISOString() }]);
}

export function removeOffline(id: string) {
  write(TRIPS_KEY, readOfflineTrips().filter((row) => row.id !== id));
}

export function queuedCounts(tripId?: string): QueuedCount[] {
  const all = read<QueuedCount>(COUNTS_KEY);
  return tripId ? all.filter((row) => row.tripId === tripId) : all;
}

export function queueCount(count: QueuedCount) {
  write(COUNTS_KEY, [...queuedCounts().filter((row) => row.clientId !== count.clientId), count]);
}

/** A fresh id for a count, made on the phone. */
export function newCountId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Sends whatever counts are waiting. A count the server has, or refuses for
 * good, leaves the queue; one that couldn't be sent stays for next time.
 */
export async function sendQueued(): Promise<{ sent: number; left: number }> {
  let sent = 0;
  for (const count of queuedCounts()) {
    try {
      const response = await fetch(`/api/trips/lead/${count.tripId}/headcounts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: count.clientId, label: count.label, takenAt: count.takenAt, present: count.present }),
      });
      if (response.ok || (response.status >= 400 && response.status < 500 && response.status !== 401 && response.status !== 429)) {
        write(COUNTS_KEY, queuedCounts().filter((row) => row.clientId !== count.clientId));
        if (response.ok) sent += 1;
      }
    } catch {
      // No signal yet.
    }
  }
  return { sent, left: queuedCounts().length };
}
