import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef, type KeyboardEvent } from "react";
import type { ItemSummary } from "../../types";
import { ItemRow } from "./ItemRow";

interface ItemListProps {
  items: ItemSummary[];
  selectedId: number | null;
  copiedId: number | null;
  onSelect: (id: number) => void;
  onCopy: (id: number) => void;
  onDelete: (id: number) => void;
  onEndReached: () => void;
}

const rowHeight = 58;
const rowId = (id: number) => `item-${id}`;

export function ItemList({ items, selectedId, copiedId, onSelect, onCopy, onDelete, onEndReached }: ItemListProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => rowHeight,
    getItemKey: (index) => items[index].id,
    overscan: 6,
  });
  const rows = virtualizer.getVirtualItems();
  const lastIndex = rows.at(-1)?.index ?? 0;

  useEffect(() => {
    if (items.length > 0 && lastIndex >= items.length - 10) onEndReached();
  }, [lastIndex, items.length, onEndReached]);

  const move = (index: number) => {
    const target = Math.min(Math.max(index, 0), items.length - 1);
    if (!items[target]) return;
    onSelect(items[target].id);
    virtualizer.scrollToIndex(target);
  };

  const handleKey = (event: KeyboardEvent) => {
    const current = items.findIndex((item) => item.id === selectedId);
    const actions: Record<string, () => void> = {
      ArrowDown: () => move(current + 1),
      ArrowUp: () => move(current - 1),
      Home: () => move(0),
      End: () => move(items.length - 1),
      PageDown: () => move(current + 8),
      PageUp: () => move(current - 8),
      Enter: () => selectedId !== null && onCopy(selectedId),
      Delete: () => selectedId !== null && onDelete(selectedId),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  return (
    <div
      ref={scroller}
      role="listbox"
      aria-label="Clipboard items"
      aria-activedescendant={selectedId === null ? undefined : rowId(selectedId)}
      tabIndex={0}
      onKeyDown={handleKey}
      className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 focus-visible:outline-offset-[-2px]"
    >
      <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {rows.map((row) => {
          const item = items[row.index];
          return (
            <div key={row.key} className="absolute inset-x-0 top-0" style={{ transform: `translateY(${row.start}px)` }}>
              <ItemRow
                id={rowId(item.id)}
                item={item}
                isSelected={item.id === selectedId}
                isCopied={item.id === copiedId}
                onSelect={() => onSelect(item.id)}
                onActivate={() => onCopy(item.id)}
                onCopy={() => onCopy(item.id)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
