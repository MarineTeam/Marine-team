import Link from "next/link";
import { parseNewsBody, type Block, type Inline } from "@/lib/news-markup";

/**
 * A news post's body, on the page.
 *
 * Every string here reaches the page as a React text child or a checked
 * attribute, never as markup — see lib/news-markup.ts for why that is the
 * whole design. Hook-free on purpose, so the editor's preview renders with
 * this same component and what a writer sees is exactly what readers get.
 */
export function NewsBody({ source }: { source: string }) {
  const blocks = parseNewsBody(source);
  return (
    <div className="space-y-4 text-[15px] leading-relaxed text-ink">
      {blocks.map((block, index) => (
        <BlockView key={index} block={block} />
      ))}
    </div>
  );
}

function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case "paragraph":
      return (
        <p>
          <Pieces pieces={block.content} />
        </p>
      );
    case "heading":
      return block.level === 2 ? (
        <h2 className="pt-2 text-xl font-semibold tracking-tight">
          <Pieces pieces={block.content} />
        </h2>
      ) : (
        <h3 className="pt-1 text-base font-semibold">
          <Pieces pieces={block.content} />
        </h3>
      );
    case "list": {
      const items = block.items.map((item, index) => (
        <li key={index}>
          <Pieces pieces={item} />
        </li>
      ));
      return block.ordered ? (
        <ol start={block.start === 1 ? undefined : block.start} className="list-decimal space-y-1 pl-6">
          {items}
        </ol>
      ) : (
        <ul className="list-disc space-y-1 pl-6">{items}</ul>
      );
    }
    case "quote":
      return (
        <blockquote className="border-l-2 border-sep pl-4 text-sec italic">
          <Pieces pieces={block.content} />
        </blockquote>
      );
    case "image":
      return (
        <figure className="space-y-1">
          {/* An address a writer pasted, from wherever the picture lives — the
              same reason series covers are unoptimized (see next.config.ts). */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={block.src} alt={block.alt} loading="lazy" className="w-full rounded-lg border border-sep" />
          {block.alt && <figcaption className="text-xs text-ter">{block.alt}</figcaption>}
        </figure>
      );
    case "rule":
      return <hr className="border-sep" />;
  }
}

function Pieces({ pieces }: { pieces: readonly Inline[] }) {
  return (
    <>
      {pieces.map((piece, index) => (
        <Piece key={index} piece={piece} />
      ))}
    </>
  );
}

function Piece({ piece }: { piece: Inline }) {
  switch (piece.kind) {
    case "text":
      return <>{piece.text}</>;
    case "break":
      return <br />;
    case "strong":
      return (
        <strong className="font-semibold">
          <Pieces pieces={piece.children} />
        </strong>
      );
    case "em":
      return (
        <em>
          <Pieces pieces={piece.children} />
        </em>
      );
    case "link":
      // Paths on this site go through the router; everything else is an
      // ordinary link. The href has already been through safeHref.
      return piece.href.startsWith("/") ? (
        <Link href={piece.href} className="text-accent underline-offset-2 hover:underline">
          <Pieces pieces={piece.children} />
        </Link>
      ) : (
        <a href={piece.href} className="text-accent underline-offset-2 hover:underline">
          <Pieces pieces={piece.children} />
        </a>
      );
  }
}
