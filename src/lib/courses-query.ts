import type { CourseStatus, MembershipChange, User } from "@prisma/client";
import { ApiError } from "@/lib/api-guard";
import { logAudit } from "@/lib/audit";
import {
  enrolProblem,
  heldSessions,
  needed,
  openProblem,
  placesLeft,
  progressLine,
  reminderFor,
  seesMaterials,
  sessionsProblem,
  sessionWhen,
  settingsProblem,
  suggestsFinished,
  dueReminders,
  whenLine,
  type SessionInput,
} from "@/lib/courses";
import { toIsoDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { allEvents, recordChange } from "@/lib/membership-query";
import { rollAt } from "@/lib/membership";
import { todayIso } from "@/lib/dates";
import { notifySubscribers } from "@/lib/push";
import { uniqueSlug } from "@/lib/slug";

/**
 * The database side of courses. Finishing is marked by a leader; joining the
 * roll from a course is done by whoever keeps the roll, through
 * `recordChange` and its checks — see lib/courses.ts.
 */

const nameOf = (user: { displayName: string | null; name: string | null }) =>
  user.displayName?.trim() || user.name?.trim() || "A member";

/** Leaders may take a register from an hour before a session starts. */
const REGISTER_EARLY_MS = 60 * 60_000;

const active = { leftAt: null } as const;

// -------------------------------------------------------------- members --

/** Open courses, and any the person is on, for /courses. */
export async function listCourses(user: User | null) {
  const now = new Date();
  const courses = await prisma.course.findMany({
    where: {
      OR: [{ status: "OPEN" }, ...(user ? [{ status: { in: ["CLOSED", "FINISHED"] as CourseStatus[] }, enrolments: { some: { userId: user.id } } }] : [])],
    },
    include: {
      sessions: { orderBy: { position: "asc" }, select: { startsAt: true } },
      enrolments: { where: active, select: { userId: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return courses
    .map((course) => ({
      slug: course.slug,
      title: course.title,
      summary: course.summary,
      leaders: course.leaders,
      status: course.status,
      when: whenLine(course.sessions, now),
      startsAt: course.sessions[0]?.startsAt ?? null,
      sessions: course.sessions.length,
      placesLeft: placesLeft(course.capacity, course.enrolments.length),
      enrolled: user ? course.enrolments.some((row) => row.userId === user.id) : false,
    }))
    .sort((a, b) => Number(b.enrolled) - Number(a.enrolled) || (a.startsAt?.getTime() ?? Infinity) - (b.startsAt?.getTime() ?? Infinity));
}

/** One course as a member, a visitor or a leader sees it. A draft is a 404 to everybody but leaders. */
export async function coursePage(slug: string, user: User | null, runsCourses: boolean) {
  const course = await prisma.course.findUnique({
    where: { slug },
    include: { sessions: { orderBy: { position: "asc" } }, enrolments: { where: active, select: { id: true, userId: true } } },
  });
  if (!course || (course.status === "DRAFT" && !runsCourses)) throw new ApiError(404, "not_found", "Not found");
  const mine = user
    ? await prisma.courseEnrolment.findUnique({
        where: { courseId_userId: { courseId: course.id, userId: user.id } },
        include: { attendance: true },
      })
    : null;
  const enrolled = Boolean(mine && !mine.leftAt);
  const showMaterials = seesMaterials({ enrolled, runsCourses });
  const now = new Date();
  const held = heldSessions(course.sessions, now);
  const attended = mine ? mine.attendance.filter((row) => row.present).length : 0;
  const problem = enrolProblem({
    status: course.status,
    capacity: course.capacity,
    taken: course.enrolments.length,
    alreadyIn: enrolled,
    lastSessionPassed: course.sessions.length > 0 && held.length === course.sessions.length,
  });

  return {
    slug: course.slug,
    title: course.title,
    summary: course.summary,
    description: course.description,
    leaders: course.leaders,
    location: course.location,
    status: course.status,
    placesLeft: placesLeft(course.capacity, course.enrolments.length),
    canEnrol: problem === null,
    whyNot: problem && problem.code !== "already" ? problem.message : null,
    enrolled,
    finished: Boolean(mine?.finishedAt),
    progress: enrolled && held.length > 0 ? progressLine({ attended, held: held.length, sessions: course.sessions.length, attendToFinish: course.attendToFinish }) : null,
    materialsHidden: !showMaterials && course.sessions.some((session) => session.materials),
    sessions: course.sessions.map((session) => {
      const mark = mine?.attendance.find((row) => row.sessionId === session.id);
      return {
        id: session.id,
        title: session.title,
        when: sessionWhen(session.startsAt),
        past: session.startsAt.getTime() <= now.getTime(),
        location: session.location ?? course.location,
        materials: showMaterials ? session.materials : null,
        you: enrolled ? (mark ? (mark.present ? "present" : "absent") : null) : null,
      };
    }),
  };
}

/** Signs somebody up, under a lock on the course so the last place goes once. Coming back after leaving reopens the same row. */
export async function enrol(slug: string, user: User) {
  await prisma.$transaction(async (tx) => {
    const course = await tx.course.findUnique({ where: { slug }, include: { sessions: { select: { startsAt: true } } } });
    if (!course || course.status === "DRAFT") throw new ApiError(404, "not_found", "Not found");
    await tx.$queryRaw`SELECT id FROM "Course" WHERE id = ${course.id} FOR UPDATE`;
    const [taken, existing] = await Promise.all([
      tx.courseEnrolment.count({ where: { courseId: course.id, ...active } }),
      tx.courseEnrolment.findUnique({ where: { courseId_userId: { courseId: course.id, userId: user.id } } }),
    ]);
    const now = new Date();
    const problem = enrolProblem({
      status: course.status,
      capacity: course.capacity,
      taken,
      alreadyIn: Boolean(existing && !existing.leftAt),
      lastSessionPassed: course.sessions.length > 0 && course.sessions.every((session) => session.startsAt.getTime() <= now.getTime()),
    });
    if (problem) throw new ApiError(409, problem.code, problem.message);
    if (existing) await tx.courseEnrolment.update({ where: { id: existing.id }, data: { leftAt: null } });
    else await tx.courseEnrolment.create({ data: { courseId: course.id, userId: user.id } });
  });
}

export async function leave(slug: string, user: User) {
  const course = await prisma.course.findUnique({ where: { slug }, select: { id: true } });
  const mine = course ? await prisma.courseEnrolment.findUnique({ where: { courseId_userId: { courseId: course.id, userId: user.id } } }) : null;
  if (!mine || mine.leftAt) throw new ApiError(404, "not_found", "You're not on this course.");
  if (mine.finishedAt) throw new ApiError(409, "finished", "You've finished this course, so there's nothing to leave.");
  await prisma.courseEnrolment.update({ where: { id: mine.id }, data: { leftAt: new Date() } });
}

// -------------------------------------------------------------- leaders --

export async function listForAdmin() {
  const now = new Date();
  const courses = await prisma.course.findMany({
    include: {
      sessions: { orderBy: { position: "asc" }, select: { startsAt: true } },
      enrolments: { where: active, select: { finishedAt: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return courses.map((course) => ({
    id: course.id,
    slug: course.slug,
    title: course.title,
    status: course.status,
    when: course.sessions.length === 0 ? "No sessions yet" : (whenLine(course.sessions, now) ?? "All sessions held"),
    sessions: course.sessions.length,
    enrolled: course.enrolments.length,
    finished: course.enrolments.filter((row) => row.finishedAt).length,
    capacity: course.capacity,
  }));
}

export async function createCourse(title: string, email: string) {
  const taken = await prisma.course.findMany({ select: { slug: true } });
  const course = await prisma.course.create({
    data: { title: title.trim(), slug: uniqueSlug(title, taken.map((row) => row.slug), "course"), createdByEmail: email },
  });
  await logAudit(email, "create", "course", course.id, course.title);
  return { id: course.id, slug: course.slug };
}

/** Everything a leader needs on one page: the course, the register, who has finished, and the roll. */
export async function courseForAdmin(id: string, canKeepRoll: boolean) {
  const course = await prisma.course.findUnique({
    where: { id },
    include: {
      sessions: { orderBy: { position: "asc" }, include: { _count: { select: { attendance: { where: { present: true } } } } } },
      enrolments: {
        include: {
          user: { select: { id: true, name: true, displayName: true, email: true } },
          attendance: { select: { sessionId: true, present: true } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!course) throw new ApiError(404, "not_found", "That course is gone.");
  const now = new Date();
  const held = heldSessions(course.sessions, now);
  const people = await prisma.person.findMany({
    where: { userId: { in: course.enrolments.map((row) => row.userId) }, deletedAt: null },
    select: { id: true, userId: true },
  });
  const personOf = new Map(people.map((person) => [person.userId, person.id]));
  const onRoll = course.joinsRollAs ? new Set(rollAt(await allEvents(), todayIso()).map((entry) => entry.personId)) : new Set<string>();

  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    summary: course.summary,
    description: course.description,
    leaders: course.leaders,
    location: course.location,
    capacity: course.capacity,
    status: course.status,
    attendToFinish: course.attendToFinish,
    joinsRollAs: course.joinsRollAs,
    canKeepRoll,
    needed: needed(course.attendToFinish, course.sessions.length),
    sessions: course.sessions.map((session) => ({
      id: session.id,
      title: session.title,
      startsAt: session.startsAt.toISOString(),
      when: sessionWhen(session.startsAt),
      location: session.location,
      materials: session.materials,
      canTakeRegister: session.startsAt.getTime() - REGISTER_EARLY_MS <= now.getTime(),
      present: session._count.attendance,
    })),
    people: course.enrolments.map((row) => {
      const attended = row.attendance.filter((mark) => mark.present).length;
      const personId = personOf.get(row.userId) ?? null;
      return {
        enrolmentId: row.id,
        name: nameOf(row.user),
        email: row.user.email,
        left: Boolean(row.leftAt),
        marks: Object.fromEntries(row.attendance.map((mark) => [mark.sessionId, mark.present])),
        attended,
        progress: progressLine({ attended, held: held.length, sessions: course.sessions.length, attendToFinish: course.attendToFinish }),
        suggested: !row.leftAt && !row.finishedAt && suggestsFinished({ attended, held: held.length, sessions: course.sessions.length, attendToFinish: course.attendToFinish }),
        finishedOn: row.finishedAt ? toIsoDate(row.finishedAt) : null,
        roll: !course.joinsRollAs || !row.finishedAt
          ? null
          : row.membershipEventId
            ? "added"
            : !personId
              ? "no_person"
              : onRoll.has(personId)
                ? "already"
                : "ready",
      };
    }),
  };
}

export type CourseInput = {
  title: string;
  summary: string | null;
  description: string | null;
  leaders: string | null;
  location: string | null;
  capacity: number | null;
  status: CourseStatus;
  attendToFinish: number | null;
  joinsRollAs: MembershipChange | null;
  sessions: (SessionInput & { id: string | null })[];
};

/**
 * Saves the details and the sessions. Sessions are kept by id, so a session
 * that keeps its id keeps its register; one left out is deleted, which is
 * refused once somebody's attendance has been taken for it.
 */
export async function saveCourse(id: string, input: CourseInput, email: string) {
  const sessionProblem = sessionsProblem(input.sessions);
  if (sessionProblem) throw new ApiError(400, "bad_sessions", sessionProblem.message);
  const settings = settingsProblem({ attendToFinish: input.attendToFinish, sessions: input.sessions.length, joinsRollAs: input.joinsRollAs });
  if (settings) throw new ApiError(400, "bad_settings", settings);
  if (input.status !== "DRAFT") {
    const problem = openProblem({ title: input.title, sessions: input.sessions.length });
    if (problem) throw new ApiError(400, "cant_open", problem);
  }

  await prisma.$transaction(async (tx) => {
    const course = await tx.course.findUnique({ where: { id }, include: { sessions: { include: { _count: { select: { attendance: true } } } } } });
    if (!course) throw new ApiError(404, "not_found", "That course is gone.");
    await tx.$queryRaw`SELECT id FROM "Course" WHERE id = ${id} FOR UPDATE`;
    const taken = await tx.courseEnrolment.count({ where: { courseId: id, ...active } });
    if (input.capacity !== null && input.capacity < taken) {
      throw new ApiError(409, "capacity", `${taken} people are already on it. Close sign-up instead of lowering the places below that.`);
    }
    const keep = new Set(input.sessions.map((session) => session.id).filter(Boolean));
    for (const session of course.sessions) {
      if (keep.has(session.id)) continue;
      if (session._count.attendance > 0) {
        throw new ApiError(409, "session_has_register", `"${session.title}" has a register taken, so it can't be removed. Rename or move it instead.`);
      }
      await tx.courseSession.delete({ where: { id: session.id } });
    }
    // Positions are unique: move the kept ones out of the way first.
    for (const session of course.sessions.filter((row) => keep.has(row.id))) {
      await tx.courseSession.update({ where: { id: session.id }, data: { position: 1000 + session.position } });
    }
    for (const [position, session] of input.sessions.entries()) {
      const data = {
        position,
        title: session.title.trim(),
        startsAt: new Date(session.startsAt),
        location: session.location?.trim() || null,
        materials: session.materials?.trim() || null,
      };
      const existing = session.id ? course.sessions.find((row) => row.id === session.id) : null;
      if (existing) {
        // A session moved to a new time deserves a new reminder.
        const moved = existing.startsAt.getTime() !== data.startsAt.getTime();
        await tx.courseSession.update({ where: { id: existing.id }, data: { ...data, ...(moved ? { remindedAt: null } : {}) } });
      } else {
        await tx.courseSession.create({ data: { ...data, courseId: id } });
      }
    }
    await tx.course.update({
      where: { id },
      data: {
        title: input.title.trim(),
        summary: input.summary,
        description: input.description,
        leaders: input.leaders,
        location: input.location,
        capacity: input.capacity,
        status: input.status,
        attendToFinish: input.attendToFinish,
        joinsRollAs: input.joinsRollAs,
      },
    });
  });
  await logAudit(email, "update", "course", id, `${input.title.trim()} (${input.status.toLowerCase()}, ${input.sessions.length} sessions)`);
}

/** Only a course nobody has signed up to can be deleted; anything else has a history worth keeping. */
export async function deleteCourse(id: string, email: string) {
  const course = await prisma.course.findUnique({ where: { id }, include: { _count: { select: { enrolments: true } } } });
  if (!course) throw new ApiError(404, "not_found", "That course is gone.");
  if (course._count.enrolments > 0) throw new ApiError(409, "has_people", "People have signed up to this course. Mark it finished instead.");
  await prisma.course.delete({ where: { id } });
  await logAudit(email, "delete", "course", id, course.title);
}

/** Takes the register for one session: present or not for each person listed. */
export async function takeRegister(courseId: string, sessionId: string, marks: { enrolmentId: string; present: boolean }[], email: string) {
  const session = await prisma.courseSession.findUnique({ where: { id: sessionId }, select: { id: true, courseId: true, startsAt: true, title: true } });
  if (!session || session.courseId !== courseId) throw new ApiError(404, "not_found", "That session is gone.");
  if (session.startsAt.getTime() - REGISTER_EARLY_MS > Date.now()) {
    throw new ApiError(409, "too_early", "That session hasn't happened yet.");
  }
  const enrolments = await prisma.courseEnrolment.findMany({ where: { courseId, id: { in: marks.map((mark) => mark.enrolmentId) } }, select: { id: true } });
  if (enrolments.length !== new Set(marks.map((mark) => mark.enrolmentId)).size) throw new ApiError(400, "not_on_course", "Somebody on that register isn't on this course.");
  await prisma.$transaction(
    marks.map((mark) =>
      prisma.courseAttendance.upsert({
        where: { sessionId_enrolmentId: { sessionId, enrolmentId: mark.enrolmentId } },
        create: { sessionId, enrolmentId: mark.enrolmentId, present: mark.present, markedByEmail: email },
        update: { present: mark.present, markedByEmail: email, markedAt: new Date() },
      }),
    ),
  );
  await logAudit(email, "course-register", "course", courseId, `${session.title}: ${marks.filter((mark) => mark.present).length} of ${marks.length} present`);
}

/** A leader marks somebody finished, or takes it back — unless it has already put them on the roll. */
export async function markFinished(courseId: string, enrolmentId: string, finished: boolean, email: string) {
  const enrolment = await prisma.courseEnrolment.findUnique({ where: { id: enrolmentId }, include: { course: { select: { title: true, slug: true } } } });
  if (!enrolment || enrolment.courseId !== courseId) throw new ApiError(404, "not_found", "They're not on this course.");
  if (enrolment.leftAt) throw new ApiError(409, "left", "They left the course.");
  if (!finished && enrolment.membershipEventId) {
    throw new ApiError(409, "on_roll", "They've been added to the roll from this. Correct the roll instead.");
  }
  if (finished === Boolean(enrolment.finishedAt)) return;
  await prisma.courseEnrolment.update({
    where: { id: enrolmentId },
    data: finished ? { finishedAt: new Date(), finishedByEmail: email } : { finishedAt: null, finishedByEmail: null },
  });
  await logAudit(email, finished ? "course-finished" : "course-unfinished", "course", courseId, enrolment.userId);
  if (finished) {
    await notifySubscribers(
      { title: `You've finished ${enrolment.course.title}`, body: "Well done — thank you for coming.", url: `/courses/${enrolment.course.slug}` },
      [enrolment.userId],
    );
  }
}

/**
 * Adds people who finished to the membership roll, the way the course says,
 * dated the day they finished. Each goes through `recordChange`, so somebody
 * already on the roll, or whose record wouldn't allow it, is refused and
 * named; the rest are added. Only for whoever keeps the roll.
 */
export async function addToRoll(courseId: string, enrolmentIds: string[], by: User) {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new ApiError(404, "not_found", "That course is gone.");
  if (!course.joinsRollAs) throw new ApiError(409, "no_roll", "This course doesn't lead to the roll.");
  const enrolments = await prisma.courseEnrolment.findMany({
    where: { courseId, id: { in: enrolmentIds } },
    include: { user: { select: { name: true, displayName: true } } },
  });
  const results: { enrolmentId: string; name: string; ok: boolean; reason?: string }[] = [];
  for (const enrolment of enrolments) {
    const name = nameOf(enrolment.user);
    if (!enrolment.finishedAt) {
      results.push({ enrolmentId: enrolment.id, name, ok: false, reason: "hasn't been marked as finished." });
      continue;
    }
    if (enrolment.membershipEventId) {
      results.push({ enrolmentId: enrolment.id, name, ok: false, reason: "has already been added." });
      continue;
    }
    const person = await prisma.person.findUnique({ where: { userId: enrolment.userId }, select: { id: true, deletedAt: true } });
    if (!person || person.deletedAt) {
      results.push({ enrolmentId: enrolment.id, name, ok: false, reason: "isn't in the people list, so can't be put on the roll. Link their account to a person first." });
      continue;
    }
    try {
      const event = await recordChange(
        { personId: person.id, change: course.joinsRollAs, on: toIsoDate(enrolment.finishedAt), note: `Finished ${course.title}` },
        by,
      );
      await prisma.courseEnrolment.update({ where: { id: enrolment.id }, data: { membershipEventId: event.id } });
      results.push({ enrolmentId: enrolment.id, name, ok: true });
    } catch (error) {
      results.push({ enrolmentId: enrolment.id, name, ok: false, reason: error instanceof ApiError ? error.message : "couldn't be added." });
    }
  }
  const added = results.filter((row) => row.ok);
  if (added.length > 0) {
    await logAudit(by.email, "course-add-to-roll", "course", courseId, `${course.title}: ${added.map((row) => row.name).join(", ")}`);
  }
  return results;
}

/**
 * Reminds everybody on a course about tomorrow's session. Each session is
 * claimed before anything is sent, so running the job twice reminds nobody
 * twice.
 */
export async function remindTomorrow(now = new Date()) {
  const soon = await prisma.courseSession.findMany({
    where: {
      remindedAt: null,
      startsAt: { gt: now, lt: new Date(now.getTime() + 48 * 60 * 60_000) },
      course: { status: { in: ["OPEN", "CLOSED"] } },
    },
    include: { course: { select: { title: true, slug: true, location: true, enrolments: { where: active, select: { userId: true } } } } },
  });
  let reminded = 0;
  for (const session of dueReminders(soon, now)) {
    const { count } = await prisma.courseSession.updateMany({ where: { id: session.id, remindedAt: null }, data: { remindedAt: now } });
    if (count === 0) continue;
    const userIds = session.course.enrolments.map((row) => row.userId);
    if (userIds.length === 0) continue;
    await notifySubscribers(
      { ...reminderFor({ course: session.course.title, session: session.title, startsAt: session.startsAt, location: session.location ?? session.course.location }), url: `/courses/${session.course.slug}` },
      userIds,
    );
    reminded += userIds.length;
  }
  return { reminded };
}

/** Somebody's courses, for their data download. */
export async function coursesExport(userId: string) {
  const rows = await prisma.courseEnrolment.findMany({
    where: { userId },
    include: {
      course: { select: { title: true } },
      attendance: { include: { session: { select: { title: true, startsAt: true } } } },
    },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((row) => ({
    course: row.course.title,
    signedUp: row.createdAt.toISOString(),
    left: row.leftAt?.toISOString() ?? null,
    finished: row.finishedAt ? toIsoDate(row.finishedAt) : null,
    sessions: row.attendance
      .sort((a, b) => a.session.startsAt.getTime() - b.session.startsAt.getTime())
      .map((mark) => ({ session: mark.session.title, on: toIsoDate(mark.session.startsAt), present: mark.present })),
  }));
}
