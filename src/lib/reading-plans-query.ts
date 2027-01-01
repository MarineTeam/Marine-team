import { ApiError } from "@/lib/api-guard";
import { getScriptureBooks } from "@/lib/content";
import { fromIsoDate, isIsoDate, isoDayDifference, toIsoDate, todayIso, type IsoDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { notifySubscribers } from "@/lib/push";
import {
  bookKey,
  bookOf,
  dayNumber,
  daysText,
  isVersion,
  parseDays,
  progressOf,
  reminderFor,
  splitPassages,
  startFor,
} from "@/lib/reading-plans";
import { slugify, uniqueSlug } from "@/lib/slug";

/**
 * Reading plans against the database. The rules are in lib/reading-plans.ts.
 */

const iso = (date: Date | null) => (date ? toIsoDate(date) : null);

// ---------------------------------------------------------------- admin --

export async function listPlansForAdmin() {
  const plans = await prisma.readingPlan.findMany({
    orderBy: [{ published: "asc" }, { updatedAt: "desc" }],
    include: {
      series: { select: { title: true } },
      _count: { select: { days: true, enrolments: true } },
    },
  });
  return plans.map((plan) => ({
    id: plan.id,
    slug: plan.slug,
    title: plan.title,
    published: plan.published,
    series: plan.series?.title ?? null,
    days: plan._count.days,
    readers: plan._count.enrolments,
    startsOn: iso(plan.startsOn),
  }));
}

export async function createPlan(title: string) {
  const taken = await prisma.readingPlan.findMany({ select: { slug: true } });
  return prisma.readingPlan.create({
    data: { title: title.trim(), slug: uniqueSlug(title, taken.map((plan) => plan.slug), "plan") },
  });
}

export async function planForEditor(id: string) {
  const plan = await prisma.readingPlan.findUnique({
    where: { id },
    include: {
      days: { orderBy: { day: "asc" } },
      _count: { select: { enrolments: true } },
    },
  });
  if (!plan) return null;
  return {
    id: plan.id,
    slug: plan.slug,
    title: plan.title,
    description: plan.description,
    published: plan.published,
    startsOn: iso(plan.startsOn),
    version: plan.version,
    seriesId: plan.seriesId,
    daysText: daysText(plan.days),
    readers: plan._count.enrolments,
  };
}

export type PlanInput = {
  title?: string;
  slug?: string;
  description?: string | null;
  published?: boolean;
  startsOn?: string | null;
  version?: string | null;
  seriesId?: string | null;
  daysText?: string;
};

/**
 * Saves a plan. The days are replaced wholesale from the text box — they are
 * keyed by number, so somebody's ticks stay on the days they were for — and
 * a text box that doesn't parse saves nothing, with every problem listed.
 */
export async function savePlan(id: string, input: PlanInput) {
  const existing = await prisma.readingPlan.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw new ApiError(404, "not_found", "That plan no longer exists.");

  const parsed = input.daysText === undefined ? null : parseDays(input.daysText);
  if (parsed && parsed.problems.length > 0) {
    throw new ApiError(400, "bad_days", parsed.problems.slice(0, 5).join(" "), { problems: parsed.problems });
  }
  if (input.version !== undefined && !isVersion(input.version)) {
    throw new ApiError(400, "bad_version", "Choose one of the translations offered.");
  }
  if (input.startsOn && !isIsoDate(input.startsOn)) {
    throw new ApiError(400, "bad_date", "Give the start date as a date.");
  }
  let slug: string | undefined;
  if (input.slug !== undefined) {
    slug = slugify(input.slug);
    if (!slug) throw new ApiError(400, "bad_slug", "Give the plan a web address.");
    const clash = await prisma.readingPlan.findFirst({ where: { slug, id: { not: id } }, select: { id: true } });
    if (clash) throw new ApiError(409, "slug_taken", "Another plan already has that web address.");
  }
  if (input.seriesId) {
    const series = await prisma.series.findUnique({ where: { id: input.seriesId }, select: { id: true } });
    if (!series) throw new ApiError(400, "bad_series", "That series no longer exists.");
  }
  if (input.published && (parsed ? parsed.days.length === 0 : (await prisma.readingPlanDay.count({ where: { planId: id } })) === 0)) {
    throw new ApiError(400, "empty", "Add some days before publishing it.");
  }

  return prisma.$transaction(async (tx) => {
    if (parsed) {
      await tx.readingPlanDay.deleteMany({ where: { planId: id } });
      await tx.readingPlanDay.createMany({
        data: parsed.days.map((day, index) => ({ planId: id, day: index + 1, ...day })),
      });
    }
    return tx.readingPlan.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(slug !== undefined ? { slug } : {}),
        ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
        ...(input.published !== undefined ? { published: input.published } : {}),
        ...(input.startsOn !== undefined ? { startsOn: input.startsOn ? fromIsoDate(input.startsOn) : null } : {}),
        ...(input.version !== undefined ? { version: input.version } : {}),
        ...(input.seriesId !== undefined ? { seriesId: input.seriesId || null } : {}),
      },
    });
  });
}

export async function deletePlan(id: string) {
  await prisma.readingPlan.delete({ where: { id } });
}

