import type { RetentionKind } from "@prisma/client";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { MILESTONE_GRACE_DAYS } from "@/lib/pastoral";
import { cutoffFor, periodLabel, RETENTION_KINDS } from "@/lib/retention";

/**
 * Data retention against the database: counting what a rule would delete, and
 * deleting it. The rules are in lib/retention.ts.
 *
 * Each kind has one `where` — `olderThan` below — used by both the count and
 * the delete, so the number on the screen is the number that goes.
 */

/** The records of one kind that are finished and older than `cutoff`. */
function olderThan(kind: RetentionKind, cutoff: Date) {
  switch (kind) {
    case "PRAYER_REQUESTS":
      // Who prayed for a request goes with it (cascade).
      return { model: prisma.prayerRequest, where: { createdAt: { lt: cutoff } } };
    case "FORM_SUBMISSIONS":
      // Answers go with their submission (cascade).
      return { model: prisma.formSubmission, where: { createdAt: { lt: cutoff } } };
    case "EVENT_REGISTRATIONS":
      // By when the event ended, not when somebody signed up: a sign-up for
      // next summer's camp made last autumn is still in use.
      return {
        model: prisma.eventRegistration,
        where: {
          event: { OR: [{ endsAt: { lt: cutoff } }, { endsAt: null, startsAt: { lt: cutoff } }] },
        },
      };
    case "GROUP_MESSAGES":
      return { model: prisma.groupMessage, where: { createdAt: { lt: cutoff } } };
    case "LIVE_CHAT":
      return { model: prisma.liveChatMessage, where: { createdAt: { lt: cutoff } } };
    case "TEXT_MESSAGES":
      return { model: prisma.smsMessage, where: { createdAt: { lt: cutoff } } };
    case "ANNOUNCEMENT_DELIVERIES":
      // Only finished sends: deleting the list from under a send in progress
      // would stop it part way, which is worse than it ever having started.
      return {
        model: prisma.broadcastRecipient,
        where: { broadcast: { status: { in: ["SENT" as const, "CANCELLED" as const] }, createdAt: { lt: cutoff } } },
      };
    case "INBOX":
      return { model: prisma.notification, where: { createdAt: { lt: cutoff } } };
    case "FEEDBACK":
      // Dealt-with reports, and what was merged into them — but never an
      // original while something merged into it is newer, which would leave
      // that person's report pointing at nothing.
      return {
        model: prisma.feedback,
        where: {
          OR: [
            {
              status: { in: ["DONE" as const, "DECLINED" as const] },
              updatedAt: { lt: cutoff },
              duplicates: { none: { updatedAt: { gte: cutoff } } },
            },
            {
              status: "DUPLICATE" as const,
              updatedAt: { lt: cutoff },
              duplicateOf: { status: { in: ["DONE" as const, "DECLINED" as const] }, updatedAt: { lt: cutoff } },
            },
          ],
        },
      };
    case "FOLLOW_UPS":
      return {
        model: prisma.followUp,
        where: { status: { in: ["DONE" as const, "DISMISSED" as const] }, updatedAt: { lt: cutoff } },
      };
    case "HIRE_ENQUIRIES":
      // Sessions go with the hire (cascade); their room bookings were let go
      // when it was declined or cancelled.
      return {
        model: prisma.hire,
        where: {
          status: { in: ["DECLINED" as const, "CANCELLED" as const] },
          invoiceNumber: null,
          depositState: { in: ["NONE" as const, "RETURNED" as const] },
          updatedAt: { lt: cutoff },
        },
      };
    case "TRIP_SIGNUPS":
      // Counted from the trip's last day. Payments stay — they keep the trip
      // and the child's name themselves, and they're in the accounts.
      return { model: prisma.tripSignup, where: { trip: { endsOn: { lt: cutoff } } } };
    case "PASTORAL_CARE": {
      // Visits and notes go with their case (cascade). A bereavement is kept
      // past its first anniversary, whatever the period, so the last
      // reminder isn't deleted before it's sent.
      const anniversaryPassed = new Date(Date.now() - (366 + MILESTONE_GRACE_DAYS + 1) * 86_400_000);
      return {
        model: prisma.careCase,
        where: {
          closedAt: { lt: cutoff },
          OR: [{ bereavementOn: null }, { bereavementOn: { lt: anniversaryPassed } }],
        },
      };
    }
  }
}

