import { randomBytes } from "node:crypto";
import type { Broadcast, BroadcastRecipient, Prisma } from "@prisma/client";
import { getBranding } from "@/lib/branding";
import { publishedNow } from "@/lib/content";
import { prisma } from "@/lib/db";
import { sendEmailMessage } from "@/lib/email";
import { eventWhen } from "@/lib/events";
import { excerptOf, visibleWhere } from "@/lib/news";
import { getPluginStates } from "@/lib/plugins";
import { assignmentRole } from "@/lib/rota";
import {
  emailDay,
  hasChurchNews,
  parseDigest,
  renderWeeklyEmail,
  unsubscribeHeaders,
  weekOf,
  windowAround,
  worthSending,
  type Digest,
  type RotaLine,
} from "@/lib/weekly-email";

/**
 * The weekly email against the database: putting a week's together, deciding
 * who gets it, and sending one copy. The rules are in lib/weekly-email.ts.
 *
 * It is a kind of broadcast (Broadcast.kind = WEEKLY), so it inherits what
 * that machinery already got right: the recipient list is frozen before
 * anything is sent, each copy is marked as it goes, and a send killed half
 * way is finished by the daily backstop rather than started again.
 */

const baseUrl = () => process.env.APP_BASE_URL ?? "http://localhost:3000";

export async function weeklySettings() {
  const row = await prisma.weeklyEmailSettings.findUnique({ where: { id: "singleton" } });
  return { weekday: row?.weekday ?? 5, intro: row?.intro ?? null };
}

/** Who the weekly email goes to: members who haven't turned it, or church email altogether, off. */
const audienceWhere = { authorized: true, weeklyEmail: true, broadcastEmails: true } satisfies Prisma.UserWhereInput;

/** How far the weekly email reaches, for the admin screen. */
export async function weeklyReach() {
  const [members, reached, turnedOff, allEmailOff] = await Promise.all([
    prisma.user.count({ where: { authorized: true } }),
    prisma.user.count({ where: audienceWhere }),
    prisma.user.count({ where: { authorized: true, weeklyEmail: false, broadcastEmails: true } }),
    prisma.user.count({ where: { authorized: true, broadcastEmails: false } }),
  ]);
  return { members, reached, turnedOff, allEmailOff };
}

/**
 * What everybody's copy of this week's email shares.
 *
 * Only from sections that are switched on. Recipients are members, so
 * members-only news and events are in; anything restricted to particular
 * people is not, because one email goes to everybody.
 */
export async function assembleDigest(now: Date, intro: string | null): Promise<Digest> {
  const { since, until } = windowAround(now);
  const plugins = await getPluginStates();

  const [news, events, sermons] = await Promise.all([
    plugins.news
      ? prisma.newsPost.findMany({
          where: { ...visibleWhere(true, now), publishedAt: { gte: since, lte: now } },
          orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }],
          take: 6,
          select: { slug: true, title: true, summary: true, body: true },
        })
      : [],
    plugins.events
      ? prisma.event.findMany({
          where: { published: true, startsAt: { gte: now, lte: until } },
          orderBy: { startsAt: "asc" },
          take: 8,
          select: { slug: true, title: true, location: true, startsAt: true, endsAt: true, allDay: true },
        })
      : [],
    prisma.video.findMany({
      where: {
        ...publishedNow(),
        status: "READY",
        // Restricted to particular people: not something to put in front of everybody.
        viewerGroups: { none: {} },
        viewers: { none: {} },
        AND: [
          ...publishedNow().AND,
          // New this week: published in it, or added in it with no date of its own.
          { OR: [{ publishAt: { gte: since, lte: now } }, { publishAt: null, createdAt: { gte: since, lte: now } }] },
          {
            OR: [
              { seriesId: null },
              { series: { ...publishedNow(), viewerGroups: { none: {} }, viewers: { none: {} } } },
            ],
          },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { slug: true, title: true, series: { select: { title: true } } },
    }),
  ]);

  return {
    intro,
    news: news.map((post) => ({ title: post.title, detail: excerptOf(post, 160) || null, url: `/news/${post.slug}` })),
    events: events.map((event) => ({
      title: event.title,
      detail: [eventWhen(event), event.location].filter(Boolean).join(" · "),
      url: `/events/${event.slug}`,
    })),
    sermons: sermons.map((video) => ({ title: video.title, detail: video.series?.title ?? null, url: `/videos/${video.slug}` })),
  };
}

