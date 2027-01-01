"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { parseDays, splitPassages, VERSIONS } from "@/lib/reading-plans";

export type EditablePlan = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  published: boolean;
  startsOn: string | null;
  version: string | null;
  seriesId: string | null;
  daysText: string;
  readers: number;
};

/**
 * Writing a plan: what it is, and its days in one text box.
 *
 * The box is read as it's typed, with the same rules the server uses, so the
 * count of days and any line it can't read show before saving — a pasted
 * year of readings with one stray line should say which line, not fail.
 */
export function ReadingPlanEditor({
  plan: initial,
  series,
}: {
  plan: EditablePlan;
  series: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [plan, setPlan] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const parsed = useMemo(() => parseDays(plan.daysText), [plan.daysText]);
  const readingDays = parsed.days.filter((day) => day.passages).length;
  const passages = parsed.days.reduce((total, day) => total + splitPassages(day.passages).length, 0);

  function set<K extends keyof EditablePlan>(key: K, value: EditablePlan[K]) {
    setPlan((current) => ({ ...current, [key]: value }));
    setSaved(null);
  }

  async function save(publish?: boolean) {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/reading-plans/${plan.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: plan.title,
          slug: plan.slug,
          description: plan.description,
          published: publish ?? plan.published,
          startsOn: plan.startsOn,
          version: plan.version,
          seriesId: plan.seriesId,
          daysText: plan.daysText,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Couldn't save that.");
      setPlan(body.plan);
      setSaved(publish === true ? "Published." : publish === false ? "Taken down." : "Saved.");
      router.refresh();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "Couldn't save that.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    const who = plan.readers === 1 ? "1 person is" : `${plan.readers} people are`;
    const question =
      plan.readers > 0
        ? `Delete "${plan.title}"? ${who} reading it, and their progress will be deleted too.`
        : `Delete "${plan.title}"?`;
    if (!window.confirm(question)) return;
    const response = await fetch(`/api/admin/reading-plans/${plan.id}`, { method: "DELETE" });
    if (response.ok) router.push("/admin/reading-plans");
    else setError("Couldn't delete it.");
  }

  const field = "mt-1 w-full rounded-md border border-sep px-3 py-2 text-sm";

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-lg border border-sep p-4">
        <label className="block text-sm">
          <span className="text-sec">Title</span>
          <input value={plan.title} onChange={(e) => set("title", e.target.value)} className={field} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">Web address</span>
          <input value={plan.slug} onChange={(e) => set("slug", e.target.value)} className={field} />
          <span className="mt-1 block text-xs text-ter">/plans/{plan.slug}</span>
        </label>
        <label className="block text-sm">
          <span className="text-sec">What it is</span>
          <textarea
            rows={3}
            value={plan.description ?? ""}
            onChange={(e) => set("description", e.target.value || null)}
            className={field}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-sm">
            <span className="block text-sec">Everybody starts on (optional)</span>
            <input
              type="date"
              value={plan.startsOn ?? ""}
              onChange={(e) => set("startsOn", e.target.value || null)}
              className={field}
            />
          </label>
          <label className="block text-sm">
            <span className="block text-sec">Passages open in</span>
            <select
              value={plan.version ?? ""}
              onChange={(e) => set("version", e.target.value || null)}
              className={field}
            >
              {VERSIONS.map((version) => (
                <option key={version.code} value={version.code}>
                  {version.name}
                </option>
              ))}
              <option value="">Nowhere — just show the references</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="block text-sec">Reads alongside</span>
            <select
              value={plan.seriesId ?? ""}
              onChange={(e) => set("seriesId", e.target.value || null)}
              className={field}
            >
              <option value="">No series</option>
              {series.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-xs text-ter">
          With a start date everybody&apos;s day 1 is that day, so a church can read together. Without one,
          people start when they choose.
        </p>
      </section>

      <section className="space-y-2 rounded-lg border border-sep p-4">
        <label className="block text-sm">
          <span className="block text-sec">The days — one a line</span>
          <textarea
            rows={16}
            value={plan.daysText}
            onChange={(e) => set("daysText", e.target.value)}
            spellCheck={false}
            placeholder={"Isaiah 9:1–7; Psalm 2\nIsaiah 11:1–10 | What kind of king is this?\n-\nMicah 5:2–5"}
            className={`${field} font-mono`}
          />
        </label>
        <p className="text-xs text-ter">
          Separate passages on one day with <code>;</code>. Put a thought or question for the day after{" "}
          <code>|</code>. A line with just <code>-</code> is a catch-up day. Blank lines are ignored, so you can
          space it out into weeks.
        </p>
        <p className="text-sm text-ink">
          {parsed.days.length} {parsed.days.length === 1 ? "day" : "days"} · {readingDays} with reading ·{" "}
          {passages} {passages === 1 ? "passage" : "passages"}
        </p>
        {parsed.problems.length > 0 && (
          <ul className="space-y-0.5 text-sm text-red-600">
            {parsed.problems.slice(0, 8).map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
        {plan.readers > 0 && (
          <p className="text-xs text-ter">
            {plan.readers === 1 ? "1 person is" : `${plan.readers} people are`} reading this. Days are kept by
            number, so changing a day&apos;s passages keeps their ticks; removing days from the end drops them.
          </p>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => save()}
          disabled={saving || parsed.problems.length > 0}
          className="btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        {plan.published ? (
          <button
            onClick={() => save(false)}
            disabled={saving}
            className="rounded-md border border-sep px-4 py-2 text-sm hover:bg-hover"
          >
            Take down
          </button>
        ) : (
          <button
            onClick={() => save(true)}
            disabled={saving || parsed.problems.length > 0 || readingDays === 0}
            className="rounded-md border border-sep px-4 py-2 text-sm hover:bg-hover disabled:opacity-60"
          >
            Save and publish
          </button>
        )}
        {plan.published && (
          <a href={`/plans/${plan.slug}`} className="text-sm text-accent hover:underline">
            View it
          </a>
        )}
        <button onClick={remove} className="ml-auto text-sm text-red-600 hover:underline">
          Delete
        </button>
        {saved && <span className="w-full text-sm text-green-700 dark:text-green-400">{saved}</span>}
        {error && <span className="w-full text-sm text-red-600">{error}</span>}
      </div>
    </div>
  );
}
