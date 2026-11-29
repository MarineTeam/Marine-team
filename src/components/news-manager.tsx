"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoadState } from "@/components/load-state";
import { postState, type NewsPostState } from "@/lib/news";

type AdminPost = {
  id: string;
  slug: string;
  title: string;
  byline: string | null;
  published: boolean;
  publishedAt: string | null;
  memberOnly: boolean;
  pinned: boolean;
  notifiedAt: string | null;
  updatedAt: string;
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

/** What a post's row says about where it stands. */
export function describeState(state: NewsPostState, publishedAt: string | null): string {
  if (state === "draft") return "Draft";
  if (state === "scheduled") return `Scheduled for ${when(publishedAt!)}`;
  return `Published ${when(publishedAt!)}`;
}

/** Every post: the ones still being worked on first, then the rest newest first. */
export function NewsManager() {
  const router = useRouter();
  const [posts, setPosts] = useState<AdminPost[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const response = await fetch("/api/admin/news").catch(() => null);
      if (cancelled) return;
      if (response?.ok) setPosts((await response.json()).posts);
      else setLoadError("Couldn't load the news posts.");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function create(formEvent: React.FormEvent) {
    formEvent.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Couldn't start that post.");
      // Straight into the editor: a title on its own is not a post.
      router.push(`/admin/news/${body.id}`);
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "Couldn't start that post.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={create} className="flex flex-wrap items-end gap-2 rounded-lg border border-sep p-3">
        <label className="min-w-[14rem] flex-1 text-sm">
          <span className="block text-sec">Title</span>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Christmas services"
            className="mt-1 w-full rounded-md border border-sep px-3 py-1.5"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="btn-primary rounded-md px-3 py-1.5 text-sm text-white disabled:opacity-60"
        >
          {busy ? "Starting…" : "Write a post"}
        </button>
        {error && (
          <p className="w-full text-xs text-red-600" role="alert">
            {error}
          </p>
        )}
      </form>

      {posts === null ? (
        <LoadState error={loadError} />
      ) : posts.length === 0 ? (
        <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">
          No posts yet. Start one above — it stays a draft until you publish it.
        </p>
      ) : (
        <ul className="divide-y divide-sep rounded-lg border border-sep">
          {posts.map((post) => {
            const state = postState({
              published: post.published,
              publishedAt: post.publishedAt ? new Date(post.publishedAt) : null,
            });
            return (
              <li key={post.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <Link href={`/admin/news/${post.id}`} className="text-sm font-medium hover:underline">
                    {post.title}
                  </Link>
                  <p className="text-xs text-sec">
                    <span className={state === "live" ? "" : "font-medium text-amber-700 dark:text-amber-400"}>
                      {describeState(state, post.publishedAt)}
                    </span>
                    {post.byline && ` · ${post.byline}`}
                    {post.pinned && " · pinned"}
                    {post.memberOnly && " · members only"}
                  </p>
                </div>
                {state === "live" && (
                  <a href={`/news/${post.slug}`} className="shrink-0 text-xs text-accent hover:underline">
                    View
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
