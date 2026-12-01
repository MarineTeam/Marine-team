"use client";

import "./globals.css";

/**
 * When the root layout itself fails — the frame every page sits in.
 *
 * Plainer than the ordinary error screen on purpose. It replaces the whole
 * document, so it has no layout, no settings and no language to draw on, and
 * the usual reason to be here is that the database or the configuration is
 * down. A report box would fail for the same reason the page did, and whether
 * "Tell us" is even switched on can't be known. So: what happened, and the two
 * ways out.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="min-h-full bg-bg">
        <title>Something went wrong</title>
        <div className="mx-auto max-w-xl space-y-5 px-4 py-16">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">Something went wrong</h1>
            <p className="mt-2 text-sec">The site couldn&apos;t be shown just now. Trying again often works.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => retry()} className="btn-primary rounded-md px-4 py-2 text-sm text-white">
              Try again
            </button>
            {/* A full load: with the root layout gone there may be no router to navigate with. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="text-sm text-accent hover:underline">
              Go to the home page
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