// One signature for every model's count and deleteMany, which TypeScript
// can't unify across ten delegates on its own.
type Delegate = {
  count: (args: { where: unknown }) => Promise<number>;
  deleteMany: (args: { where: unknown }) => Promise<{ count: number }>;
};

async function countOlder(kind: RetentionKind, cutoff: Date): Promise<number> {
  const { model, where } = olderThan(kind, cutoff);
  return (model as unknown as Delegate).count({ where });
}

async function deleteOlder(kind: RetentionKind, cutoff: Date): Promise<number> {
  const { model, where } = olderThan(kind, cutoff);
  return (await (model as unknown as Delegate).deleteMany({ where })).count;
}

/** Every kind's period, "keep" (null) where nobody has set one. */
export async function retentionRules(): Promise<Map<RetentionKind, number | null>> {
  const rows = await prisma.retentionRule.findMany();
  return new Map(RETENTION_KINDS.map(({ kind }) => [kind, rows.find((row) => row.kind === kind)?.months ?? null]));
}

/**
 * Each kind as the screen shows it: its period; what that period deletes
 * tonight and what it will delete over the next thirty days; and, while it is
 * still "keep", what the suggested period would delete — so the decision is
 * made knowing its size.
 */
export async function retentionOverview(now: Date) {
  const rules = await retentionRules();
  const inThirtyDays = new Date(now.getTime() + 30 * 86_400_000);
  return Promise.all(
    RETENTION_KINDS.map(async (info) => {
      const months = rules.get(info.kind) ?? null;
      const [dueNow, dueSoon, ifSuggested] = await Promise.all([
        months ? countOlder(info.kind, cutoffFor(now, months)) : Promise.resolve(null),
        months ? countOlder(info.kind, cutoffFor(inThirtyDays, months)) : Promise.resolve(null),
        months ? Promise.resolve(null) : countOlder(info.kind, cutoffFor(now, info.suggestedMonths)),
      ]);
      return {
        ...info,
        months,
        dueNow,
        dueInThirtyDays: dueSoon === null || dueNow === null ? null : dueSoon - dueNow,
        ifSuggested,
      };
    }),
  );
}

/** Sets one kind's period. Deletes nothing — that happens tonight, or on "Delete now". */
export async function setRetention(kind: RetentionKind, months: number | null, byEmail: string) {
  await prisma.retentionRule.upsert({
    where: { kind },
    create: { kind, months, updatedByEmail: byEmail },
    update: { months, updatedByEmail: byEmail },
  });
  await logAudit(byEmail, "update", "retention", kind, periodLabel(months));
}

/**
 * Deletes everything past its period — every kind with a period, or just one.
 *
 * Each kind that deleted anything is recorded with its cutoff and count, and
 * the audit log gets the same, so "what happened to the 2024 prayer
 * requests" has an answer that doesn't depend on anybody remembering.
 */
export async function applyRetention(now: Date, byEmail: string | null, onlyKind?: RetentionKind) {
  const rules = await retentionRules();
  const done: { kind: RetentionKind; cutoff: Date; deleted: number }[] = [];
  for (const { kind } of RETENTION_KINDS) {
    if (onlyKind && kind !== onlyKind) continue;
    const months = rules.get(kind);
    if (!months) continue;
    const cutoff = cutoffFor(now, months);
    const deleted = await deleteOlder(kind, cutoff);
    if (deleted === 0) continue;
    await prisma.retentionRun.create({ data: { kind, cutoff, deleted, byEmail } });
    await logAudit(byEmail ?? "retention (nightly)", "delete", "retention", kind, `${deleted} older than ${cutoff.toISOString().slice(0, 10)}`);
    done.push({ kind, cutoff, deleted });
  }
  return done;
}

export async function retentionHistory(take = 30) {
  return prisma.retentionRun.findMany({ orderBy: { ranAt: "desc" }, take });
}
