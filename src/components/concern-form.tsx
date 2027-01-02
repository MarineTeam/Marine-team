"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ABOUT_LABELS, type ConcernAbout } from "@/lib/concerns";

type Lead = { id: string; name: string; deputy: boolean };
type Mine = { id: string; reference: string; raisedAt: string; line: string; account: string; more: { id: string; body: string; at: string }[] };

const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** The form, and what this person has raised before. */
export function ConcernForm({ leads, outsideContact, mine }: { leads: Lead[]; outsideContact: string | null; mine: Mine[] }) {
  const router = useRouter();
  const blank = {
    about: "" as ConcernAbout | "",
    subjectName: "",
    aboutWorker: false,
    immediateDanger: false,
    happenedOn: "",
    place: "",
    account: "",
    othersAware: "",
    reporterContact: "",
  };
  const [form, setForm] = useState(blank);
  const [recipients, setRecipients] = useState<string[]>(leads.map((lead) => lead.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const set = (patch: Partial<typeof blank>) => setForm((current) => ({ ...current, ...patch }));

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!form.about) {
      setError("Say whether it's about a child or an adult — or that you're not sure.");
      return;
    }
    setBusy(true);
    setError(null);
    const response = await fetch("/api/concerns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, happenedOn: form.happenedOn || null, recipients }),
    });
    const body = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(body.error === "Invalid request" ? "Something in the form isn't right. Check it and try again." : (body.error ?? "It didn't send. Try again."));
      return;
    }
    setSent(body.reference);
    setForm(blank);
    setRecipients(leads.map((lead) => lead.id));
    window.scrollTo({ top: 0, behavior: "smooth" });
    router.refresh();
  }

  if (leads.length === 0) {
    return (
      <div className="space-y-3 rounded-lg border border-sep p-4 text-sm text-ink">
        <p>Nobody has been named to receive concerns here yet.</p>
        {outsideContact ? <p className="whitespace-pre-line">{outsideContact}</p> : <p>Please speak to the minister.</p>}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {sent && (
        <p role="status" className="rounded-lg border border-sep bg-chip px-4 py-3 text-sm text-ink">
          Sent, as <strong>{sent}</strong>. The safeguarding lead has been told. Thank you for speaking up.
        </p>
      )}

      <form onSubmit={send} className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-ink">Who are you worried about?</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(ABOUT_LABELS) as ConcernAbout[]).map((value) => (
              <label key={value} className={`cursor-pointer rounded-md border px-3 py-1.5 text-sm ${form.about === value ? "border-accent bg-chip text-ink" : "border-sep text-sec"}`}>
                <input type="radio" name="about" value={value} checked={form.about === value} onChange={() => set({ about: value })} className="sr-only" />
                {ABOUT_LABELS[value]}
              </label>
            ))}
          </div>
          <label className="block text-sm">
            <span className="text-sec">Their name, if you know it</span>
            <input value={form.subjectName} onChange={(event) => set({ subjectName: event.target.value })} className={field} />
          </label>
        </fieldset>

        <div className="space-y-2">
          <label className="flex items-start gap-2 text-sm text-ink">
            <input type="checkbox" checked={form.immediateDanger} onChange={(event) => set({ immediateDanger: event.target.checked })} className="mt-0.5 size-4" />
            Somebody may be in danger now
          </label>
          {form.immediateDanger && <p className="ml-6 text-sm font-medium text-red-700 dark:text-red-300">Call the emergency services now if you haven&apos;t.</p>}
          <label className="flex items-start gap-2 text-sm text-ink">
            <input type="checkbox" checked={form.aboutWorker} onChange={(event) => set({ aboutWorker: event.target.checked })} className="mt-0.5 size-4" />
            Somebody who works or volunteers with the church may have caused harm
          </label>
        </div>

        <label className="block text-sm">
          <span className="font-medium text-ink">What did you see or hear?</span>
          <span className="mt-0.5 block text-xs text-sec">
            Write down what was said in the words that were used, and what you saw. You don&apos;t need to find out more, and please
            don&apos;t promise anybody you&apos;ll keep it secret.
          </span>
          <textarea required value={form.account} onChange={(event) => set({ account: event.target.value })} rows={8} className={field} />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="text-sec">When</span>
            <input type="date" value={form.happenedOn} onChange={(event) => set({ happenedOn: event.target.value })} className={field} />
          </label>
          <label className="block text-sm">
            <span className="text-sec">Where</span>
            <input value={form.place} onChange={(event) => set({ place: event.target.value })} placeholder="The crèche, the car park…" className={field} />
          </label>
        </div>
        <label className="block text-sm">
          <span className="text-sec">Does anybody else know?</span>
          <input value={form.othersAware} onChange={(event) => set({ othersAware: event.target.value })} className={field} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">How can the lead reach you? (optional)</span>
          <input value={form.reporterContact} onChange={(event) => set({ reporterContact: event.target.value })} placeholder="A phone number, or a time that's good" className={field} />
        </label>

        <fieldset className="space-y-2 rounded-lg border border-sep p-4">
          <legend className="px-1 text-sm font-medium text-ink">Send it to</legend>
          {leads.map((lead) => (
            <label key={lead.id} className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={recipients.includes(lead.id)}
                onChange={(event) =>
                  setRecipients((current) => (event.target.checked ? [...current, lead.id] : current.filter((id) => id !== lead.id)))
                }
                className="size-4"
              />
              {lead.name}
              <span className="text-xs text-sec">{lead.deputy ? "Deputy safeguarding lead" : "Safeguarding lead"}</span>
            </label>
          ))}
          <p className="text-xs text-sec">
            If your worry is about one of them, untick them. They won&apos;t see it, and it can&apos;t be passed to them.
          </p>
        </fieldset>

        {outsideContact && (
          <div className="rounded-lg bg-chip px-4 py-3 text-sm text-ink">
            <p className="font-medium">Or tell somebody outside the church</p>
            <p className="mt-1 whitespace-pre-line text-sec">{outsideContact}</p>
          </div>
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={busy} className="btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60">
          Send to the safeguarding lead
        </button>
      </form>

      {mine.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">Concerns you&apos;ve raised</h2>
          <ul className="space-y-2">
            {mine.map((concern) => (
              <MineRow key={concern.id} concern={concern} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function MineRow({ concern }: { concern: Mine }) {
  const router = useRouter();
  const [more, setMore] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function add() {
    setBusy(true);
    const response = await fetch(`/api/concerns/${concern.id}/more`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: more }),
    });
    setBusy(false);
    if (!response.ok) {
      setMessage("That didn't send. Try again.");
      return;
    }
    setMore("");
    setMessage("Added. The lead has been told.");
    router.refresh();
  }

  return (
    <li className="rounded-lg border border-sep px-4 py-3">
      <p className="text-sm font-medium text-ink">
        {concern.reference} <span className="font-normal text-sec">· {when(concern.raisedAt)}</span>
      </p>
      <p className="text-xs text-sec">{concern.line}</p>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs text-accent">What you wrote, or add something</summary>
        <p className="mt-2 whitespace-pre-line text-ink">{concern.account}</p>
        {concern.more.map((entry) => (
          <p key={entry.id} className="mt-2 border-l-2 border-sep pl-3 whitespace-pre-line text-ink">
            <span className="block text-xs text-ter">Added {when(entry.at)}</span>
            {entry.body}
          </p>
        ))}
        <textarea value={more} onChange={(event) => setMore(event.target.value)} rows={3} placeholder="Something else happened, or you remembered more" className={field} />
        <div className="mt-2 flex items-center gap-3">
          <button type="button" disabled={busy || !more.trim()} onClick={add} className="rounded-md border border-sep px-3 py-1.5 text-sm text-ink hover:bg-hover disabled:opacity-60">
            Add to it
          </button>
          {message && <span className="text-xs text-sec">{message}</span>}
        </div>
      </details>
    </li>
  );
}
