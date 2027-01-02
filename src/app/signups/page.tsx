import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { isPluginEnabled } from "@/lib/plugins";
import { sheetLine, spanLabel } from "@/lib/signups";
import { openSheets } from "@/lib/signups-query";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign-up sheets" };

/**
 * What needs doing, and who is doing it. Members only: a sheet says who will
 * be where, and a meal train says which family is having a hard time.
 */
export default async function SignupsPage() {
  if (!(await isPluginEnabled("signups"))) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?returnTo=/signups");
  const sheets = await openSheets(user.id);
  const meals = sheets.filter((sheet) => sheet.kind === "MEAL_TRAIN");
  const others = sheets.filter((sheet) => sheet.kind === "SHEET");

  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-ink">Sign-up sheets</h1>
        <p className="mt-1 text-sm text-sec">Put your name down for something that needs doing.</p>
      </div>

      {sheets.length === 0 && (
        <p className="rounded-lg border border-dashed border-sep p-8 text-center text-sm text-sec">
          Nothing to sign up for just now.
        </p>
      )}

      {meals.length > 0 && <SheetList heading="Meals" sheets={meals} />}
      {others.length > 0 && <SheetList heading={meals.length > 0 ? "Everything else" : null} sheets={others} />}
    </div>
  );
}

function SheetList({
  heading,
  sheets,
}: {
  heading: string | null;
  sheets: Awaited<ReturnType<typeof openSheets>>;
}) {
  return (
    <section className="space-y-2">
      {heading && <h2 className="text-[11px] font-bold tracking-[0.08em] text-ter uppercase">{heading}</h2>}
      <ul className="divide-y divide-sep rounded-lg border border-sep">
        {sheets.map((sheet) => (
          <li key={sheet.slug}>
            <Link href={`/signups/${sheet.slug}`} className="block px-4 py-3 hover:bg-hover">
              <span className="block text-sm font-medium text-ink">
                {sheet.title}
                {sheet.signedUp && <span className="ml-2 text-xs font-normal text-accent">You&apos;re on this</span>}
              </span>
              <span className="block text-xs text-sec">
                {[
                  sheet.open ? sheetLine(sheet.slots) : "Closed",
                  spanLabel(sheet.firstDay, sheet.lastDay),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              {sheet.description && <span className="mt-1 line-clamp-2 block text-sm text-sec">{sheet.description}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
