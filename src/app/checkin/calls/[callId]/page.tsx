import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CallAnswer } from "@/components/checkin-call-answer";
import { ApiError } from "@/lib/api-guard";
import { callsEnabled } from "@/lib/checkin-calls-guard";
import { callForParent } from "@/lib/checkin-calls-query";
import { getCurrentUser } from "@/lib/current-user";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your child's room", robots: { index: false, follow: false } };

/**
 * Where the notification opens: which room, why, the code, and "On my way".
 * Only for an adult of the child's household — anybody else gets a 404.
 */
export default async function CallPage(props: { params: Promise<{ callId: string }> }) {
  if (!(await callsEnabled())) notFound();
  const { callId } = await props.params;
  const user = await getCurrentUser();
  if (!user) redirect(`/auth/login?returnTo=/checkin/calls/${callId}`);
  const call = await callForParent(callId, user).catch((error) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <CallAnswer call={call} />
    </div>
  );
}
