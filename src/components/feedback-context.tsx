"use client";

import { createContext } from "react";
import type { Messages } from "@/lib/i18n/en";

/**
 * What the error screen needs to know about "Tell us": whether it's switched
 * on, and the words in the reader's language.
 *
 * Handed down from the root layout as a *promise*, not a value. The layout
 * would otherwise have to wait for the plugin settings before sending a
 * single byte of any page; as a promise it starts the work and streams on,
 * and only an error screen — rare — ever waits for the answer. The promise
 * never rejects (see feedbackChrome), because an error screen that throws
 * hands the problem up to the bare global one.
 */
export type FeedbackChrome = { enabled: boolean; t: Messages["feedback"] };

export const FeedbackContext = createContext<Promise<FeedbackChrome> | null>(null);

export function FeedbackProvider({ value, children }: { value: Promise<FeedbackChrome>; children: React.ReactNode }) {
  return <FeedbackContext value={value}>{children}</FeedbackContext>;
}
