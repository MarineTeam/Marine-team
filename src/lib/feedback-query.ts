import type { FeedbackKind, FeedbackStatus } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { prisma } from "@/lib/db";
import {
  askerCount,
  asSeenByReporter,
  describeDevice,
  duplicateTarget,
  fromOlderBuild,
  recipientsOf,
  replyNotification,
  shouldTellReporters,
  shouldTellTriagers,
} from "@/lib/feedback";
import { getDisplayName } from "@/lib/profile";
import { notifySubscribers } from "@/lib/push";

/**
 * Reading and changing "Tell us" reports. The decisions are in lib/feedback.ts;
 * this is where they meet the database.
 */

/** How many reports nobody has read yet. */
export async function waitingCount(): Promise<number> {
  return prisma.feedback.count({ where: { status: "NEW" } });
}

/**
 * Everybody who looks after the queue: admins, and anybody granted
 * `manage_plugins` — whoever decides what the site does is who hears what
 * people want from it.
 */
async function triagerIds(): Promise<string[]> {
  const [admins, granted] = await Promise.all([
    prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true } }),
    prisma.groupAssignment.findMany({
      where: { group: { capabilities: { has: "manage_plugins" } } },
      select: { userId: true },
    }),
  ]);
  return [...new Set([...admins.map((a) => a.id), ...granted.map((g) => g.userId)])];
}

/**
 * Tells the people who look after the queue that it has something in it — but
 * only when it was empty (see shouldTellTriagers), and never what it says: a
 * notification lands on a lock screen, and a report can be about anything.
 */
export async function tellTriagers(kind: FeedbackKind, waitingBefore: number): Promise<void> {
  if (!shouldTellTriagers(waitingBefore)) return;
  const ids = await triagerIds();
  if (ids.length === 0) return;
  await notifySubscribers(
    {
      title: kind === "PROBLEM" ? "A problem has been reported" : "Somebody has a suggestion",
      body: "It's waiting in Tell us.",
      url: "/admin/feedback",
    },
    ids,
  );
}

/** A member's own reports, newest first, each as they should see it. */
export async function myFeedback(userId: string) {
  const rows = await prisma.feedback.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      kind: true,
      status: true,
      body: true,
      reply: true,
      repliedAt: true,
      createdAt: true,
      duplicateOf: { select: { status: true, reply: true, repliedAt: true } },
    },
  });
  return rows.map((row) => {
    const seen = asSeenByReporter(row, row.duplicateOf);
    return {
      id: row.id,
      kind: row.kind,
      body: row.body,
      createdAt: row.createdAt,
      status: seen.status,
      reply: seen.reply,
      repliedAt: row.status === "DUPLICATE" ? (row.duplicateOf?.repliedAt ?? null) : row.repliedAt,
    };
  });
}

const reporterShape = { select: { displayName: true, name: true, email: true } } as const;
const reporterName = (user: { displayName: string | null; name: string | null; email: string } | null) =>
  user ? getDisplayName(user) : null;

/**
 * The queue, for whoever deals with it.
 *
 * Open: unread first, oldest first — the house rule for every queue here,
 * since one sorted by size leaves the small things for ever. Then the
 * acknowledged ones, most-asked first, because that is the order to work
 * through them in. Duplicates sit under their original rather than in the
 * list.
 *
 * Closed: most recently dealt with first, for the record.
 */
export async function feedbackQueue(view: "open" | "closed") {
  const rows = await prisma.feedback.findMany({
    where: view === "open" ? { status: { in: ["NEW", "ACCEPTED"] } } : { status: { in: ["DONE", "DECLINED"] } },
    orderBy: view === "open" ? { createdAt: "asc" } : { updatedAt: "desc" },
    take: 300,
    include: {
      user: reporterShape,
      duplicates: {
        orderBy: { createdAt: "asc" },
        include: { user: reporterShape },
      },
    },
  });

  const items = rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    status: row.status,
    source: row.source,
    body: row.body,
    reporter: reporterName(row.user),
    canReply: recipientsOf([row, ...row.duplicates]).length > 0,
    askers: askerCount([row, ...row.duplicates]),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    path: row.path,
    errorDigest: row.errorDigest,
    errorMessage: row.errorMessage,
    device: row.userAgent ? describeDevice(row.userAgent) : null,
    userAgent: row.userAgent,
    installed: row.installed,
    online: row.online,
    locale: row.locale,
    pageVersion: row.pageVersion,
    serverVersion: row.serverVersion,
    olderBuild: fromOlderBuild(row),
    reply: row.reply,
    repliedAt: row.repliedAt,
    note: row.note,
    handledByEmail: row.handledByEmail,
    duplicates: row.duplicates.map((dup) => ({
      id: dup.id,
      body: dup.body,
      reporter: reporterName(dup.user),
      createdAt: dup.createdAt,
      path: dup.path,
      device: dup.userAgent ? describeDevice(dup.userAgent) : null,
    })),
  }));

  if (view === "open") {
    const rank = (status: FeedbackStatus) => (status === "NEW" ? 0 : 1);
    items.sort(
      (a, b) =>
        rank(a.status) - rank(b.status) ||
        (a.status === "ACCEPTED" ? b.askers - a.askers : 0) ||
        a.createdAt.getTime() - b.createdAt.getTime(),
    );
  }
  return items;
}