// --------------------------------------------------------------- members --

/** Published plans, with where this person is in each they're reading. */
export async function publishedPlans(userId: string | null, today: IsoDate = todayIso()) {
  const plans = await prisma.readingPlan.findMany({
    where: { published: true },
    orderBy: { title: "asc" },
    include: {
      days: { select: { day: true, passages: true }, orderBy: { day: "asc" } },
      // Nobody signed in matches no enrolment, rather than a conditional
      // include that would cost the result its type.
      enrolments: { where: { userId: userId ?? "" }, include: { done: { select: { day: true } } } },
    },
  });
  return plans.map((plan) => {
    const enrolment = plan.enrolments[0] ?? null;
    const length = plan.days.length;
    const current = enrolment ? dayNumber(toIsoDate(enrolment.startedOn), today) : null;
    const progress =
      enrolment && current !== null
        ? progressOf(plan.days, enrolment.done.map((row) => row.day), current)
        : null;
    const todays = current !== null ? plan.days.find((day) => day.day === current) : undefined;
    return {
      slug: plan.slug,
      title: plan.title,
      description: plan.description,
      length,
      startsOn: iso(plan.startsOn),
      reading: enrolment && progress && current !== null
        ? {
            day: current,
            progress,
            today: todays && todays.passages ? todays.passages : null,
            readToday: todays ? enrolment.done.some((row) => row.day === todays.day) : false,
          }
        : null,
    };
  });
}

/** Everything the plan page shows, for whoever is looking. */
export async function planPage(slug: string, userId: string | null, isLoggedIn: boolean, today: IsoDate = todayIso()) {
  const plan = await prisma.readingPlan.findUnique({
    where: { slug },
    include: {
      days: { orderBy: { day: "asc" } },
      series: { select: { title: true, slug: true } },
    },
  });
  if (!plan || !plan.published) return null;

  const enrolment = userId
    ? await prisma.readingPlanEnrolment.findUnique({
        where: { planId_userId: { planId: plan.id, userId } },
        include: { done: { select: { day: true } } },
      })
    : null;

  // Which books the church has preached on, so a day can point at them.
  const sermonBooks = new Map(
    (await getScriptureBooks(isLoggedIn)).map((book) => [bookKey(book), book] as const),
  );

  const startedOn = enrolment ? toIsoDate(enrolment.startedOn) : null;
  const current = startedOn ? dayNumber(startedOn, today) : null;
  const done = enrolment?.done.map((row) => row.day) ?? [];
  return {
    id: plan.id,
    slug: plan.slug,
    title: plan.title,
    description: plan.description,
    version: plan.version,
    startsOn: iso(plan.startsOn),
    series: plan.series,
    days: plan.days.map((day) => ({
      day: day.day,
      passages: day.passages,
      note: day.note,
      parts: splitPassages(day.passages).map((passage) => ({
        passage,
        sermons: sermonBooks.get(bookKey(bookOf(passage))) ?? null,
      })),
    })),
    enrolment: enrolment && startedOn && current !== null
      ? {
          startedOn,
          reminders: enrolment.reminders,
          current,
          done,
          progress: progressOf(plan.days, done, current),
        }
      : null,
    defaultStart: startFor({ startsOn: iso(plan.startsOn) }, today),
  };
}

async function publishedPlanBySlug(slug: string) {
  const plan = await prisma.readingPlan.findUnique({
    where: { slug },
    select: { id: true, published: true, startsOn: true },
  });
  if (!plan || !plan.published) throw new ApiError(404, "not_found", "That plan isn't available.");
  return plan;
}

/**
 * Starts somebody on a plan, or moves their start.
 *
 * A shared plan's start is the plan's, whatever is asked: lining everybody's
 * day numbers up is the point of it. Otherwise they may start any day within
 * a year either side — back-dating is how somebody who began on paper brings
 * their place across.
 */
export async function enrol(
  slug: string,
  userId: string,
  options: { startedOn?: string | null; reminders?: boolean } = {},
  today: IsoDate = todayIso(),
) {
  const plan = await publishedPlanBySlug(slug);
  let startedOn = startFor({ startsOn: iso(plan.startsOn) }, today);
  if (!plan.startsOn && options.startedOn) {
    if (!isIsoDate(options.startedOn) || Math.abs(isoDayDifference(today, options.startedOn)) > 366) {
      throw new ApiError(400, "bad_date", "Choose a start date within a year of today.");
    }
    startedOn = options.startedOn;
  }
  return prisma.readingPlanEnrolment.upsert({
    where: { planId_userId: { planId: plan.id, userId } },
    create: { planId: plan.id, userId, startedOn: fromIsoDate(startedOn), reminders: options.reminders ?? true },
    update: {
      startedOn: fromIsoDate(startedOn),
      ...(options.reminders !== undefined ? { reminders: options.reminders } : {}),
    },
  });
}

export async function leavePlan(slug: string, userId: string) {
  const plan = await prisma.readingPlan.findUnique({ where: { slug }, select: { id: true } });
  if (!plan) throw new ApiError(404, "not_found", "That plan isn't available.");
  await prisma.readingPlanEnrolment.deleteMany({ where: { planId: plan.id, userId } });
}

