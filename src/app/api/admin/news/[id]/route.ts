import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { recordSlugAlias } from "@/lib/content";
import { prisma } from "@/lib/db";
import { notificationFor, postState, resolvePublication, shouldNotify } from "@/lib/news";
import { safeImageSrc } from "@/lib/news-markup";
import { ensureCapability, ensureStaff } from "@/lib/permissions";
import { getPluginStates } from "@/lib/plugins";
import { notifySubscribers } from "@/lib/push";
import { slugify } from "@/lib/slug";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value === undefined ? undefined : value || null));

const patchSchema = z.object({
  title: z.string().trim().min(1, "Give it a title.").max(200).optional(),
  slug: z.string().trim().max(80).optional(),
  summary: optionalText(300),
  body: z.string().max(50_000).optional(),
  coverImageUrl: optionalText(2000).refine((value) => !value || safeImageSrc(value) !== null, {
    message: "A picture's address must start with https:// or be a path on this site.",
  }),
  byline: optionalText(120),
  published: z.boolean().optional(),
  // An instant, as the editor sends it (toISOString). Null clears the date,
  // which on a published post means "date it now".
  publishedAt: z.iso.datetime().nullish(),
  memberOnly: z.boolean().optional(),
  pinned: z.boolean().optional(),
  // Asked for by the editor only on the save that puts a post up. Never stored:
  // the decision is this save's, and `notifiedAt` records what happened.
  notify: z.boolean().optional(),
});

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_news");
    const { id } = await context.params;
    const { notify, publishedAt, published, slug: askedSlug, ...fields } = patchSchema.parse(await request.json());

    const before = await prisma.newsPost.findUnique({ where: { id } });
    if (!before) return NextResponse.json({ error: "Not found" }, { status: 404 });

    // A web address that slugifies to nothing (only punctuation) keeps the old
    // one rather than becoming empty.
    const slug = askedSlug !== undefined ? slugify(askedSlug) || before.slug : before.slug;
    if (slug !== before.slug) {
      const taken = await prisma.newsPost.findUnique({ where: { slug }, select: { id: true } });
      if (taken) throw new ApiError(409, "slug_taken", "Another post already uses that web address.");
    }

    const now = new Date();
    const publication = resolvePublication(
      before,
      { published, publishedAt: publishedAt === undefined ? undefined : publishedAt ? new Date(publishedAt) : null },
      now,
    );

    const post = await prisma.newsPost.update({
      where: { id },
      data: { ...fields, slug, ...publication },
    });

    // The old address keeps working, so a link already in a newsletter or on
    // Facebook follows the post to its new one.
    await recordSlugAlias("NEWS_POST", before.slug, post.slug, post.id);

    const { notified, notice } = await maybeNotify(before, post, Boolean(notify), now);

    await logAudit(user.email, "update", "news-post", post.id, `${post.title} · ${postState(post, now)}`);
    // The row as it now stands, claim included, so the editor doesn't hold a
    // notifiedAt that the claim has since filled in.
    return NextResponse.json({ post: notified ? { ...post, notifiedAt: now } : post, notified, notice });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Tells members the post is up, if this save is the one that put it there.
 *
 * Claimed with a conditional update before anything is sent, so two saves
 * landing together — a double-click, two people in the editor — send one
 * notification and not two. And when something stops it being sent despite
 * being asked for, the editor is told which thing, rather than left assuming
 * everybody heard.
 */
async function maybeNotify(
  before: Parameters<typeof shouldNotify>[0]["before"],
  post: { id: string; slug: string; title: string; summary: string | null; body: string; published: boolean; publishedAt: Date | null },
  requested: boolean,
  now: Date,
): Promise<{ notified: boolean; notice: string | null }> {
  if (!shouldNotify({ before, after: post, requested, now })) return { notified: false, notice: null };

  const plugins = await getPluginStates();
  if (!plugins.news) {
    return {
      notified: false,
      notice: "Nobody was notified: the News plugin is switched off, so the post isn't showing yet.",
    };
  }
  if (!plugins.notifications) {
    return { notified: false, notice: "Nobody was notified: the Notifications plugin is switched off." };
  }

  const claimed = await prisma.newsPost.updateMany({
    where: { id: post.id, notifiedAt: null },
    data: { notifiedAt: now },
  });
  if (claimed.count === 0) return { notified: false, notice: null };

  await notifySubscribers(notificationFor(post));
  return { notified: true, notice: null };
}

export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_news");
    const { id } = await context.params;
    const post = await prisma.newsPost.findUnique({ where: { id }, select: { id: true, title: true } });
    if (!post) return NextResponse.json({ error: "Not found" }, { status: 404 });

    await prisma.$transaction([
      prisma.newsPost.delete({ where: { id } }),
      // Its old addresses would resolve to nothing anyway; clearing them frees
      // them for a new post to use.
      prisma.slugAlias.deleteMany({ where: { type: "NEWS_POST", targetId: id } }),
    ]);
    await logAudit(user.email, "delete", "news-post", post.id, post.title);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
