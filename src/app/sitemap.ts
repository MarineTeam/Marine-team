import type { MetadataRoute } from "next";
import { getSitemapData } from "@/lib/content";
import { sitemapNews } from "@/lib/news-query";
import { isPluginEnabled } from "@/lib/plugins";

// Queries the DB, which isn't reachable at build time in this app (see the
// same reasoning in the root layout) — force this to render per-request.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.APP_BASE_URL ?? "http://localhost:3000";
  const [{ categories, series, videos, tags, speakers, scriptureBooks }, newsOn] = await Promise.all([
    getSitemapData(),
    isPluginEnabled("news"),
  ]);
  // Public posts only; members-only ones are kept out of search engines.
  const news = newsOn ? await sitemapNews() : [];

  return [
    { url: baseUrl, changeFrequency: "daily", priority: 1 },
    ...categories.map((c) => ({
      url: `${baseUrl}/categories/${c.slug}`,
      lastModified: c.updatedAt,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
    ...series.map((s) => ({
      url: `${baseUrl}/series/${s.slug}`,
      lastModified: s.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...videos.map((v) => ({
      url: `${baseUrl}/videos/${v.slug}`,
      lastModified: v.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    ...tags.map((tag) => ({
      url: `${baseUrl}/tags/${encodeURIComponent(tag)}`,
      changeFrequency: "weekly" as const,
      priority: 0.3,
    })),
    ...speakers.map((s) => ({
      url: `${baseUrl}/speakers/${s.slug}`,
      lastModified: s.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.4,
    })),
    ...scriptureBooks.map((book) => ({
      url: `${baseUrl}/scripture/${encodeURIComponent(book)}`,
      changeFrequency: "weekly" as const,
      priority: 0.3,
    })),
    { url: `${baseUrl}/live`, changeFrequency: "hourly" as const, priority: 0.5 },
    ...(newsOn ? [{ url: `${baseUrl}/news`, changeFrequency: "daily" as const, priority: 0.6 }] : []),
    ...news.map((post) => ({
      url: `${baseUrl}/news/${post.slug}`,
      lastModified: post.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
  ];
}
