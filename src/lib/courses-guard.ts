import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/current-user";
import { ROLL_JOINING } from "@/lib/courses";
import { ensureCapability, ensureStaff, hasCapability } from "@/lib/permissions";
import { isPluginEnabled } from "@/lib/plugins";
import type { User } from "@prisma/client";

/** The plugin on, and somebody signed in — for signing up and leaving. */
export async function courseMember() {
  if (!(await isPluginEnabled("courses"))) {
    return { refused: NextResponse.json({ error: "Not found" }, { status: 404 }) } as const;
  }
  const user = await getCurrentUser();
  if (!user) return { refused: NextResponse.json({ error: "Sign in first." }, { status: 401 }) } as const;
  return { user } as const;
}

/** Whoever runs courses. */
export async function courseRunner() {
  const user = await ensureStaff();
  await ensureCapability(user, "run_courses");
  return user;
}

export async function runsCourses(user: User | null): Promise<boolean> {
  return user ? hasCapability(user, "run_courses") : false;
}

/** Whoever keeps the roll, with the roll switched on: the only people who can add somebody to it from a course. */
export async function keepsRoll(user: User): Promise<boolean> {
  const [people, membership] = await Promise.all([hasCapability(user, "manage_people"), isPluginEnabled("membership")]);
  return people && membership;
}

const text = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((value) => (value?.trim() ? value.trim() : null));

export const courseSchema = z.object({
  title: z.string().trim().min(1, "Give it a name.").max(120),
  summary: text(200),
  description: text(5000),
  leaders: text(200),
  location: text(200),
  capacity: z.number().int().min(1).max(1000).nullable(),
  status: z.enum(["DRAFT", "OPEN", "CLOSED", "FINISHED"]),
  attendToFinish: z.number().int().min(1).max(40).nullable(),
  joinsRollAs: z.enum(ROLL_JOINING as [string, ...string[]]).nullable() as z.ZodType<(typeof ROLL_JOINING)[number] | null>,
  sessions: z
    .array(
      z.object({
        id: z.string().nullable(),
        title: z.string().max(160),
        startsAt: z.string().max(40),
        location: text(200),
        materials: text(10000),
      }),
    )
    .max(40),
});
