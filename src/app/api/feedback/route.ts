import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api-guard";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/db";
import { clipUserAgent, redactPath, redactText } from "@/lib/feedback";
import { tellTriagers, waitingCount } from "@/lib/feedback-query";
import { currentLocale } from "@/lib/i18n/locale";
import { isPluginEnabled } from "@/lib/plugins";
import { rateLimitResponse, windowStart } from "@/lib/rate-limit";

/**
 * Telling us something: a problem, or an idea.
 *
 * Open to visitors as well as members — a crash on a public sermon page is
 * worth hearing about whoever hit it — with the one difference that a visitor
 * has no account to be answered on, and the page says so.
 *
 * Everything that could identify more than the person meant to share is
 * cleaned here, on the server, whatever the browser sent: the page is reduced
 * to its path with any secret segment replaced, an error message is redacted
 * the same way, and an idea keeps nothing technical at all.
 */

const createSchema = z
  .object({
    kind: z.enum(["PROBLEM", "IDEA"]),
    source: z.enum(["ERROR_PAGE", "FORM"]),
    body: z.string().trim().max(4000),
    path: z.string().max(2000).nullish(),
    // Bounded character classes, anchored: nothing here can backtrack.
    errorDigest: z.string().trim().regex(/^[\w-]{1,100}$/).nullish(),
    errorMessage: z.string().max(5000).nullish(),
    installed: z.boolean().nullish(),
    online: z.boolean().nullish(),
    pageVersion: z.string().trim().regex(/^[\w.-]{1,64}$/).nullish(),
  })
  .refine((report) => report.source === "ERROR_PAGE" || report.body.length > 0, {
    message: "Please write something.",
    path: ["body"],
  })
  // The error screen reports problems. An "idea" with an error attached is
  // either a mistake or somebody poking at the API.
  .refine((report) => report.source === "FORM" || report.kind === "PROBLEM", {
    message: "The error screen reports problems.",
    path: ["kind"],
  });

/** Ten a minute across the site is a crash everybody hit, or a script — either way, enough to be going on with. */
const MAX_PER_MINUTE = 10;
/** And five in ten minutes from one member, which is somebody very cross or something stuck in a loop. */
const MAX_PER_MEMBER = 5;

export async function POST(request: NextRequest) {
  try {
    if (!(await isPluginEnabled("feedback"))) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const siteWide = await rateLimitResponse(
      () => prisma.feedback.count({ where: { createdAt: { gte: windowStart(60) } } }),
      MAX_PER_MINUTE,
    );
    if (siteWide) return siteWide;

    const user = await getCurrentUser();
    if (user) {
      const mine = await rateLimitResponse(
        () => prisma.feedback.count({ where: { userId: user.id, createdAt: { gte: windowStart(600) } } }),
        MAX_PER_MEMBER,
      );
      if (mine) return mine;
    }

    const report = createSchema.parse(await request.json());
    const problem = report.kind === "PROBLEM";
    const [locale, waitingBefore] = await Promise.all([currentLocale(), waitingCount()]);

    const created = await prisma.feedback.create({
      data: {
        kind: report.kind,
        source: report.source,
        body: report.body,
        userId: user?.id ?? null,
        locale,
        // What a problem needs and an idea doesn't. Kept only where it helps.
        ...(problem
          ? {
              path: redactPath(report.path),
              errorDigest: report.source === "ERROR_PAGE" ? (report.errorDigest ?? null) : null,
              errorMessage: report.source === "ERROR_PAGE" ? redactText(report.errorMessage) : null,
              userAgent: clipUserAgent(request.headers.get("user-agent")),
              installed: report.installed ?? null,
              online: report.online ?? null,
              pageVersion: report.pageVersion ?? null,
              serverVersion: process.env.BUILD_VERSION || null,
            }
          : {}),
      },
      select: { id: true },
    });

    await tellTriagers(report.kind, waitingBefore);
    return NextResponse.json({ id: created.id, answerable: Boolean(user) }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