export type QueueItem = Awaited<ReturnType<typeof feedbackQueue>>[number];

type Change = {
  status?: "NEW" | "ACCEPTED" | "DONE" | "DECLINED";
  reply?: string | null;
  note?: string | null;
  /** A report to mark this one the same as; null to unmark it. */
  duplicateOfId?: string | null;
};

/**
 * Applies one triage action, and tells the reporters if it's news to them.
 *
 * A duplicate is answered through its original, so the only thing that can be
 * done to one directly is unmarking it — anything else is refused with a
 * reason rather than half-applied.
 */
export async function changeFeedback(
  id: string,
  change: Change,
  handledByEmail: string,
): Promise<{ notified: number }> {
  const before = await prisma.feedback.findUnique({ where: { id } });
  if (!before) throw new ApiError(404, "not_found", "Not found");

  if (change.duplicateOfId !== undefined) {
    if (change.duplicateOfId === null) {
      await prisma.feedback.update({
        where: { id },
        data: { status: "NEW", duplicateOfId: null, handledByEmail },
      });
      return { notified: 0 };
    }
    const target = await prisma.feedback.findUnique({
      where: { id: change.duplicateOfId },
      select: { id: true, duplicateOfId: true },
    });
    if (!target) throw new ApiError(404, "not_found", "The report to merge into isn't there any more.");
    const decision = duplicateTarget(before, target);
    if (!decision.ok) throw new ApiError(400, "bad_duplicate", decision.reason);

    await prisma.$transaction([
      // Anything already merged into this one moves with it, so the original
      // is always one hop away.
      prisma.feedback.updateMany({ where: { duplicateOfId: id }, data: { duplicateOfId: decision.rootId } }),
      prisma.feedback.update({
        where: { id },
        data: { status: "DUPLICATE", duplicateOfId: decision.rootId, handledByEmail },
      }),
    ]);
    return { notified: 0 };
  }

  if (before.status === "DUPLICATE") {
    throw new ApiError(400, "is_duplicate", "This is marked as the same as another report. Answer that one instead.");
  }

  const reply = change.reply === undefined ? before.reply : change.reply?.trim() || null;
  const status = change.status ?? before.status;
  const replyChanged = reply !== before.reply;

  const after = await prisma.feedback.update({
    where: { id },
    data: {
      status,
      reply,
      ...(replyChanged ? { repliedAt: reply ? new Date() : null } : {}),
      ...(change.note !== undefined ? { note: change.note?.trim() || null } : {}),
      handledByEmail,
    },
  });

  if (!shouldTellReporters(before, after)) return { notified: 0 };
  const duplicates = await prisma.feedback.findMany({ where: { duplicateOfId: id }, select: { userId: true } });
  const recipients = recipientsOf([after, ...duplicates]);
  if (recipients.length > 0) await notifySubscribers(replyNotification(after), recipients);
  return { notified: recipients.length };
}

/**
 * Removes a report — spam, or something nobody should have had to read. Its
 * duplicates go back into the queue on their own rather than vanishing with
 * it: they were somebody else's, and real.
 */
export async function deleteFeedback(id: string): Promise<{ kind: FeedbackKind } | null> {
  const row = await prisma.feedback.findUnique({ where: { id }, select: { kind: true } });
  if (!row) return null;
  await prisma.$transaction([
    prisma.feedback.updateMany({ where: { duplicateOfId: id }, data: { duplicateOfId: null, status: "NEW" } }),
    prisma.feedback.delete({ where: { id } }),
  ]);
  return row;
}
