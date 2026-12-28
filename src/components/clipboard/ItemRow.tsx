import { Check, Copy } from "lucide-react";
import type { MouseEvent } from "react";
import { applicationName, copiedAt, fileCountLabel, languageName, linkHost, rowText } from "../../services/format";
import type { ItemSummary } from "../../types";
import { ClipMark } from "../ui/ClipMark";
import { ItemTile } from "./ItemTile";

interface ItemRowProps {
  item: ItemSummary;
  id: string;
  isSelected: boolean;
  isCopied?: boolean;
  onSelect: () => void;
  onActivate: () => void;
  onCopy?: () => void;
}

export function ItemRow({ item, id, isSelected, isCopied, onSelect, onActivate, onCopy }: ItemRowProps) {
  const stop = (event: MouseEvent, action?: () => void) => {
    event.stopPropagation();
    action?.();
  };

  return (
    <div
      id={id}
      role="option"
      aria-selected={isSelected}
      onClick={onSelect}
      onDoubleClick={onActivate}
      className={`group flex h-14 items-center gap-3 rounded-[10px] px-3 transition-colors ${isSelected ? "bg-raised" : "hover:bg-raised/50"}`}
    >
      <ItemTile item={item} />
      <div className="min-w-0 flex-1">
        <p className={`truncate ${item.category === "code" || item.category === "color" ? "font-mono text-[13px]" : ""}`}>
          {rowText(item)}
        </p>
        <p className="truncate text-xs text-faint">{describe(item)}</p>
      </div>
      {onCopy && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Copy"
          title="Copy"
          onClick={(event) => stop(event, onCopy)}
          onDoubleClick={(event) => stop(event)}
          className={`grid size-8 flex-none place-items-center rounded-md text-soft transition-[color,background-color,opacity] hover:bg-card hover:text-ink ${
            isCopied ? "text-moss" : "opacity-0 group-hover:opacity-100 group-aria-selected:opacity-100"
          }`}
        >
          {isCopied ? <Check size={16} strokeWidth={1.5} /> : <Copy size={16} strokeWidth={1.5} />}
        </button>
      )}
      <span className="w-3 flex-none">
        {item.isPinned && (
          <>
            <ClipMark className="h-5 text-moss" />
            <span className="sr-only">Pinned</span>
          </>
        )}
      </span>
    </div>
  );
}

function describe(item: ItemSummary): string {
  const parts = [copiedAt(item.lastCopiedAt)];
  if (item.category === "code") parts.unshift(languageName(item.language));
  if (item.fileCount > 1) parts.unshift(fileCountLabel(item));
  if (item.category === "link") parts.unshift(linkHost(item.excerpt.trim()));
  if (item.sourceApplication) parts.push(applicationName(item.sourceApplication));
  if (item.copyCount > 1) parts.push(`copied ${item.copyCount} times`);
  return parts.filter(Boolean).join(" · ");
}
