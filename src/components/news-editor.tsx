"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { NewsBody } from "@/components/news-body";
import { Problem } from "@/components/load-state";
import { dateLine, postState, resolvePublication, shouldNotify } from "@/lib/news";
import { safeImageSrc } from "@/lib/news-markup";

export type EditableNewsPost = {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  body: string;
  coverImageUrl: string | null;
  byline: string | null;
  published: boolean;
  publishedAt: string | null;
  memberOnly: boolean;
  pinned: boolean;
  notifiedAt: string | null;
};

/** An ISO instant as the `datetime-local` input wants it, in this browser's zone. */
export function forInput(iso: string | null): string {
  if (!iso) return "";
  const at = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

const when = (at: Date) =>
  at.toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

type Draft = Omit<EditableNewsPost, "id" | "notifiedAt" | "publishedAt"> & { dateInput: string };

const toDraft = (post: EditableNewsPost): Draft => ({
  slug: post.slug,
  title: post.title,
  summary: post.summary,
  body: post.body,
  coverImageUrl: post.coverImageUrl,
  byline: post.byline,
  published: post.published,
  memberOnly: post.memberOnly,
  pinned: post.pinned,
  dateInput: forInput(post.publishedAt),
});

/**
 * One post: writing it, seeing it as readers will, and putting it up.
 *
 * The preview renders with the same component the post page does, so there is
 * no second opinion about what the formatting does. And the button says what
 * pressing it will do — Publish, Schedule, Take down — because "Save" on a
 * draft with Published ticked is a button that publishes, and should say so.
 */
export function NewsEditor({
  post: initial,
  pluginOn,
  notificationsOn,
}: {
  post: EditableNewsPost;
  /** Whether /news is showing at all. */
  pluginOn: boolean;
  /** Whether members can be notified at all. */
  notificationsOn: boolean;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState<Draft>(() => toDraft(initial));
  const [notify, setNotify] = useState(true);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(toDraft(saved)), [draft, saved]);

  // Closing the tab on an unsaved post asks first. A volunteer who has typed
  // the whole newsletter and then closes the laptop should get one chance.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setMessage(null);
  }

  // The date is sent only when somebody changed it. Sending the field back
  // untouched would round a live post's time to the minute on every save —
  // and sending it empty on a published post means "date it now".
  const dateChanged = draft.dateInput !== forInput(saved.publishedAt);
  const chosenDate = dateChanged ? (draft.dateInput ? new Date(draft.dateInput) : null) : undefined;

  const now = new Date();
  const before = {
    published: saved.published,
    publishedAt: saved.publishedAt ? new Date(saved.publishedAt) : null,
    notifiedAt: saved.notifiedAt ? new Date(saved.notifiedAt) : null,
  };
  const after = resolvePublication(before, { published: draft.published, publishedAt: chosenDate }, now);
  const stateBefore = postState(before, now);
  const stateAfter = postState(after, now);
  const offerNotify = shouldNotify({ before, after, requested: true, now });

  const action =
    stateAfter === "live" && stateBefore !== "live"
      ? "Publish now"
      : stateAfter === "scheduled" && (stateBefore !== "scheduled" || dateChanged)
        ? "Schedule"
        : stateBefore !== "draft" && stateAfter === "draft"
          ? "Take down"
          : stateAfter === "draft"
            ? "Save draft"
            : "Save changes";

  const coverProblem = draft.coverImageUrl && !safeImageSrc(draft.coverImageUrl);

  async function save() {
    if (action === "Take down" && !window.confirm("Take this post down? It stays here as a draft.")) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/news/${saved.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draft.title,
          slug: draft.slug,
          summary: draft.summary,
          body: draft.body,
          coverImageUrl: draft.coverImageUrl,
          byline: draft.byline,
          published: draft.published,
          memberOnly: draft.memberOnly,
          pinned: draft.pinned,
          ...(chosenDate !== undefined ? { publishedAt: chosenDate ? chosenDate.toISOString() : null } : {}),
          ...(offerNotify ? { notify } : {}),
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Couldn't save that.");

      const next: EditableNewsPost = {
        ...body.post,
        publishedAt: body.post.publishedAt ?? null,
        notifiedAt: body.post.notifiedAt ?? null,
      };
      setSaved(next);
      // Taken from the answer, not kept from the form: the server is what
      // fills in the date on first publish and tidies the web address.
      setDraft(toDraft(next));
      const state = postState({ published: next.published, publishedAt: next.publishedAt ? new Date(next.publishedAt) : null });
      setMessage(
        body.notice ??
          (body.notified
            ? "Published, and members have been told."
            : state === "live" && stateBefore !== "live"
              ? "Published."
              : state === "scheduled"
                ? `Scheduled for ${when(new Date(next.publishedAt!))}.`
                : "Saved."),
      );
      router.refresh();
    } catch (thrown) {
      setError(thrown instanceof Error ? thrown.message : "Couldn't save that.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete “${saved.title}” for good? This can't be undone.`)) return;
    const response = await fetch(`/api/admin/news/${saved.id}`, { method: "DELETE" });
    if (response.ok) router.push("/admin/news");
    else setError("Couldn't delete that.");
  }

  const field = "mt-1 w-full rounded-md border border-sep bg-transparent px-3 py-2 text-sm";

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-lg border border-sep p-4">
        <label className="block text-sm">
          <span className="text-sec">Title</span>
          <input value={draft.title} onChange={(e) => set("title", e.target.value)} className={field} />
        </label>
        <label className="block text-sm">
          <span className="text-sec">Summary (optional)</span>
          <textarea
            rows={2}
            value={draft.summary ?? ""}
            onChange={(e) => set("summary", e.target.value || null)}
            className={field}
            maxLength={300}
          />
          <span className="mt-1 block text-xs text-ter">
            A sentence or two, shown under the title, in the list, in link previews and in the notification.
            Left empty, the opening of the post is used.
          </span>
        </label>

        <div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-sec">Post</span>
            <div role="tablist" className="flex gap-1 text-xs">
              {(["write", "preview"] as const).map((name) => (
                <button
                  key={name}
                  type="button"
                  role="tab"
                  aria-selected={tab === name}
                  onClick={() => setTab(name)}
                  className={`rounded-md px-2 py-1 ${tab === name ? "bg-chip font-medium text-ink" : "text-sec hover:bg-hover"}`}
                >
                  {name === "write" ? "Write" : "Preview"}
                </button>
              ))}
            </div>
          </div>
          {tab === "write" ? (
            <>
              <textarea
                aria-label="Post"
                rows={16}
                value={draft.body}
                onChange={(e) => set("body", e.target.value)}
                className={`${field} font-mono leading-relaxed`}
              />
              <details className="mt-1 text-xs text-ter">
                <summary className="cursor-pointer">Formatting</summary>
                <ul className="mt-1 space-y-0.5 pl-4">
                  <li>
                    <code>## Heading</code> and <code>### Smaller heading</code>
                  </li>
                  <li>
                    <code>**bold**</code> and <code>*italic*</code>
                  </li>
                  <li>
                    <code>[words](https://…)</code> for a link — a bare https:// address links itself
                  </li>
                  <li>
                    <code>- item</code> or <code>1. item</code> for a list, <code>&gt; quote</code> for a quotation
                  </li>
                  <li>
                    <code>![what it shows](https://…)</code> on its own line for a picture
                  </li>
                  <li>A blank line starts a new paragraph; a single line break is kept as it is.</li>
                </ul>
              </details>
            </>
          ) : (
            <div className="mt-1 space-y-4 rounded-md border border-sep p-4" aria-label="Preview">
              <div className="space-y-1">
                <p className="text-2xl font-bold tracking-tight text-ink">{draft.title || "Untitled"}</p>
                {draft.summary && <p className="text-base text-sec">{draft.summary}</p>}
                <p className="text-xs text-ter">
                  {[after.publishedAt ? dateLine(after.publishedAt) : "Not published yet", draft.byline]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {draft.coverImageUrl && !coverProblem && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={draft.coverImageUrl} alt="" className="w-full rounded-lg border border-sep" />
              )}
              {draft.body.trim() ? (
                <NewsBody source={draft.body} />
              ) : (
                <p className="text-sm text-ter">Nothing written yet.</p>
              )}
            </div>
          )}
        </div>

        <label className="block text-sm">
          <span className="text-sec">Cover picture (optional)</span>
          <input
            value={draft.coverImageUrl ?? ""}
            onChange={(e) => set("coverImageUrl", e.target.value.trim() || null)}
            placeholder="https://…"
            className={field}
          />
          <span className={`mt-1 block text-xs ${coverProblem ? "text-red-600" : "text-ter"}`}>
            {coverProblem
              ? "A picture's address must start with https:// or be a path on this site."
              : "The address of a picture already online. Without one, the post's first picture is used in the list."}
          </span>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="text-sec">By</span>
            <input
              value={draft.byline ?? ""}
              onChange={(e) => set("byline", e.target.value || null)}
              placeholder="Who it's from"
              className={field}
            />
          </label>
          <label className="block text-sm">
            <span className="text-sec">Web address</span>
            <input value={draft.slug} onChange={(e) => set("slug", e.target.value)} className={field} />
            <span className="mt-1 block text-xs text-ter">
              /news/{draft.slug}
              {stateBefore === "live" && draft.slug !== saved.slug && " — the old address will still work"}
            </span>
          </label>
        </div>
      </section>

      <section className="space-y-3 rounded-lg border border-sep p-4">
        <fieldset className="flex flex-wrap gap-4 text-sm">
          <legend className="sr-only">Status</legend>
          <label className="flex items-center gap-2">
            <input type="radio" checked={!draft.published} onChange={() => set("published", false)} />
            Draft
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={draft.published} onChange={() => set("published", true)} />
            Published
          </label>
        </fieldset>

        <label className="block text-sm">
          {/* `block`, unlike the other labels: this input isn't full-width, so
              an inline label would sit beside it rather than above. */}
          <span className="block text-sec">Date</span>
          <input
            type="datetime-local"
            value={draft.dateInput}
            onChange={(e) => set("dateInput", e.target.value)}
            className={`${field} sm:w-auto`}
          />
          <span className="mt-1 block text-xs text-ter">
            The date shown on the post. Leave it empty to use the moment you publish; set a time still to come to
            schedule it.
          </span>
        </label>

        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={draft.pinned} onChange={(e) => set("pinned", e.target.checked)} />
            Pin to the top
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={draft.memberOnly}
              onChange={(e) => set("memberOnly", e.target.checked)}
            />
            Members only
          </label>
        </div>

        {offerNotify && (
          <div className="rounded-md bg-chip px-3 py-2 text-sm">
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={notify}
                onChange={(e) => setNotify(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Tell members it&apos;s up
                <span className="block text-xs text-sec">
                  A notification on their phones, an email to those who asked for them, and a copy in their inbox.
                  Sent once, now — never again for this post.
                </span>
              </span>
            </label>
            {notify && !pluginOn && (
              <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                The News plugin is off, so nobody will be told until the post can be seen.
              </p>
            )}
            {notify && pluginOn && !notificationsOn && (
              <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                The Notifications plugin is off, so nobody will be told.
              </p>
            )}
          </div>
        )}
        {stateAfter === "scheduled" && !saved.notifiedAt && (
          <p className="text-xs text-ter">
            Goes up {when(after.publishedAt!)}, quietly: nobody is notified when a scheduled post goes up, because
            this site&apos;s scheduled jobs run once a day and the message could arrive hours late. To tell members,
            publish it at the time it should go up.
          </p>
        )}
      </section>

      {error && <Problem>{error}</Problem>}
      {message && (
        <p className="text-sm text-sec" role="status">
          {message}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={busy || !draft.title.trim() || Boolean(coverProblem)}
          className="btn-primary rounded-md px-4 py-2 text-sm text-white disabled:opacity-60"
        >
          {busy ? "Saving…" : action}
        </button>
        {stateBefore === "live" && (
          <a href={`/news/${saved.slug}`} className="text-sm text-accent hover:underline">
            View post
          </a>
        )}
        {dirty && !busy && <span className="text-xs text-ter">Unsaved changes</span>}
        <button type="button" onClick={remove} className="ml-auto text-sm text-red-600 hover:underline">
          Delete
        </button>
      </div>
    </div>
  );
}