/**
 * What one member is down to do in the week from `from`: their service rota
 * (asked or agreed, not declined) and their name on any schedule.
 */
export async function rotaFor(userId: string, from: Date): Promise<RotaLine[]> {
  const until = new Date(from.getTime() + 7 * 86_400_000);
  const plugins = await getPluginStates();

  const [assignments, duties] = await Promise.all([
    plugins["service-plans"]
      ? prisma.serviceAssignment.findMany({
          where: { userId, status: { not: "DECLINED" }, plan: { serviceDate: { gte: from, lt: until } } },
          include: { team: { select: { name: true } }, plan: { select: { id: true, title: true, serviceDate: true } } },
          orderBy: { plan: { serviceDate: "asc" } },
        })
      : [],
    plugins.schedules
      ? prisma.calendarEventPerson.findMany({
          where: {
            person: { userId },
            event: {
              date: { gte: from, lt: until },
              status: { not: "CANCELLED" },
              deletedAt: null,
              schedule: { enabled: true, deletedAt: null },
            },
          },
          include: { event: { select: { date: true, startTime: true, title: true, schedule: { select: { name: true } } } } },
        })
      : [],
  ]);

  const lines: (RotaLine & { at: number })[] = [
    ...assignments.map((assignment) => ({
      at: assignment.plan.serviceDate!.getTime(),
      when: emailDay(assignment.plan.serviceDate!),
      what:
        `${assignmentRole(assignment)} · ${assignment.plan.title}` +
        (assignment.status === "INVITED" ? " — please say whether you can" : ""),
      url: "/profile/rota",
    })),
    ...duties.map((duty) => ({
      at: duty.event.date.getTime(),
      when: [emailDay(duty.event.date), duty.event.startTime].filter(Boolean).join(", "),
      what: [duty.event.schedule.name, duty.role, duty.event.title].filter(Boolean).join(" · "),
      url: "/calendar",
    })),
  ];
  return lines.sort((a, b) => a.at - b.at).map(({ when, what, url }) => ({ when, what, url }));
}

/** Everybody with anything on a rota in the week from `from` — two queries, not one per member. */
async function everybodyOnARota(from: Date): Promise<Set<string>> {
  const until = new Date(from.getTime() + 7 * 86_400_000);
  const [assigned, named] = await Promise.all([
    prisma.serviceAssignment.findMany({
      where: { status: { not: "DECLINED" }, plan: { serviceDate: { gte: from, lt: until } } },
      select: { userId: true },
      distinct: ["userId"],
    }),
    prisma.person.findMany({
      where: {
        userId: { not: null },
        events: { some: { event: { date: { gte: from, lt: until }, status: { not: "CANCELLED" }, deletedAt: null } } },
      },
      select: { userId: true },
    }),
  ]);
  return new Set([...assigned.map((row) => row.userId), ...named.flatMap((row) => (row.userId ? [row.userId] : []))]);
}

/** The token for somebody's unsubscribe link, made the first time it's needed. */
export async function ensureEmailToken(userId: string): Promise<string> {
  const existing = await prisma.user.findUnique({ where: { id: userId }, select: { emailToken: true } });
  if (existing?.emailToken) return existing.emailToken;
  // Conditional, so two copies being sent at once agree on one token.
  await prisma.user.updateMany({
    where: { id: userId, emailToken: null },
    data: { emailToken: randomBytes(24).toString("base64url") },
  });
  const made = await prisma.user.findUnique({ where: { id: userId }, select: { emailToken: true } });
  return made!.emailToken!;
}

/**
 * This week's email, put together and frozen — or the one already started.
 *
 * Returns why nothing was started when nothing was: a quiet week sends
 * nothing at all, rather than an email that teaches people to stop opening
 * it. In a week with no church news, only the people on a rota hear, since
 * for them there is still something to say.
 */
