import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { NewsBody } from "@/components/news-body";
import { ShareButtons } from "@/components/share-buttons";
import { getBranding } from "@/lib/branding";
import { getCurrentUser } from "@/lib/current-user";
import { format } from "@/lib/i18n";
import { currentMessages } from "@/lib/i18n/locale";
import { jsonLdScriptProps } from "@/lib/json-ld";
import { dateLine, dateLocaleFor, excerptOf, isVisibleTo, newsPath, pictureOf } from "@/lib/news";
import { getNewsPostBySlug, moreNews, resolveNewsSlugAlias } from "@/lib/news-query";
import { getPluginStates, isPluginEnabled } from "@/lib/plugins";
import { siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

/** A path on this site made absolute, for the places (JSON-LD) that have no metadataBase. */
const absolute = (url: string) => (url.startsWith("/") ? siteUrl(url) : url);

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await props.params;
  const [post, user, on] = await Promise.all([getNewsPostBySlug(slug), getCurrentUser(), isPluginEnabled("news")]);
  // Says nothing about a post this viewer can't read — not even its title.
  if (!on || !post || !isVisibleTo(post, Boolean(user))) return { title: "News" };

  const description = excerptOf(post, 155) || undefined;
  const picture = pictureOf(post);
  return {
    title: post.title,
    description,
    alternates: {
      canonical: newsPath(post.slug),
      types: { "application/rss+xml": "/news/feed.xml" },
    },
    openGraph: {
      type: "article",
      title: post.title,
      description,
      publishedTime: post.publishedAt?.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
      ...(post.byline ? { authors: [post.byline] } : {}),
      ...(picture ? { images: [picture] } : {}),
    },
    // Members-only posts are listed to members and nobody else; keeping them
    // out of search results is the other half of that.
    ...(post.memberOnly ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function NewsPostPage(props: { params: Promise<{ slug: string }> }) {
  if (!(await isPluginEnabled("news"))) notFound();
  const { slug } = await props.params;
  const [post, user, { t, locale }] = await Promise.all([
    getNewsPostBySlug(slug),
    getCurrentUser(),
    currentMessages(),
  ]);
  const signedIn = Boolean(user);

  if (!post) {
    // A renamed post: follow it to its new address, but only if this viewer
    // could read it there.
    const renamed = await resolveNewsSlugAlias(slug);
    if (renamed && isVisibleTo(renamed, signedIn)) permanentRedirect(newsPath(renamed.slug));
    notFound();
  }
  // Not a 403. A draft, a scheduled post and a members-only post seen by a
  // visitor are all indistinguishable from a post that doesn't exist, or the
  // title — often the sensitive part — leaks.
  if (!isVisibleTo(post, signedIn)) notFound();

  const [more, plugins, branding] = await Promise.all([moreNews(signedIn, post.id), getPluginStates(), getBranding()]);
  const dateLocale = dateLocaleFor(locale);
  const picture = pictureOf(post);

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: post.title,
    ...(post.publishedAt ? { datePublished: post.publishedAt.toISOString() } : {}),
    dateModified: post.updatedAt.toISOString(),
    ...(post.byline ? { author: { "@type": "Person", name: post.byline } } : {}),
    ...(picture ? { image: [absolute(picture)] } : {}),
    mainEntityOfPage: siteUrl(newsPath(post.slug)),
    publisher: { "@type": "Organization", name: branding.name },
  };

  return (
    <article className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      {/* Structured data only for a post anyone may read: it exists for search
          engines, which a members-only post is kept away from. */}
      {!post.memberOnly && <script {...jsonLdScriptProps(articleJsonLd)} />}

      <p className="text-sm">
        <Link href="/news" className="text-accent hover:underline">
          ← {t.news.title}
        </Link>
      </p>

      <header className="space-y-2">
        {post.memberOnly && (
          <p>
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
              {t.news.membersOnly}
            </span>
          </p>
        )}
        <h1 className="text-3xl font-bold tracking-tight text-balance text-ink">{post.title}</h1>
        {post.summary && <p className="text-lg text-sec">{post.summary}</p>}
        <p className="text-sm text-ter">
          {post.publishedAt && <time dateTime={post.publishedAt.toISOString()}>{dateLine(post.publishedAt, dateLocale)}</time>}
          {post.publishedAt && post.byline && " · "}
          {post.byline && format(t.news.by, { name: post.byline })}
        </p>
      </header>

      {post.coverImageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={post.coverImageUrl} alt="" className="w-full rounded-xl border border-sep object-cover" />
      )}

      <NewsBody source={post.body} />

      {/* A members-only post shared to Facebook is a link nobody there can open. */}
      {plugins["social-share"] && !post.memberOnly && (
        <div className="border-t border-sep pt-4">
          <ShareButtons title={post.title} path={newsPath(post.slug)} />
        </div>
      )}

      {more.length > 0 && (
        <section className="space-y-2 border-t border-sep pt-6">
          <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">{t.news.moreNews}</h2>
          <ul className="space-y-2">
            {more.map((other) => (
              <li key={other.slug} className="text-sm">
                <Link href={newsPath(other.slug)} className="font-medium text-ink hover:underline">
                  {other.title}
                </Link>
                {other.publishedAt && (
                  <span className="block text-xs text-ter">{dateLine(other.publishedAt, dateLocale)}</span>
                )}
              </li>
            ))}
          </ul>
          <p className="pt-1 text-sm">
            <Link href="/news" className="text-accent hover:underline">
              {t.news.allNews} →
            </Link>
          </p>
        </section>
      )}
    </article>
  );
}
