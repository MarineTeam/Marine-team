import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OccasionEnquiry } from "@/components/occasion-enquiry";
import { getCurrentUser } from "@/lib/current-user";
import { myOccasions } from "@/lib/occasions-query";
import { isPluginEnabled } from "@/lib/plugins";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Baptisms, weddings and funerals" };

/** Asking for a baptism, a wedding or a funeral — open to anybody, account or not. */
export default async function OccasionsPage() {
  if (!(await isPluginEnabled("occasions"))) notFound();
  const user = await getCurrentUser();
  const mine = user ? await myOccasions(user) : [];

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-ink">Baptisms, weddings and funerals</h1>
        <p className="mt-1 text-sm text-sec">
          Whether you come every week or have never been, we&apos;d be glad to hear from you. Tell us a little about what you&apos;re
          hoping for and somebody will be in touch — there&apos;s no commitment in asking.
        </p>
      </div>
      <OccasionEnquiry signedIn={Boolean(user)} defaults={{ name: user?.displayName ?? user?.name ?? "", email: user?.email ?? "" }} mine={mine} />
    </div>
  );
}
