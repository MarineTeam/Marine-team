import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AskSermons } from "@/components/ask-sermons";
import { getCurrentUser } from "@/lib/current-user";
import { MAX_QUESTION } from "@/lib/meaning-search";
import { askSermonsAvailable } from "@/lib/sermon-answers-query";

export const metadata: Metadata = { title: "Ask the sermons" };

/**
 * A question put to the church's sermons. `?q=` fills the box — from search,
 * say — but never asks by itself: asking is a button press, so that a link
 * can't spend the church's money or somebody's hourly allowance.
 */
export default async function AskPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  if (!(await askSermonsAvailable())) notFound();
  const [{ q }, user] = await Promise.all([searchParams, getCurrentUser()]);
  const question = (q ?? "").trim().slice(0, MAX_QUESTION);
  if (!user) {
    const back = question ? `/ask?q=${encodeURIComponent(question)}` : "/ask";
    redirect(`/auth/login?returnTo=${encodeURIComponent(back)}`);
  }
  return (
    <div className="max-w-2xl mx-auto px-4 py-10 space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-ink">Ask the sermons</h1>
        <p className="text-sec">
          Ask about anything our preachers might have spoken on. The answer comes only from our own sermons, and each
          point links to the moment it was said so you can hear it for yourself.
        </p>
      </div>
      <AskSermons initial={question} />
    </div>
  );
}
