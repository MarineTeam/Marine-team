import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NewsList } from "@/components/news-list";
import { getCurrentUser } from "@/lib/current-user";
import { currentMessages } from "@/lib/i18n/locale";
import { dateLocaleFor, pageFromParam } from "@/lib/news";
import { listNews } from "@/lib/news-query";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "News",
  description: "What's happening, and what's coming up.",
  // Lets a browser or feed reader find the feed from the page itself.
  alternates: { types: { "application/rss+xml": "/news/feed.xml" } },
};

/** The news, pinned first and then newest, a page at a time. */
export default async function NewsPage(props: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  if (!(await isPluginEnabled("news"))) notFound();
  const page = pageFromParam((await props.searchParams).page);
  const [user, { t, locale }] = await Promise.all([getCurrentUser(), currentMessages()]);
  const { posts, hasMore } = await listNews(Boolean(user), page);

  // A page past the end is a dead link, not an empty list: "no news yet" on
  // page 7 would be a lie about page 1.
  if (page > 1 && posts.length === 0) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-ink">{t.news.title}</h1>
        <p className="mt-1 text-sm text-sec">{t.news.subtitle}</p>
      </div>

      {posts.length === 0 ? (
        <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">
          {t.news.nothingYet}
        </p>
      ) : (
        <NewsList posts={posts} labels={t.news} dateLocale={dateLocaleFor(locale)} />
      )}

      {(page > 1 || hasMore) && (
        <nav aria-label="Pages" className="flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={page === 2 ? "/news" : `/news?page=${page - 1}`} className="text-accent hover:underline">
              ← {t.news.newer}
            </Link>
          ) : (
            <span />
          )}
          {hasMore && (
            <Link href={`/news?page=${page + 1}`} className="text-accent hover:underline">
              {t.news.older} →
            </Link>
          )}
        </nav>
      )}

      <p className="text-xs">
        {/* A plain link: a browser or feed reader handed an RSS address knows what to do with it. */}
        <a href="/news/feed.xml" className="text-ter hover:underline">
          {t.news.followByRss}
        </a>
      </p>
    </div>
  );
}
