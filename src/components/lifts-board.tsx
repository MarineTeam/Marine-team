"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { liftsPage } from "@/lib/lifts-query";

type Data = Awaited<ReturnType<typeof liftsPage>>;
type Match = Data["asRider"][number];

async function send(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.error ?? "That didn't work. Try again.");
  return json;
}

const input = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm text-ink";
const label = "block text-sm font-medium text-ink";

const ACTION_LABELS: Record<string, string> = {
  agree: "Say yes",
  decline: "Say no",
  withdraw: "Take back",
  end: "Stop this lift",
};

/** The whole of a member's lifts: what they've agreed, what they need, what they offer, and who they could ask. */
export function LiftsBoard({ data }: { data: Data }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function run(key: string, work: () => Promise<unknown>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(key);
    setError(null);
    try {
      await work();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That didn't work. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const lifts = [...data.asRider.map((m) => ({ m, side: "RIDER" as const })), ...data.asDriver.map((m) => ({ m, side: "DRIVER" as const }))];

  return (
    <div className="space-y-10">
      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}

      {lifts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">Your lifts</h2>
          {lifts.map(({ m, side }) => (
            <MatchCard
              key={m.id}
              match={m}
              side={side}
              busy={busy}
              onAction={(action) =>
                run(
                  `${m.id}:${action}`,
                  () => send(`/api/lifts/matches/${m.id}`, "POST", { action }),
                  action === "end" ? "Stop this lift? They'll be told, and your details won't be shown to each other any more." : undefined,
                )
              }
            />
          ))}
        </section>
      )}

      <RequestSection data={data} busy={busy} run={run} />
      <OfferSection data={data} busy={busy} run={run} />
    </div>
  );
}

