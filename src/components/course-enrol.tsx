"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

/** Signing up to a course, or leaving it, and where somebody stands once they're on it. */
export function CourseEnrol({
  slug,
  signedIn,
  enrolled,
  finished,
  canEnrol,
  whyNot,
  placesLeft,
  progress,
}: {
  slug: string;
  signedIn: boolean;
  enrolled: boolean;
  finished: boolean;
  canEnrol: boolean;
  whyNot: string | null;
  placesLeft: number | null;
  progress: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(method: "POST" | "DELETE") {
    if (method === "DELETE" && !window.confirm("Leave this course?")) return;
    setBusy(true);
    setError(null);
    const response = await fetch(`/api/courses/${slug}/enrol`, { method });
    const body = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(body.error ?? "That didn't work. Try again.");
      return;
    }
    router.refresh();
  }

  if (finished) {
    return (
      <p className="rounded-lg border border-sep bg-chip px-4 py-3 text-sm text-ink">
        You&apos;ve finished this course. Well done.
      </p>
    );
  }

  if (enrolled) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sep px-4 py-3">
        <div>
          <p className="text-sm font-medium text-ink">You&apos;re on this course.</p>
          {progress && <p className="text-xs text-sec">{progress}</p>}
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => send("DELETE")}
          className="rounded-md border border-sep px-3 py-1.5 text-sm text-sec hover:bg-hover disabled:opacity-60"
        >
          Leave
        </button>
      </div>
    );
  }

  if (!canEnrol) {
    return whyNot ? <p className="rounded-lg border border-sep bg-chip px-4 py-3 text-sm text-sec">{whyNot}</p> : null;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sep px-4 py-3">
      <div>
        <p className="text-sm text-ink">
          {placesLeft === null ? "Open for sign-up." : `${placesLeft} ${placesLeft === 1 ? "place" : "places"} left.`}
        </p>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
      {signedIn ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => send("POST")}
          className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60"
        >
          Sign up
        </button>
      ) : (
        <Link
          href={`/auth/login?returnTo=${encodeURIComponent(`/courses/${slug}`)}`}
          className="btn-primary rounded-md px-3 py-1.5 text-sm text-white"
        >
          Sign in to sign up
        </Link>
      )}
    </div>
  );
}
