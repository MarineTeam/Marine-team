"use client";

import { useState } from "react";
import { parseMoney } from "@/lib/giving";
import type { hireSettings } from "@/lib/hire-query";

type Settings = Awaited<ReturnType<typeof hireSettings>>;

const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";
const pounds = (pence: number) => (pence / 100).toFixed(2);

/** Which rooms are offered and at what price, the hire agreement, and how to pay. */
export function HireSettingsForm({ initial }: { initial: Settings }) {
  const [rooms, setRooms] = useState(
    initial.rooms.map((room) => ({ ...room, hourly: pounds(room.hourlyRate), community: pounds(room.communityRate), depositText: pounds(room.deposit) })),
  );
  const [agreement, setAgreement] = useState(initial.agreement);
  const [paymentDetails, setPaymentDetails] = useState(initial.paymentDetails);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const setRoom = (id: string, patch: Partial<(typeof rooms)[number]>) => setRooms((current) => current.map((room) => (room.resourceId === id ? { ...room, ...patch } : room)));
  const bad = rooms.some((room) => room.offered && [room.hourly, room.community, room.depositText].some((value) => parseMoney(value) === null));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/admin/hire/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agreement,
        paymentDetails,
        rooms: rooms.map((room) => ({
          resourceId: room.resourceId,
          offered: room.offered,
          hourlyRate: parseMoney(room.hourly) ?? 0,
          communityRate: parseMoney(room.community) ?? 0,
          deposit: parseMoney(room.depositText) ?? 0,
          blurb: room.blurb,
        })),
      }),
    });
    const json = await response.json().catch(() => ({}));
    setBusy(false);
    setMessage(response.ok ? { ok: true, text: "Saved." } : { ok: false, text: json.error ?? "That didn't save." });
  }

  return (
    <form onSubmit={save} className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink">Rooms</h2>
        {rooms.length === 0 && <p className="text-sm text-sec">There are no rooms yet. Add them under Rooms and resources.</p>}
        {rooms.map((room) => (
          <div key={room.resourceId} className="space-y-3 rounded-lg border border-sep p-4">
            <label className="flex items-center gap-2 text-sm font-medium text-ink">
              <input type="checkbox" checked={room.offered} onChange={(event) => setRoom(room.resourceId, { offered: event.target.checked })} className="size-4" />
              Offer {room.name} for hire
            </label>
            {room.offered && (
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-sm">
                  <span className="text-sec">£ an hour</span>
                  <input inputMode="decimal" value={room.hourly} onChange={(event) => setRoom(room.resourceId, { hourly: event.target.value })} className={field} />
                </label>
                <label className="block text-sm">
                  <span className="text-sec">Community rate, £ an hour</span>
                  <input inputMode="decimal" value={room.community} onChange={(event) => setRoom(room.resourceId, { community: event.target.value })} className={field} />
                </label>
                <label className="block text-sm">
                  <span className="text-sec">Deposit, £</span>
                  <input inputMode="decimal" value={room.depositText} onChange={(event) => setRoom(room.resourceId, { depositText: event.target.value })} className={field} />
                </label>
                <label className="block text-sm sm:col-span-3">
                  <span className="text-sec">A line for the public page</span>
                  <input value={room.blurb} onChange={(event) => setRoom(room.resourceId, { blurb: event.target.value })} placeholder="Seats 80, kitchen, step-free" className={field} />
                </label>
              </div>
            )}
          </div>
        ))}
      </section>
      <label className="block text-sm">
        <span className="font-semibold text-ink">The hire agreement</span>
        <span className="block text-xs text-sec">Shown on the public page — they tick to say they&apos;ve read it — and printed on each hire&apos;s copy to sign.</span>
        <textarea value={agreement} onChange={(event) => setAgreement(event.target.value)} rows={10} className={field} placeholder={"1. The hirer will leave the room as they found it.\n2. …"} />
      </label>
      <label className="block text-sm">
        <span className="font-semibold text-ink">How to pay</span>
        <span className="block text-xs text-sec">Printed on invoices and put in the email that sends one.</span>
        <textarea value={paymentDetails} onChange={(event) => setPaymentDetails(event.target.value)} rows={3} className={field} placeholder={"St Mary's PCC\nSort code 00-00-00, account 00000000"} />
      </label>
      {message && <p className={`text-sm ${message.ok ? "text-sec" : "text-red-600"}`}>{message.text}</p>}
      <button type="submit" disabled={busy || bad} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60">
        Save
      </button>
    </form>
  );
}
