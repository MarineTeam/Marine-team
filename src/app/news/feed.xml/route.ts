import { getBranding } from "@/lib/branding";
import { newsFeedXml } from "@/lib/news";
import { feedNews } from "@/lib/news-query";
import { isPluginEnabled } from "@/lib/plugins";

/**
 * The news as RSS, for feed readers and for anything — a newsletter tool, a
 * denominational aggregator — that reads one.
 *
 * Public posts only, whoever asks: a feed is read by whoever has its address,
 * and there is no session to check. Lives beside `[slug]` without clashing —
 * a static segment wins, and a slug never contains a dot.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isPluginEnabled("news"))) return new Response("Not found", { status: 404 });

  const [branding, posts] = await Promise.all([getBranding(), feedNews()]);
  const xml = newsFeedXml({
    siteName: branding.name,
    baseUrl: process.env.APP_BASE_URL ?? "http://localhost:3000",
    posts,
  });

  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
