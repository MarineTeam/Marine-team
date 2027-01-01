"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type PlanRow = {
  id: string;
  slug: string;
  title: string;
  published: boolean;
  series: string | null;
  days: number;
  readers: number;
  startsOn: string | null;
};

/** The list of plans, and starting a new one. */
export function ReadingPlansManager({ plans }: { plans: PlanRow[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/reading-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Couldn't start that plan.");
      router.push(`/admin/reading-plans/${body.plan.id}`);
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "Couldn't start that plan.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={create} className="flex flex-wrap items-end gap-2 rounded-lg border border-sep p-4">
        <label className="block min-w-64 flex-1 text-sm">
          <span className="text-sec">New plan</span>
          <input
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Advent: the promised king"
            className="mt-1 w-full rounded-md border border-sep px-3 py-2 text-sm"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60"
        >
          {busy ? "…" : "Start writing"}
        </button>
        {error && <p className="w-full text-sm text-red-600">{error}</p>}
      </form>

      {plans.length === 0 ? (
        <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">
          No plans yet.
        </p>
      ) : (
        <ul className="divide-y divide-sep rounded-lg border border-sep">
          {plans.map((plan) => (
            <li key={plan.id}>
              <Link href={`/admin/reading-plans/${plan.id}`} className="block px-4 py-3 hover:bg-hover">
                <span className="block text-sm font-medium text-ink">
                  {plan.title}
                  {!plan.published && <span className="ml-2 text-xs font-normal text-ter">draft</span>}
                </span>
                <span className="block text-xs text-sec">
                  {[
                    `${plan.days} ${plan.days === 1 ? "day" : "days"}`,
                    `${plan.readers} reading`,
                    plan.series ? `with ${plan.series}` : null,
                    plan.startsOn ? `together from ${plan.startsOn}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