export async function startThisWeek(
  now: Date,
): Promise<{ broadcastId: string; created: boolean; recipients: number } | { broadcastId: null; reason: string }> {
  const week = weekOf(now);
  const existing = await prisma.broadcast.findUnique({ where: { kind_weekOf: { kind: "WEEKLY", weekOf: week } } });
  if (existing) {
    const recipients = await prisma.broadcastRecipient.count({ where: { broadcastId: existing.id } });
    return { broadcastId: existing.id, created: false, recipients };
  }

  const [settings, branding] = await Promise.all([weeklySettings(), getBranding()]);
  const digest = await assembleDigest(now, settings.intro);
  const audience = await prisma.user.findMany({
    where: audienceWhere,
    select: { id: true, email: true, name: true, displayName: true },
  });
  const onRota = hasChurchNews(digest) ? null : await everybodyOnARota(week);
  const recipients = onRota ? audience.filter((user) => onRota.has(user.id)) : audience;
  if (recipients.length === 0) {
    return { broadcastId: null, reason: hasChurchNews(digest) ? "Nobody is set to receive it." : "Nothing to say this week." };
  }

  const summary = [
    digest.news.length && `${digest.news.length} news`,
    digest.events.length && `${digest.events.length} coming up`,
    digest.sermons.length && `${digest.sermons.length} new to watch`,
  ]
    .filter(Boolean)
    .join(" · ");

  try {
    const created = await prisma.broadcast.create({
      data: {
        kind: "WEEKLY",
        weekOf: week,
        digest,
        subject: `This week at ${branding.name}`,
        body: summary || "Rotas only — a quiet week otherwise.",
        channels: ["EMAIL"],
        audience: "EVERYONE",
        audienceName: "Weekly email",
        status: "SENDING",
        createdBy: "weekly email",
        recipients: {
          createMany: {
            data: recipients.map((user) => ({
              userId: user.id,
              channel: "EMAIL" as const,
              address: user.email,
              name: user.displayName || user.name || user.email,
            })),
            skipDuplicates: true,
          },
        },
      },
      select: { id: true },
    });
    return { broadcastId: created.id, created: true, recipients: recipients.length };
  } catch (error) {
    // Two runs at once: the unique index let one through, and this is the other.
    const raced = await prisma.broadcast.findUnique({ where: { kind_weekOf: { kind: "WEEKLY", weekOf: week } } });
    if (raced) return { broadcastId: raced.id, created: false, recipients: 0 };
    throw error;
  }
}

/** One person's copy, ready to send — or null when there's nothing in it for them. */
export async function renderCopy(userId: string, digest: Digest, from: Date) {
  const [rota, branding, token] = await Promise.all([rotaFor(userId, from), getBranding(), ensureEmailToken(userId)]);
  if (!worthSending(digest, rota)) return null;
  const origin = baseUrl();
  const message = renderWeeklyEmail({
    churchName: branding.name,
    baseUrl: origin,
    digest,
    rota,
    unsubscribeUrl: `${origin}/email/unsubscribe/${token}`,
  });
  return { ...message, headers: unsubscribeHeaders(`${origin}/api/email/unsubscribe/${token}`) };
}

/**
 * Sends one recipient's copy of a weekly email. "skipped" when there is
 * nothing in it for them, or when they have turned it off since the list was
 * frozen — consent is checked again at the moment of sending, because the
 * list can be a day old by the time the backstop finishes it.
 */
export async function sendWeeklyCopy(
  recipient: Pick<BroadcastRecipient, "userId" | "address">,
  broadcast: Pick<Broadcast, "digest" | "weekOf">,
): Promise<"sent" | "skipped"> {
  const digest = parseDigest(broadcast.digest);
  if (!digest || !broadcast.weekOf) throw new Error("This weekly email has no contents to send.");
  if (!recipient.userId) return "skipped";

  const user = await prisma.user.findUnique({
    where: { id: recipient.userId },
    select: { authorized: true, weeklyEmail: true, broadcastEmails: true },
  });
  if (!user?.authorized || !user.weeklyEmail || !user.broadcastEmails) return "skipped";

  const copy = await renderCopy(recipient.userId, digest, broadcast.weekOf);
  if (!copy) return "skipped";
  await sendEmailMessage({ to: recipient.address, ...copy });
  return "sent";
}

/** The weekly emails sent so far, newest first, with how each went. */
export async function weeklyHistory(take = 12) {
  const rows = await prisma.broadcast.findMany({
    where: { kind: "WEEKLY" },
    orderBy: { weekOf: "desc" },
    take,
    select: { id: true, weekOf: true, status: true, body: true },
  });
  const counts = await prisma.broadcastRecipient.groupBy({
    by: ["broadcastId", "status"],
    where: { broadcastId: { in: rows.map((row) => row.id) } },
    _count: true,
  });
  return rows.map((row) => {
    const of = (status: string) =>
      counts.find((count) => count.broadcastId === row.id && count.status === status)?._count ?? 0;
    return {
      id: row.id,
      weekOf: row.weekOf,
      status: row.status,
      summary: row.body,
      sent: of("SENT"),
      skipped: of("SKIPPED"),
      failed: of("FAILED"),
      pending: of("PENDING"),
    };
  });
}
