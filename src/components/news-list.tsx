import Link from "next/link";
import { dateLine, excerptOf, newsPath, pictureOf } from "@/lib/news";

export type NewsListPost = {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  body: string;
  coverImageUrl: string | null;
  byline: string | null;
  publishedAt: Date | null;
  memberOnly: boolean;
  pinned: boolean;
};

type Labels = { pinned: string; membersOnly: string };

/**
 * Posts as a list — on /news and in the homepage row, which must look like the
 * same thing so a post found on one is recognised on the other.
 *
 * One panel of hairline-divided rows, as the homepage's browse list is.
 */
export function NewsList({
  posts,
  labels,
  dateLocale,
  compact = false,
}: {
  posts: readonly NewsListPost[];
  labels: Labels;
  dateLocale: string;
  /** The homepage row: no excerpt, smaller picture. */
  compact?: boolean;
}) {
  return (
    <ul className="divide-y divide-sep overflow-hidden rounded-xl border border-sep bg-panel">
      {posts.map((post) => {
        const picture = pictureOf(post);
        const excerpt = compact ? "" : excerptOf(post, 220);
        return (
          <li key={post.id}>
            <Link href={newsPath(post.slug)} className="flex gap-4 p-4 hover:bg-hover">
              <div className="min-w-0 flex-1">
                {(post.pinned || post.memberOnly) && (
                  <p className="mb-1 flex flex-wrap gap-1.5">
                    {post.pinned && (
                      <span className="rounded bg-chip px-1.5 py-0.5 text-[11px] font-medium text-sec">
                        {labels.pinned}
                      </span>
                    )}
                    {post.memberOnly && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                        {labels.membersOnly}
                      </span>
                    )}
                  </p>
                )}
                <h2 className={`${compact ? "text-sm" : "text-base"} font-semibold text-ink`}>{post.title}</h2>
                <p className="mt-0.5 text-xs text-ter">
                  {[post.publishedAt ? dateLine(post.publishedAt, dateLocale) : null, post.byline]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {excerpt && <p className="mt-1.5 line-clamp-3 text-sm text-sec">{excerpt}</p>}
              </div>
              {picture && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={picture}
                  alt=""
                  loading="lazy"
                  className={`${compact ? "h-14 w-20" : "h-20 w-28"} shrink-0 rounded-md border border-sep object-cover`}
                />
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
