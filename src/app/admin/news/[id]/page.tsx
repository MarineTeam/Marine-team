import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { NewsEditor } from "@/components/news-editor";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/db";
import { hasCapability } from "@/lib/permissions";
import { getPluginStates } from "@/lib/plugins";

export const dynamic = "force-dynamic";

/**
 * One post. Checks the grant itself rather than leaving it to the API: this
 * page reads the post on the server, and an unpublished draft is exactly what
 * a staff member without the grant shouldn't be shown.
 */
export default async function AdminNewsPostPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const user = await getCurrentUser();
  if (!user) redirect(`/auth/login?returnTo=/admin/news/${id}`);
  if (!(await hasCapability(user, "manage_news"))) {
    return <p className="text-sm text-zinc-500">You don&apos;t have access to this.</p>;
  }

  const [post, plugins] = await Promise.all([prisma.newsPost.findUnique({ where: { id } }), getPluginStates()]);
  if (!post) notFound();

  return (
    <div className="space-y-4">
      <p className="text-sm">
        <Link href="/admin/news" className="text-accent hover:underline">
          ← News
        </Link>
      </p>
      <h1 className="text-lg font-semibold text-ink">{post.title}</h1>
      <NewsEditor
        post={{
          id: post.id,
          slug: post.slug,
          title: post.title,
          summary: post.summary,
          body: post.body,
          coverImageUrl: post.coverImageUrl,
          byline: post.byline,
          published: post.published,
          publishedAt: post.publishedAt?.toISOString() ?? null,
          memberOnly: post.memberOnly,
          pinned: post.pinned,
          notifiedAt: post.notifiedAt?.toISOString() ?? null,
        }}
        pluginOn={plugins.news}
        notificationsOn={plugins.notifications}
      />
    </div>
  );
}