export async function setReminders(slug: string, userId: string, reminders: boolean) {
  const plan = await publishedPlanBySlug(slug);
  const { count } = await prisma.readingPlanEnrolment.updateMany({
    where: { planId: plan.id, userId },
    data: { reminders },
  });
  if (count === 0) throw new ApiError(404, "not_enrolled", "You aren't reading this plan.");
}

/**
 * Ticks a day, or unticks it. Idempotent both ways — the row's key is the
 * day — so a double tap or a retried request can't count a day twice.
 */
export async function markDay(slug: string, userId: string, day: number, read: boolean, today: IsoDate = todayIso()) {
  const plan = await publishedPlanBySlug(slug);
  const enrolment = await prisma.readingPlanEnrolment.findUnique({
    where: { planId_userId: { planId: plan.id, userId } },
    select: { id: true, startedOn: true },
  });
  if (!enrolment) throw new ApiError(404, "not_enrolled", "Start the plan first.");
  const target = await prisma.readingPlanDay.findUnique({
    where: { planId_day: { planId: plan.id, day } },
    select: { passages: true },
  });
  if (!target || !target.passages) throw new ApiError(400, "no_reading", "There's nothing to read that day.");

  if (read) {
    await prisma.readingPlanDone.createMany({ data: [{ enrolmentId: enrolment.id, day }], skipDuplicates: true });
  } else {
    await prisma.readingPlanDone.deleteMany({ where: { enrolmentId: enrolment.id, day } });
  }

  const [days, done] = await Promise.all([
    prisma.readingPlanDay.findMany({ where: { planId: plan.id }, select: { day: true, passages: true } }),
    prisma.readingPlanDone.findMany({ where: { enrolmentId: enrolment.id }, select: { day: true } }),
  ]);
  const progress = progressOf(
    days,
    done.map((row) => row.day),
    dayNumber(toIsoDate(enrolment.startedOn), today),
  );
  // Only ever set or cleared, never moved: finishing is a moment, and
  // re-ticking the last day shouldn't change when it was.
  await prisma.readingPlanEnrolment.updateMany({
    where: progress.finished ? { id: enrolment.id, finishedAt: null } : { id: enrolment.id, finishedAt: { not: null } },
    data: { finishedAt: progress.finished ? new Date() : null },
  });
  return progress;
}

// -------------------------------------------------------------- reminder --

/**
 * The morning nudge: one per person, naming today's reading in each plan
 * where today has something to read and they haven't read it yet.
 *
 * Each enrolment is claimed for today before anything is sent — a
 * conditional update on `remindedOn` — so the job running twice, or two
 * copies at once, nudges once. The condition spells out the never-reminded
 * case: `remindedOn < today` alone is unknown in SQL for a null, and those
 * are exactly the people who have never had one.
 */
export async function sendReadingReminders(today: IsoDate = todayIso()) {
  const day = fromIsoDate(today);
  const notYet = { OR: [{ remindedOn: null }, { remindedOn: { lt: day } }] };
  const enrolments = await prisma.readingPlanEnrolment.findMany({
    where: { reminders: true, finishedAt: null, plan: { published: true }, ...notYet },
    select: {
      id: true,
      userId: true,
      startedOn: true,
      planId: true,
      plan: { select: { title: true, slug: true } },
      done: { select: { day: true } },
    },
    // The order people started their plans, so a nudge naming two lists them the same way each morning.
    orderBy: { createdAt: "asc" },
  });

  const wanted = enrolments
    .map((enrolment) => ({ ...enrolment, current: dayNumber(toIsoDate(enrolment.startedOn), today) }))
    .filter((enrolment) => enrolment.current >= 1 && !enrolment.done.some((row) => row.day === enrolment.current));
  if (wanted.length === 0) return { people: 0, plans: 0 };

  const days = await prisma.readingPlanDay.findMany({
    where: { OR: wanted.map((enrolment) => ({ planId: enrolment.planId, day: enrolment.current })) },
    select: { planId: true, day: true, passages: true },
  });
  const passagesFor = new Map(days.map((row) => [`${row.planId}:${row.day}`, row.passages]));

  const byUser = new Map<string, { title: string; passages: string; slug: string }[]>();
  for (const enrolment of wanted) {
    const passages = passagesFor.get(`${enrolment.planId}:${enrolment.current}`);
    if (!passages) continue; // past the end, or a catch-up day
    const { count } = await prisma.readingPlanEnrolment.updateMany({
      where: { id: enrolment.id, ...notYet },
      data: { remindedOn: day },
    });
    if (count === 0) continue; // another run got there first
    const list = byUser.get(enrolment.userId) ?? [];
    list.push({ title: enrolment.plan.title, passages, slug: enrolment.plan.slug });
    byUser.set(enrolment.userId, list);
  }

  let plans = 0;
  for (const [userId, readings] of byUser) {
    const nudge = reminderFor(readings);
    if (!nudge) continue;
    plans += readings.length;
    await notifySubscribers(nudge, [userId]);
  }
  return { people: byUser.size, plans };
}
