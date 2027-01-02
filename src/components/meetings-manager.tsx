"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type MeetingRow = {
  id: string;
  title: string;
  when: string;
  noticeSent: boolean;
  minutesPublished: boolean;
  motions: number;
};

/** The list of meetings, and calling a new one. */
export function MeetingsManager({ meetings }: { meetings: MeetingRow[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, startsAt: startsAt ? new Date(startsAt).toISOString() : "" }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Couldn't set that meeting up.");
      router.push(`/admin/meetings/${body.meeting.id}`);
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "Couldn't set that meeting up.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={create} className="flex flex-wrap items-end gap-3 rounded-lg border border-sep p-4">
        <label className="min-w-48 flex-1 space-y-1">
          <span className="block text-sm text-sec">Meeting</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Annual members' meeting"
            className="w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm text-ink"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-sm text-sec">When</span>
          <input
            type="datetime-local"
            value={startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
            className="rounded-md border border-sep bg-transparent px-3 py-2 text-sm text-ink"
          />
        </label>
        <button type="submit" disabled={busy || !title.trim() || !startsAt} className="btn-primary rounded-md px-4 py-2 text-sm">
          Set it up
        </button>
        {error && <p className="w-full text-sm text-red-600">{error}</p>}
      </form>

      {meetings.length === 0 ? (
        <p className="text-sm text-sec">No meetings yet.</p>
      ) : (
        <ul className="divide-y divide-sep rounded-lg border border-sep">
          {meetings.map((meeting) => (
            <li key={meeting.id}>
              <Link href={`/admin/meetings/${meeting.id}`} className="block px-4 py-3 hover:bg-hover">
                <span className="block text-sm font-medium text-ink">{meeting.title}</span>
                <span className="block text-xs text-sec">
                  {[
                    meeting.when,
                    meeting.noticeSent ? "notice sent" : "notice not sent",
                    meeting.motions > 0 ? `${meeting.motions} motion${meeting.motions === 1 ? "" : "s"}` : null,
                    meeting.minutesPublished ? "minutes published" : null,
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
