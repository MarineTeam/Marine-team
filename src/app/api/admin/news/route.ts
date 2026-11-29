import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { listAllNews, nextNewsSlug } from "@/lib/news-query";
import { ensureCapability, ensureStaff } from "@/lib/permissions";
import { getDisplayName } from "@/lib/profile";

/**
 * Every post, and starting a new one.
 *
 * Behind `manage_news` — its own grant, because a post speaks for the church
 * in public under its name, which is a different decision from booking the
 * hall or uploading a sermon. Reachable whether or not the plugin is on, so a
 * section can be written before anybody is shown it.
 */

const createSchema = z.object({
  title: z.string().trim().min(1, "Give it a title.").max(200),
});

export async function GET() {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_news");
    return NextResponse.json({ posts: await listAllNews() });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await ensureStaff();
    await ensureCapability(user, "manage_news");
    const body = createSchema.parse(await request.json());

    const post = await prisma.newsPost.create({
      data: {
        title: body.title,
        slug: await nextNewsSlug(body.title),
        // Whoever started it, as a starting point. Taken now rather than read
        // back later, so changing a display name doesn't rewrite old posts —
        // and editable, because the person typing is often not the author.
        byline: getDisplayName(user),
      },
    });

    await logAudit(user.email, "create", "news-post", post.id, post.title);
    return NextResponse.json({ id: post.id, slug: post.slug }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
