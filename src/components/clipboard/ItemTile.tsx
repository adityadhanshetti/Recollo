import { categoryIcons } from "../../sections";
import { imageUrl } from "../../services/backend";
import { cssColor } from "../../services/colors";
import type { ItemSummary } from "../../types";

/** The square at the start of a row: the color or picture itself, or a quiet icon. */
export function ItemTile({ item, isSmall = false }: { item: ItemSummary; isSmall?: boolean }) {
  const size = isSmall ? "size-7 rounded-md" : "size-8 rounded-lg";
  if (item.category === "color") {
    return (
      <span className={`${size} flex-none border border-line`} style={{ background: cssColor(item.excerpt) }} aria-hidden="true" />
    );
  }
  if (item.category === "image") {
    return (
      <img
        src={imageUrl(item, "thumbnail")}
        alt=""
        loading="lazy"
        draggable={false}
        className={`${size} flex-none border border-line bg-card object-cover`}
      />
    );
  }
  const Icon = categoryIcons[item.category];
  return (
    <span className={`${size} grid flex-none place-items-center border border-line bg-card text-faint`} aria-hidden="true">
      <Icon size={16} strokeWidth={1.5} />
    </span>
  );
}
