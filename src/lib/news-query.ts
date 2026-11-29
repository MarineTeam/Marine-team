import { prisma } from "@/lib/db";
import { NEWS_PAGE_SIZE, visibleWhere } from "@/lib/news";
import { uniqueSlug } from "@/lib/slug";

/**
 * Reading news posts.
 *
 * Every public read here filters through `visibleWhere`, so "is it up, and
 * may this person see it" is decided in one place for the list, the homepage
 * row, the feed and the sitemap alike. The post page asks the same question of
 * a single row with `isVisibleTo`, and a test keeps the two in step.
 */

/** What a list needs: everything but nothing it doesn't. The body is here for the excerpt and picture fallbacks. */
const listShape = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  body: true,
  coverImageUrl: true,
  byline: true,
  publishedAt: true,
  memberOnly: true,
  pinned: true,
} as const;

/**
 * One page of /news: pinned first, then newest.
 *
 * `id` breaks ties so two posts published in the same instant (an import, a
 * double-click) always come back in the same order, and page two never repeats
 * a post from page one.
 */
export async function listNews(signedIn: boolean, page: number) {
  const rows = await prisma.newsPost.findMany({
    where: visibleWhere(signedIn),
    orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * NEWS_PAGE_SIZE,
    // One more than a page, to know whether there is another without counting.
    take: NEWS_PAGE_SIZE + 1,
    select: listShape,
  });
  return { posts: rows.slice(0, NEWS_PAGE_SIZE), hasMore: rows.length > NEWS_PAGE_SIZE };
}

/** The newest few, pinned first — for the homepage row. */
export async function latestNews(signedIn: boolean, take = 3) {
  return prisma.newsPost.findMany({
    where: visibleWhere(signedIn),
    orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }, { id: "desc" }],
    take,
    select: listShape,
  });
}

/** The newest few other than this one, by date alone — for "More news" under a post. */
export async function moreNews(signedIn: boolean, excludeId: string, take = 3) {
  return prisma.newsPost.findMany({
    where: { ...visibleWhere(signedIn), id: { not: excludeId } },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take,
    select: { slug: true, title: true, publishedAt: true },
  });
}

/** A post by its address, whatever its state. The caller decides who may see it. */
export async function getNewsPostBySlug(slug: string) {
  return prisma.newsPost.findUnique({ where: { slug } });
}

/**
 * The post a renamed address used to belong to, or null.
 *
 * Returns enough to check visibility, not just the new address: redirecting
 * first and 404ing after would tell somebody holding an old link what a post
 * that has since become a draft, or members-only, is now called.
 */
export async function resolveNewsSlugAlias(oldSlug: string) {
  const alias = await prisma.slugAlias.findUnique({
    where: { type_oldSlug: { type: "NEWS_POST", oldSlug } },
  });
  if (!alias) return null;
  return prisma.newsPost.findUnique({
    where: { id: alias.targetId },
    select: { slug: true, published: true, publishedAt: true, memberOnly: true },
  });
}

/**
 * What the RSS feed carries: public posts only, newest first.
 *
 * Never pinned-first — a feed reader sorts by date itself, and a pinned post
 * at the top of the XML is just an old post claiming to be new. Never a
 * members-only post either, since a feed is read by whoever has the address.
 */
export async function feedNews(take = 30) {
  return prisma.newsPost.findMany({
    where: visibleWhere(false),
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take,
    select: { slug: true, title: true, summary: true, body: true, byline: true, publishedAt: true, updatedAt: true },
  });
}

/** Public posts for the sitemap. Members-only ones stay out, as they stay out of search engines. */
export async function sitemapNews() {
  return prisma.newsPost.findMany({
    where: visibleWhere(false),
    orderBy: { publishedAt: "desc" },
    select: { slug: true, updatedAt: true },
  });
}

/**
 * Every post, for whoever writes them: drafts and scheduled ones first (the
 * ones somebody is still working on), then the rest newest first.
 */
export async function listAllNews() {
  return prisma.newsPost.findMany({
    orderBy: [{ publishedAt: { sort: "desc", nulls: "first" } }, { updatedAt: "desc" }],
    select: {
      id: true,
      slug: true,
      title: true,
      byline: true,
      published: true,
      publishedAt: true,
      memberOnly: true,
      pinned: true,
      notifiedAt: true,
      updatedAt: true,
    },
  });
}

export async function nextNewsSlug(title: string): Promise<string> {
  const taken = await prisma.newsPost.findMany({ select: { slug: true } });
  return uniqueSlug(
    title,
    taken.map((post) => post.slug),
    "post",
  );
}
