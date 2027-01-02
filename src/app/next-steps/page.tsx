import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { myNextSteps } from "@/lib/next-steps-query";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your next steps" };

/**
 * A newcomer's own view of the path: what they've done, and what's next.
 * Only for somebody on it — there's nothing here for anybody else.
 */
export default async function NextStepsPage() {
  if (!(await isPluginEnabled("next-steps"))) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/next-steps");
  const path = await myNextSteps(user);
  if (!path) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div>
        <Link href="/profile" className="text-sm text-sec hover:text-ink">
          ← Profile
        </Link>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink">Your next steps</h1>
        <p className="mt-1 text-sm text-sec">
          {path.finished
            ? "You've done every one — welcome. We're glad you're here."
            : "A few ways into church life, in the order most people take them. There's no hurry, and any order is fine."}
        </p>
      </div>
      <ol className="space-y-2">
        {path.steps.map((step, index) => {
          const current = step.id === path.currentId;
          return (
            <li
              key={step.id}
              className={`flex gap-3 rounded-lg border p-4 ${current ? "border-accent" : "border-sep"}`}
              aria-current={current ? "step" : undefined}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  step.done ? "bg-accent text-white" : current ? "border border-accent text-accent" : "border border-sep text-ter"
                }`}
                aria-hidden="true"
              >
                {step.done ? "✓" : index + 1}
              </span>
              <div className="min-w-0">
                <p className={`text-sm font-medium ${step.done ? "text-sec" : "text-ink"}`}>
                  {step.title}
                  {step.done && <span className="sr-only"> (done)</span>}
                  {current && <span className="ml-2 text-xs font-normal text-accent">Next</span>}
                </p>
                {step.detail && !step.done && <p className="mt-1 text-sm whitespace-pre-line text-sec">{step.detail}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
