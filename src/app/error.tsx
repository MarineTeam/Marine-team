"use client";

import { ErrorScreen } from "@/components/error-screen";

/**
 * Any page that throws lands here, inside the app's own chrome, instead of on
 * Next's generic message. See components/error-screen.tsx.
 */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} />;
}
