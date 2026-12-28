import { memo, useMemo } from "react";
import { fileCountLabel, linkHost, rowText } from "../../services/format";
import type { ItemSummary } from "../../types";
import { CountBadge, ItemTile } from "../clipboard/ItemTile";
import { Picture } from "../clipboard/Picture";
import { highlight } from "../previews/highlight";
import { cssColor } from "../../services/colors";

const shownLines = 4;

/** One item of the board. Each type of copy looks like what it is. */
export const BoardItem = memo(function BoardItem({ item, isGrid }: { item: ItemSummary; isGrid: boolean }) {
  if (isGrid) return <GridItem item={item} />;
  if (item.category === "code") return <CodeItem item={item} />;
  return (
    <div className="flex min-h-12 items-center gap-3 px-2 py-1.5">
      <ItemTile item={item} className="size-9 rounded-lg" />
      <div className="min-w-0 flex-1">
        <Label item={item} />
      </div>
    </div>
  );
});

function Label({ item }: { item: ItemSummary }) {
  if (item.category === "link") {
    const link = item.excerpt.trim();
    const { title, address } = describeLink(link);
    return (
      <>
        <p className="truncate font-medium">{title}</p>
        <p className="truncate text-xs text-link">{address}</p>
      </>
    );
  }
  if (item.fileCount > 1) {
    return (
      <>
        <p className="truncate font-medium">{fileCountLabel(item)}</p>
        <p className="truncate text-xs text-faint">{rowText(item)}</p>
      </>
    );
  }
  if (item.category === "color") return <p className="line-clamp-2 font-mono text-xs break-words">{item.excerpt.trim()}</p>;
  if (item.category === "text") return <p className="line-clamp-2 text-[13px] leading-[18px] break-words">{item.excerpt.trim()}</p>;
  return <p className="line-clamp-2 text-[13px] leading-[18px] break-words">{rowText(item)}</p>;
}

/** The page name comes from the address itself, because asking the site would need the internet. */
export function describeLink(link: string): { title: string; address: string } {
  const host = linkHost(link).replace(/^www\./, "");
  const address = link.replace(/^[a-z]+:\/\//i, "").replace(/^www\./, "").replace(/\/$/, "");
  const path = address.split(/[?#]/)[0].split("/").slice(1).filter(Boolean);
  let name = path.at(-1) ?? "";
  try {
    name = decodeURIComponent(name);
  } catch {
    // Kept as it was copied.
  }
  const words = name.replace(/\.[a-z]{2,5}$/i, "").replace(/[-_+]+/g, " ").trim();
  // Numbers and codes name nothing.
  const isReadable = /[a-z]{3}/i.test(words) && !/\d{4}|[a-z]\d+[a-z]/i.test(words) && words.length <= 80;
  return { title: isReadable ? words.charAt(0).toUpperCase() + words.slice(1) : host || address, address };
}

function CodeItem({ item }: { item: ItemSummary }) {
  const code = useMemo(() => {
    const lines = item.excerpt.replace(/\t/g, "  ").split(/\r?\n/).filter((line) => line.trim() !== "").slice(0, shownLines);
    const indent = Math.min(...lines.map((line) => line.length - line.trimStart().length));
    return highlight(lines.map((line) => line.slice(indent, indent + 200)).join("\n"), item.language);
  }, [item.excerpt, item.language]);
  return (
    <div className="p-1">
      <pre className="code overflow-hidden text-ellipsis rounded-lg pane border border-line bg-card px-3 py-2 font-mono text-xs leading-[18px]">{code}</pre>
    </div>
  );
}

function GridItem({ item }: { item: ItemSummary }) {
  return (
    <div className="p-1.5 text-center">
      <span className="relative mx-auto block w-full">
        {item.category === "color" ? (
          <span className="block aspect-4/3 w-full rounded-lg border border-line" style={{ background: cssColor(item.excerpt) }} aria-hidden="true" />
        ) : (
          <Picture key={item.id} item={item} className="aspect-4/3 w-full rounded-lg" />
        )}
        {item.fileCount > 1 && <CountBadge item={item} />}
      </span>
      <p className={`mt-1.5 line-clamp-2 text-xs leading-4 break-words ${item.category === "color" ? "font-mono" : ""}`}>
        {item.category === "color" ? item.excerpt.trim() : rowText(item)}
      </p>
    </div>
  );
}
