"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { redactPath } from "@/lib/feedback";

/**
 * "Tell us", carrying the page it was pressed on — so a report that starts
 * with "this page" can say which one.
 *
 * Redacted here as well as on the server. The server would strip a share
 * link's token before keeping anything, but by then it would already have
 * been written into the next address — into history, and the server's access
 * logs. Taking it out before the link is built means it never travels at all.
 */
export function TellUsLink({ label, className }: { label: string; className?: string }) {
  const pathname = usePathname();
  const from = redactPath(pathname);
  const href = from && from !== "/feedback" ? `/feedback?from=${encodeURIComponent(from)}` : "/feedback";
  return (
    // No prefetch: it's in the footer of every page, and fetching a rarely
    // pressed page ahead of time on every view is a server round trip each.
    <Link href={href} prefetch={false} className={className}>
      {label}
    </Link>
  );
}
