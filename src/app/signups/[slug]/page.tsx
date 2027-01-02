import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SignupSheetView } from "@/components/signup-sheet-view";
import { getCurrentUser } from "@/lib/current-user";
import { isPluginEnabled } from "@/lib/plugins";
import { dayLabel } from "@/lib/signups";
import { sheetPage } from "@/lib/signups-query";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign-up sheet" };

export default async function SignupSheetPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await isPluginEnabled("signups"))) notFound();
  const { slug } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/auth/login?returnTo=${encodeURIComponent(`/signups/${slug}`)}`);
  const sheet = await sheetPage(slug, user);
  if (!sheet) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div>
        <Link href="/signups" className="text-sm text-sec hover:text-ink">
          ← Sign-up sheets
        </Link>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink">{sheet.title}</h1>
        {sheet.description && <p className="mt-2 text-sm whitespace-pre-line text-sec">{sheet.description}</p>}
        {!sheet.open && (
          <p className="mt-3 rounded-md border border-sep bg-chip px-3 py-2 text-sm text-sec">
            This sheet has closed{sheet.lastDay ? ` — the last day was ${dayLabel(sheet.lastDay)}` : ""}.
          </p>
        )}
      </div>

      {sheet.details && (
        <section className="space-y-2 rounded-lg border border-sep p-4">
          <h2 className="text-sm font-semibold text-ink">
            {sheet.kind === "MEAL_TRAIN" ? "Where to take it" : "Details"}
          </h2>
          {sheet.details.delivery && <p className="text-sm whitespace-pre-line text-ink">{sheet.details.delivery}</p>}
          {sheet.details.dietary && (
            <p className="text-sm whitespace-pre-line text-ink">
              <span className="font-medium">Food: </span>
              {sheet.details.dietary}
            </p>
          )}
          <p className="text-xs text-ter">
            Only for people with a place on this sheet. Please don&apos;t pass it on.
          </p>
        </section>
      )}
      {sheet.detailsWithheld && (
        <p className="text-sm text-sec">
          {sheet.holdsPlace
            ? "The delivery details were taken down a week after the last day."
            : "Take a place and you'll see where to take it and what they can eat."}
        </p>
      )}

      <SignupSheetView slug={sheet.slug} kind={sheet.kind} slots={sheet.slots} />
    </div>
  );
}
