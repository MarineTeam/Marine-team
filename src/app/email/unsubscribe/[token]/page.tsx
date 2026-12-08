import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { UnsubscribeButton } from "@/components/unsubscribe-button";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Stop the weekly email",
  robots: { index: false, follow: false },
};

/** "a•••@example.org": enough to recognise your own address, not enough to read somebody else's off a forwarded link. */
function masked(email: string): string {
  const [name, domain] = email.split("@");
  return domain ? `${name.slice(0, 1)}•••@${domain}` : "your address";
}

/**
 * Where the email's "Stop the weekly email" link lands. It asks rather than
 * acts, because mail scanners open every link in an email, and opening this
 * one must not be what unsubscribes anybody.
 */
export default async function UnsubscribePage(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  const user = token.length <= 100
    ? await prisma.user.findUnique({ where: { emailToken: token }, select: { email: true, weeklyEmail: true } })
    : null;
  if (!user) notFound();

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-16">
      <h1 className="text-2xl font-bold tracking-tight text-ink">Stop the weekly email?</h1>
      <p className="text-sec">
        It goes to {masked(user.email)}. Urgent announcements — a cancelled service, a change of venue —
        are a separate choice, and still come.
      </p>
      <UnsubscribeButton token={token} alreadyOff={!user.weeklyEmail} />
    </div>
  );
}
