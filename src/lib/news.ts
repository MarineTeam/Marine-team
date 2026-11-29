import type { Prisma } from "@prisma/client";
import { truncateDescription } from "@/lib/seo";
import { firstImage, parseNewsBody, plainText } from "@/lib/news-markup";

/**
 * News: the rules, apart from the database.
 *
 * Three questions carry this feature, and each is answered in exactly one
 * place below so the list, the post, the feed, the sitemap, the homepage row
 * and the admin screen cannot come to different answers:
 *
 *  - **Is it up?** A post is up when it is published *and* its date has come.
 *    `postState` answers that for one post in memory, `visibleWhere` asks the
 *    same thing of the database, and a test holds the two together — a post
 *    that the list shows and its own page 404s is the bug this prevents.
 *
 *  - **What date does it carry?** The moment it was first published, unless
 *    somebody chose one. Fixing a typo the next morning must not move a post
 *    to the top of the list as though it were news again.
 *
 *  - **Does anybody get told?** Once, at the moment pressing Publish puts it
 *    up — and never for a scheduled post going up by itself. That second half
 *    is not an oversight: this site's scheduled jobs run once a day (see
 *    cron.test.ts for why that is a hard limit), so a scheduled post's
 *    notification could arrive up to a day after the post did. "Service moved
 *    to the hall this morning" arriving in the afternoon is worse than no
 *    notification, so a scheduled post goes up quietly and the editor says so.
 */

export type NewsPostState = "draft" | "scheduled" | "live";

type Publication = { published: boolean; publishedAt: Date | null };

/** Where a post stands right now. The in-memory twin of `visibleWhere`. */
export function postState(post: Publication, now: Date = new Date()): NewsPostState {
  // Published with no date can't be produced by resolvePublication, and the
  // database filter can't match it (NULL is never <= now), so it is a draft
  // here too rather than the one post the two disagree about.
  if (!post.published || !post.publishedAt) return "draft";
  return post.publishedAt.getTime() > now.getTime() ? "scheduled" : "live";
}

/**
 * Whether this viewer may read this post.
 *
 * A members-only post is simply absent for a visitor — not forbidden. A 403
 * would confirm that a post with that title exists, and the title is often
 * the sensitive part ("Pastoral update: the Hendersons").
 */
export function isVisibleTo(
  post: Publication & { memberOnly: boolean },
  signedIn: boolean,
  now: Date = new Date(),
): boolean {
  return postState(post, now) === "live" && (signedIn || !post.memberOnly);
}

/**
 * Every post this viewer may read, as a database filter.
 *
 * Must agree with `isVisibleTo` for every post — see the test that runs both
 * over the same rows.
 */
export function visibleWhere(signedIn: boolean, now: Date = new Date()): Prisma.NewsPostWhereInput {
  return {
    published: true,
    publishedAt: { lte: now },
    ...(signedIn ? {} : { memberOnly: false }),
  };
}

/**
 * What a save leaves the post's publication as.
 *
 * Publishing with no date dates it now, once: after that the date is set, so
 * later saves leave it where it is. Clearing the date on a published post is
 * how somebody says "date it now" deliberately, and it does that. Taking a
 * post down keeps its date, so putting it back up doesn't make it new again.
 */
export function resolvePublication(
  before: Publication,
  change: { published?: boolean; publishedAt?: Date | null },
  now: Date = new Date(),
): Publication {
  const published = change.published ?? before.published;
  const chosen = change.publishedAt !== undefined ? change.publishedAt : before.publishedAt;
  return { published, publishedAt: published && !chosen ? now : chosen };
}

/**
 * Whether this save should tell members the post is up.
 *
 * All four have to hold: somebody asked; the post is up after the save; it was
 * not up before it (so editing a live post never notifies, and nor does a
 * scheduled post whose time has passed — see the note at the top); and nobody
 * has been told about it before, ever.
 */
export function shouldNotify(input: {
  before: Publication & { notifiedAt: Date | null };
  after: Publication;
  requested: boolean;
  now?: Date;
}): boolean {
  const now = input.now ?? new Date();
  return (
    input.requested &&
    input.before.notifiedAt === null &&
    postState(input.before, now) !== "live" &&
    postState(input.after, now) === "live"
  );
}

