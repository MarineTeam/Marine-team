"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatPounds, KIND_NOUNS, NAMES_LABELS, STATUS_LABELS, type OccasionKind, type OccasionStatus } from "@/lib/occasions";

type Mine = {
  id: string;
  kind: OccasionKind;
  names: string;
  status: OccasionStatus;
  askedAt: string;
  line: string;
  sessions: { id: string; title: string; when: string; done: boolean }[];
  fees: { id: string; description: string; amount: number; paid: boolean }[];
};

const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";
const KINDS: { kind: OccasionKind; title: string; blurb: string }[] = [
  { kind: "BAPTISM", title: "A baptism", blurb: "Sometimes called a christening — for a child or an adult." },
  { kind: "WEDDING", title: "A wedding", blurb: "Getting married here, or a blessing after a civil ceremony." },
  { kind: "FUNERAL", title: "A funeral", blurb: "For somebody who has died. A funeral director can ask for you." },
];

export function OccasionEnquiry({ signedIn, defaults, mine }: { signedIn: boolean; defaults: { name: string; email: string }; mine: Mine[] }) {
  const router = useRouter();
  const [kind, setKind] = useState<OccasionKind | null>(null);
  const blank = { names: "", preferredDates: "", message: "", contactName: defaults.name, contactEmail: defaults.email, contactPhone: "", website: "" };
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<OccasionKind | null>(null);
  const set = (patch: Partial<typeof blank>) => setForm((current) => ({ ...current, ...patch }));

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!kind) return;
    setBusy(true);
    setError(null);
    const response = await fetch("/api/occasions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, ...form }) });
    const json = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(json.error === "Invalid request" ? "Something in the form isn't right — check the email address." : (json.error ?? "That didn't send. Try again."));
      return;
    }
    setSent(kind);
    setKind(null);
    setForm(blank);
    router.refresh();
  }

  return (
    <div className="space-y-8">
      {sent && (
        <p role="status" className="rounded-lg border border-sep bg-chip px-4 py-3 text-sm text-ink">
          Thank you. We&apos;ve got your enquiry about a {KIND_NOUNS[sent]}, and somebody from the church will be in touch soon.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        {KINDS.map((option) => (
          <button
            key={option.kind}
            type="button"
            onClick={() => {
              setKind(option.kind);
              setSent(null);
            }}
            aria-pressed={kind === option.kind}
            className={`rounded-lg border p-4 text-left ${kind === option.kind ? "border-accent bg-chip" : "border-sep hover:bg-hover"}`}
          >
            <span className="block text-sm font-semibold text-ink">{option.title}</span>
            <span className="mt-1 block text-xs text-sec">{option.blurb}</span>
          </button>
        ))}
      </div>

      {kind && (
        <form onSubmit={send} className="space-y-4 rounded-lg border border-sep p-4">
          <label className="block text-sm">
            <span className="text-sec">{NAMES_LABELS[kind]}</span>
            <input required value={form.names} onChange={(event) => set({ names: event.target.value })} className={field} />
          </label>
          <label className="block text-sm">
            <span className="text-sec">{kind === "FUNERAL" ? "Any dates already suggested" : "Dates you have in mind"}</span>
            <input value={form.preferredDates} onChange={(event) => set({ preferredDates: event.target.value })} placeholder="A Saturday in June, or not sure yet" className={field} />
          </label>
          <label className="block text-sm">
            <span className="text-sec">Anything you&apos;d like us to know</span>
            <textarea value={form.message} onChange={(event) => set({ message: event.target.value })} rows={4} className={field} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="text-sec">Your name</span>
              <input required value={form.contactName} onChange={(event) => set({ contactName: event.target.value })} className={field} />
            </label>
            <label className="block text-sm">
              <span className="text-sec">Phone (optional)</span>
              <input type="tel" value={form.contactPhone} onChange={(event) => set({ contactPhone: event.target.value })} className={field} />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="text-sec">Email</span>
              <input type="email" required value={form.contactEmail} onChange={(event) => set({ contactEmail: event.target.value })} className={field} />
            </label>
          </div>
          {/* Hidden from people; filled in by scripts. */}
          <label className="hidden" aria-hidden="true">
            Website
            <input tabIndex={-1} autoComplete="off" value={form.website} onChange={(event) => set({ website: event.target.value })} />
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex items-center gap-3">
            <button type="submit" disabled={busy} className="btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60">
              Send
            </button>
            {!signedIn && <span className="text-xs text-ter">Sign in first if you&apos;d like to follow it here.</span>}
          </div>
        </form>
      )}

      {mine.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">What you&apos;ve asked for</h2>
          <ul className="space-y-2">
            {mine.map((entry) => (
              <li key={entry.id} className="rounded-lg border border-sep px-4 py-3 text-sm">
                <p className="font-medium text-ink">
                  {entry.names} <span className="font-normal text-sec">· {KIND_NOUNS[entry.kind]} · {STATUS_LABELS[entry.status].toLowerCase()}</span>
                </p>
                <p className="text-sec">{entry.line}</p>
                {entry.sessions.length > 0 && (
                  <div className="mt-2">
                    <p className="text-xs font-semibold text-sec">Preparation</p>
                    <ul className="text-ink">
                      {entry.sessions.map((session) => (
                        <li key={session.id} className={session.done ? "text-sec line-through" : undefined}>
                          {session.title} — {session.when}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {entry.fees.length > 0 && (
                  <div className="mt-2">
                    <p className="text-xs font-semibold text-sec">Fees</p>
                    <ul className="text-ink">
                      {entry.fees.map((fee) => (
                        <li key={fee.id}>
                          {fee.description}: {formatPounds(fee.amount)} <span className="text-sec">{fee.paid ? "· paid" : "· to pay"}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