function MatchCard({
  match,
  side,
  busy,
  onAction,
}: {
  match: Match;
  side: "RIDER" | "DRIVER";
  busy: string | null;
  onAction: (action: string) => void;
}) {
  const people = match.passengers === 1 ? "1 person" : `${match.passengers} people`;
  return (
    <div className="space-y-3 rounded-lg border border-sep p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-ink">
          {side === "RIDER" ? `Lift with ${match.name}` : `Giving ${match.name} a lift`}
          <span className="ml-2 text-xs font-normal text-sec">{match.area}</span>
        </p>
        <span className={`text-xs ${match.paused ? "text-amber-700 dark:text-amber-300" : match.status === "AGREED" ? "text-accent" : "text-sec"}`}>
          {match.label}
        </span>
      </div>
      <p className="text-sm text-sec">
        {people}
        {match.withChild && " · with a child"}
        {match.withAdultAtRisk && " · with an adult who needs care"}
      </p>
      {match.note && <p className="text-sm text-sec">“{match.note}”</p>}
      {(match.pickup || match.contact) && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-md bg-hover px-3 py-2 text-sm">
          {match.pickup && (
            <>
              <dt className="text-ter">Pick up from</dt>
              <dd className="whitespace-pre-line text-ink">{match.pickup}</dd>
            </>
          )}
          {match.contact && (
            <>
              <dt className="text-ter">Contact</dt>
              <dd className="text-ink">{match.contact}</dd>
            </>
          )}
        </dl>
      )}
      {match.paused && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
          {side === "DRIVER"
            ? "Your safeguarding clearance has lapsed, so this lift is paused and your details are hidden from each other. Ask the church office to renew it."
            : "The driver's safeguarding clearance has lapsed, so this lift is paused until it's renewed."}
        </p>
      )}
      {match.actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {match.actions.map((action) => (
            <button
              key={action}
              type="button"
              disabled={busy !== null}
              onClick={() => onAction(action)}
              className={action === "agree" ? "btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60" : "rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-50"}
            >
              {busy === `${match.id}:${action}` ? "…" : ACTION_LABELS[action]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type Run = (key: string, work: () => Promise<unknown>, confirmText?: string) => Promise<void>;

function RequestSection({ data, busy, run }: { data: Data; busy: string | null; run: Run }) {
  const request = data.request;
  const [editing, setEditing] = useState(!request);
  const [form, setForm] = useState({
    areaId: request?.areaId ?? data.areas[0]?.id ?? "",
    passengers: request?.passengers ?? 1,
    withChild: request?.withChild ?? false,
    withAdultAtRisk: request?.withAdultAtRisk ?? false,
    note: request?.note ?? "",
    pickup: request?.pickup ?? "",
    contact: request?.contact ?? "",
    active: request?.active ?? true,
  });
  const [open, setOpen] = useState(Boolean(request));

  return (
    <section className="space-y-3">
      <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">Need a lift?</h2>
      {!open ? (
        <button type="button" className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover" onClick={() => setOpen(true)}>
          Ask for a lift
        </button>
      ) : request && !editing ? (
        <div className="space-y-2 rounded-lg border border-sep p-4 text-sm">
          <p className="text-ink">
            From <strong>{request.area}</strong>, for {request.passengers === 1 ? "1 person" : `${request.passengers} people`}
            {request.withChild && ", with a child"}
            {request.withAdultAtRisk && ", with an adult who needs care"}
            {!request.active && <span className="ml-2 text-xs text-ter">(paused)</span>}
          </p>
          {request.note && <p className="text-sec">“{request.note}”</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover" onClick={() => setEditing(true)}>
              Change
            </button>
            <button
              type="button"
              disabled={busy !== null}
              className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-50"
              onClick={() =>
                run("request:delete", () => send("/api/lifts/request", "DELETE"), "Stop asking for lifts? Anyone you've agreed a lift with will be told.")
              }
            >
              I don&apos;t need lifts any more
            </button>
          </div>
        </div>
      ) : (
        <form
          className="space-y-4 rounded-lg border border-sep p-4"
          onSubmit={(event) => {
            event.preventDefault();
            run("request:save", async () => {
              await send("/api/lifts/request", "PUT", form);
              setEditing(false);
            });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={label}>
              Coming from
              <select value={form.areaId} onChange={(e) => setForm({ ...form, areaId: e.target.value })} className={input}>
                {data.areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              Seats needed
              <input
                type="number"
                min={1}
                max={8}
                value={form.passengers}
                onChange={(e) => setForm({ ...form, passengers: Number(e.target.value) })}
                className={input}
              />
            </label>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-ink">Is anyone travelling…</legend>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={form.withChild} onChange={(e) => setForm({ ...form, withChild: e.target.checked })} />
              a child (under 18)
            </label>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={form.withAdultAtRisk} onChange={(e) => setForm({ ...form, withAdultAtRisk: e.target.checked })} />
              an adult who needs care or support
            </label>
            {(form.withChild || form.withAdultAtRisk) && (
              <p className="text-xs text-sec">Then only drivers with a current safeguarding clearance will see your request or can be asked.</p>
            )}
          </fieldset>
          <label className={label}>
            A note for drivers <span className="font-normal text-ter">(optional — shown to drivers in your area)</span>
            <input value={form.note} maxLength={300} onChange={(e) => setForm({ ...form, note: e.target.value })} className={input} placeholder="Sunday mornings; I use a walking frame" />
          </label>
          <label className={label}>
            Where to pick you up <span className="font-normal text-ter">(shown only to a driver you&apos;ve agreed with)</span>
            <textarea value={form.pickup} maxLength={300} rows={2} onChange={(e) => setForm({ ...form, pickup: e.target.value })} className={input} />
          </label>
          <label className={label}>
            How to reach you <span className="font-normal text-ter">(the same)</span>
            <input value={form.contact} maxLength={200} onChange={(e) => setForm({ ...form, contact: e.target.value })} className={input} placeholder="A phone number" />
          </label>
          {request && (
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={!form.active} onChange={(e) => setForm({ ...form, active: !e.target.checked })} />
              Pause for now — nobody new sees it
            </label>
          )}
          <div className="flex gap-2">
            <button type="submit" disabled={busy !== null} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60">
              {busy === "request:save" ? "Saving…" : request ? "Save" : "Ask for a lift"}
            </button>
            <button type="button" className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover" onClick={() => (request ? setEditing(false) : setOpen(false))}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {request?.active && !editing && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-ink">Drivers from {request.area}</h3>
          {data.drivers.length === 0 ? (
            <p className="text-sm text-sec">
              Nobody else from {request.area} is offering lifts just now
              {request.withChild || request.withAdultAtRisk ? " with a current safeguarding clearance" : ""}. Drivers who offer will see you and can get in touch here.
            </p>
          ) : (
            <ul className="divide-y divide-sep rounded-lg border border-sep">
              {data.drivers.map((driver) => (
                <li key={driver.offerId} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="text-sm">
                    <span className="font-medium text-ink">{driver.name}</span>
                    <span className="ml-2 text-xs text-sec">{driver.seatsLeft === 1 ? "1 seat" : `${driver.seatsLeft} seats`}</span>
                    {driver.note && <span className="block text-sec">“{driver.note}”</span>}
                  </div>
                  <button
                    type="button"
                    disabled={busy !== null}
                    className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60 shrink-0"
                    onClick={() => run(`ask:${driver.offerId}`, () => send("/api/lifts/ask", "POST", { offerId: driver.offerId }))}
                  >
                    {busy === `ask:${driver.offerId}` ? "…" : "Ask"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function OfferSection({ data, busy, run }: { data: Data; busy: string | null; run: Run }) {
  const offer = data.offer;
  const [editing, setEditing] = useState(!offer);
  const [open, setOpen] = useState(Boolean(offer));
  const [form, setForm] = useState({
    areaId: offer?.areaId ?? data.areas[0]?.id ?? "",
    seats: offer?.seats ?? 3,
    note: offer?.note ?? "",
    contact: offer?.contact ?? "",
    active: offer?.active ?? true,
  });
  const needsClearance = data.requires.length > 0;

  return (
    <section className="space-y-3">
      <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">Can you give lifts?</h2>
      {!open ? (
        <button type="button" className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover" onClick={() => setOpen(true)}>
          Offer lifts
        </button>
      ) : offer && !editing ? (
        <div className="space-y-2 rounded-lg border border-sep p-4 text-sm">
          <p className="text-ink">
            From <strong>{offer.area}</strong>, {offer.seats === 1 ? "1 seat" : `${offer.seats} seats`}
            <span className="ml-2 text-xs text-sec">{offer.seatsLeft === 1 ? "1 left" : `${offer.seatsLeft} left`}</span>
            {!offer.active && <span className="ml-2 text-xs text-ter">(paused)</span>}
          </p>
          {offer.note && <p className="text-sec">“{offer.note}”</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover" onClick={() => setEditing(true)}>
              Change
            </button>
            <button
              type="button"
              disabled={busy !== null}
              className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-50"
              onClick={() => run("offer:delete", () => send("/api/lifts/offer", "DELETE"), "Stop offering lifts? Anyone you've agreed a lift with will be told.")}
            >
              Stop offering lifts
            </button>
          </div>
        </div>
      ) : (
        <form
          className="space-y-4 rounded-lg border border-sep p-4"
          onSubmit={(event) => {
            event.preventDefault();
            run("offer:save", async () => {
              await send("/api/lifts/offer", "PUT", form);
              setEditing(false);
            });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={label}>
              Driving from
              <select value={form.areaId} onChange={(e) => setForm({ ...form, areaId: e.target.value })} className={input}>
                {data.areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              Seats for passengers
              <input type="number" min={1} max={8} value={form.seats} onChange={(e) => setForm({ ...form, seats: Number(e.target.value) })} className={input} />
            </label>
          </div>
          <label className={label}>
            A note for riders <span className="font-normal text-ter">(optional — shown to people asking in your area)</span>
            <input value={form.note} maxLength={300} onChange={(e) => setForm({ ...form, note: e.target.value })} className={input} placeholder="Sunday mornings; room for a wheelchair" />
          </label>
          <label className={label}>
            How to reach you <span className="font-normal text-ter">(shown only to a rider you&apos;ve agreed with)</span>
            <input value={form.contact} maxLength={200} onChange={(e) => setForm({ ...form, contact: e.target.value })} className={input} placeholder="A phone number" />
          </label>
          {offer && (
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={!form.active} onChange={(e) => setForm({ ...form, active: !e.target.checked })} />
              Pause for now — away, or the car&apos;s off the road
            </label>
          )}
          <div className="flex gap-2">
            <button type="submit" disabled={busy !== null} className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60">
              {busy === "offer:save" ? "Saving…" : offer ? "Save" : "Offer lifts"}
            </button>
            <button type="button" className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover" onClick={() => (offer ? setEditing(false) : setOpen(false))}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {open && needsClearance && !data.meCleared && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
          To give a lift to a child or an adult who needs care, the church office needs a current safeguarding clearance for you on file. Everyone else you can take now.
        </p>
      )}

      {offer?.active && !editing && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-ink">People from {offer.area} who need a lift</h3>
          {data.riders.length === 0 ? (
            <p className="text-sm text-sec">Nobody else from {offer.area} is asking just now. If somebody asks, you&apos;ll be told.</p>
          ) : (
            <ul className="divide-y divide-sep rounded-lg border border-sep">
              {data.riders.map((rider) => (
                <li key={rider.requestId} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="text-sm">
                    <span className="font-medium text-ink">{rider.name}</span>
                    <span className="ml-2 text-xs text-sec">
                      {rider.passengers === 1 ? "1 person" : `${rider.passengers} people`}
                      {rider.withChild && " · with a child"}
                      {rider.withAdultAtRisk && " · with an adult who needs care"}
                    </span>
                    {rider.note && <span className="block text-sec">“{rider.note}”</span>}
                    {rider.why && <span className="block text-xs text-ter">{rider.why}</span>}
                  </div>
                  <button
                    type="button"
                    disabled={busy !== null || !rider.canOffer}
                    className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60 shrink-0"
                    onClick={() => run(`offer:${rider.requestId}`, () => send("/api/lifts/ask", "POST", { requestId: rider.requestId }))}
                  >
                    {busy === `offer:${rider.requestId}` ? "…" : "Offer a lift"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