/** What a list, a feed or a notification says a post is about, when it doesn't say itself. */
export function excerptOf(post: { summary: string | null; body: string }, max = 200): string {
  const summary = post.summary?.trim();
  if (summary) return summary;
  return truncateDescription(plainText(parseNewsBody(post.body)), max);
}

/** The picture a post is shown with in a list or a link preview: its cover, else its first picture. */
export function pictureOf(post: { coverImageUrl: string | null; body: string }): string | null {
  return post.coverImageUrl || firstImage(parseNewsBody(post.body))?.src || null;
}

/**
 * What members are sent when a post goes up.
 *
 * The title and the post's own summary, both of which the writer chose to
 * show the world. A members-only post is still only sent to members — every
 * channel `notifySubscribers` uses reaches accounts, never visitors.
 */
export function notificationFor(post: { slug: string; title: string; summary: string | null; body: string }) {
  return { title: post.title, body: excerptOf(post, 140) || "New on the news page.", url: newsPath(post.slug) };
}

export function newsPath(slug: string): string {
  return `/news/${slug}`;
}

/** Posts per page of /news. Enough to scroll, few enough that page two exists to mean "older". */
export const NEWS_PAGE_SIZE = 10;

/**
 * The page number asked for in `?page=`, or 1.
 *
 * Anything that isn't a whole number from 1 up is page 1 rather than an error:
 * a mangled link in a newsletter should still land somewhere useful.
 */
export function pageFromParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^\d{1,6}$/.test(raw)) return 1;
  return Math.max(1, Number(raw));
}

/**
 * The date line under a post's title — "Sunday 1 December 2026".
 *
 * A date and no time: a post is from a day, and the minute somebody pressed
 * Publish is not news. In the server's zone, as an event's date is — the app
 * has no site-wide zone setting, and inventing one for this alone would make
 * news and events disagree about what day it is.
 */
export function dateLine(at: Date, locale = "en-GB"): string {
  return at.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/** The `toLocaleDateString` locale for each language the app speaks — British English, as everywhere else here. */
export function dateLocaleFor(locale: string): string {
  return locale === "es" ? "es-ES" : "en-GB";
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

type FeedPost = {
  slug: string;
  title: string;
  summary: string | null;
  body: string;
  byline: string | null;
  publishedAt: Date | null;
};

/**
 * The RSS 2.0 document for /news/feed.xml.
 *
 * Carries the excerpt, not the whole post: a feed reader shows plain text or
 * HTML, and the post is neither — rendering it to HTML for the feed's sake
 * would be the one place this app produced HTML from what somebody typed. The
 * link takes a reader to the real thing. What goes in is the caller's choice;
 * the caller passes public posts only (see feedNews).
 */
export function newsFeedXml(input: { siteName: string; baseUrl: string; posts: readonly FeedPost[] }): string {
  const { siteName, baseUrl, posts } = input;
  const newest = posts.find((post) => post.publishedAt)?.publishedAt;

  const items = posts
    .map((post) => {
      const url = `${baseUrl}${newsPath(post.slug)}`;
      const description = excerptOf(post, 400);
      return [
        "    <item>",
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(url)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(url)}</guid>`,
        post.publishedAt ? `      <pubDate>${post.publishedAt.toUTCString()}</pubDate>` : null,
        post.byline ? `      <dc:creator>${escapeXml(post.byline)}</dc:creator>` : null,
        description ? `      <description>${escapeXml(description)}</description>` : null,
        "    </item>",
      ]
        .filter((line): line is string => line !== null)
        .join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    "  <channel>",
    `    <title>${escapeXml(`${siteName} — News`)}</title>`,
    `    <link>${escapeXml(`${baseUrl}/news`)}</link>`,
    `    <atom:link href="${escapeXml(`${baseUrl}/news/feed.xml`)}" rel="self" type="application/rss+xml" />`,
    `    <description>${escapeXml(`News from ${siteName}`)}</description>`,
    newest ? `    <lastBuildDate>${newest.toUTCString()}</lastBuildDate>` : null,
    items || null,
    "  </channel>",
    "</rss>",
    "",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}
