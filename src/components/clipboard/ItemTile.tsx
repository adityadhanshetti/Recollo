import { categoryIcons } from "../../sections";
import { cssColor } from "../../services/colors";
import { fileCountLabel, linkHost } from "../../services/format";
import type { ItemSummary } from "../../types";
import { Picture } from "./Picture";

interface ItemTileProps {
  item: ItemSummary;
  className?: string;
}

/** The square in front of an item. Every type of copy has its own, so they are told apart at a glance. */
export function ItemTile({ item, className = "size-8 rounded-lg" }: ItemTileProps) {
  if (item.fileCount < 2) return <Tile key={item.id} item={item} className={className} />;
  return (
    <span className="relative flex-none">
      <Tile key={item.id} item={item} className={className} />
      <CountBadge item={item} />
    </span>
  );
}

/** Says how many files were copied together. */
export function CountBadge({ item }: { item: ItemSummary }) {
  return (
    <span
      title={fileCountLabel(item)}
      className="absolute -right-1.5 -bottom-1.5 grid h-4 min-w-4 place-items-center rounded-md bg-ink px-1 text-[11px] leading-none font-medium text-solid tabular-nums"
    >
      <span aria-hidden="true">{item.fileCount > 99 ? "99+" : item.fileCount}</span>
      <span className="sr-only">{fileCountLabel(item)}</span>
    </span>
  );
}

function Tile({ item, className }: Required<ItemTileProps>) {
  if (item.category === "color") {
    return (
      <span className={`${className} block flex-none border border-line`} style={{ background: cssColor(item.excerpt) }} aria-hidden="true" />
    );
  }
  if (item.category === "image" || item.category === "file") return <Picture item={item} className={className} />;
  const letter = item.category === "link" && linkHost(item.excerpt.trim()).replace(/^www\./, "").charAt(0).toUpperCase();
  const Icon = categoryIcons[item.category];
  return (
    <span
      className={`${className} grid flex-none place-items-center border border-line ${letter ? "bg-link/15 font-medium text-link" : "bg-card text-faint"}`}
      aria-hidden="true"
    >
      {letter || <Icon size={16} strokeWidth={1.5} />}
    </span>
  );
}
