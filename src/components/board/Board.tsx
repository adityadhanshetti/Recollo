import { LayoutGrid, List } from "lucide-react";
import { useEffect, type MouseEvent, type UIEvent } from "react";
import { categorySections } from "../../sections";
import type { ItemSummary } from "../../types";
import { BoardItem } from "./BoardItem";
import { gridColumns, type Selection } from "./navigation";
import type { Column, ColumnId } from "./use-board";

interface BoardProps {
  id: string;
  columns: Column[];
  grids: ReadonlySet<ColumnId>;
  selection: Selection | null;
  onToggleGrid: (id: ColumnId) => void;
  onLoadMore: (column: Column) => void;
  onItemClick: (selection: Selection, item: ItemSummary, event: MouseEvent) => void;
  onItemDoubleClick?: (item: ItemSummary) => void;
  onItemHover?: (selection: Selection) => void;
}

const canBeGrid: ColumnId[] = ["files", "images", "colors"];
export const optionId = ({ column, id }: Selection) => `${column}-${id}`;

/** One column for each type of copy, side by side. */
export function Board({ id, columns, selection, ...rest }: BoardProps) {
  useEffect(() => {
    if (selection) document.getElementById(optionId(selection))?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selection]);

  return (
    <div id={id} role="listbox" aria-label="Clipboard items" className="flex min-h-0 flex-1 overflow-x-auto">
      {columns.map((column) => (
        <BoardColumn key={column.id} column={column} selection={selection} {...rest} />
      ))}
    </div>
  );
}

type BoardColumnProps = Omit<BoardProps, "id" | "columns"> & { column: Column };

function BoardColumn({ column, grids, selection, onToggleGrid, onLoadMore, onItemClick, onItemDoubleClick, onItemHover }: BoardColumnProps) {
  const label = column.id === "all" ? "History" : categorySections.find((section) => section.id === column.id)?.label;
  const isGrid = grids.has(column.id);
  const hasGrid = canBeGrid.includes(column.id);

  const handleScroll = ({ currentTarget: element }: UIEvent<HTMLDivElement>) => {
    if (element.scrollHeight - element.scrollTop - element.clientHeight < 300) onLoadMore(column);
  };

  const group = (items: ItemSummary[]) => (
    <div className={isGrid ? "grid" : ""} style={isGrid ? { gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))` } : undefined}>
      {items.map((item) => {
        const own: Selection = { column: column.id, id: item.id };
        const isSelected = selection?.column === column.id && selection.id === item.id;
        return (
          <div
            key={item.id}
            id={optionId(own)}
            role="option"
            aria-selected={isSelected}
            onClick={(event) => onItemClick(own, item, event)}
            onDoubleClick={() => onItemDoubleClick?.(item)}
            // A list that appears or scrolls under a resting pointer also reports a move, but one of no distance.
            onMouseMove={({ movementX, movementY }) => {
              if (!isSelected && (movementX !== 0 || movementY !== 0)) onItemHover?.(own);
            }}
            className={`rounded-[10px] transition-colors [content-visibility:auto] [contain-intrinsic-size:auto_52px] ${
              isSelected ? "bg-raised" : onItemHover ? "" : "hover:bg-raised/50"
            }`}
          >
            <BoardItem item={item} isGrid={isGrid} />
          </div>
        );
      })}
    </div>
  );

  return (
    <section role="group" aria-label={label} className="flex min-w-38 flex-1 basis-0 flex-col border-r border-line last:border-r-0">
      <header className="flex h-10 flex-none items-center justify-between pr-2 pl-4 text-xs font-medium text-faint">
        <span aria-hidden="true">{label}</span>
        {hasGrid && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Show ${label} as a ${isGrid ? "list" : "grid"}`}
            title={isGrid ? "Show as a list" : "Show as a grid"}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onToggleGrid(column.id)}
            className="grid size-7 place-items-center rounded-md transition-colors hover:bg-raised hover:text-ink"
          >
            {isGrid ? <List size={14} strokeWidth={1.5} /> : <LayoutGrid size={14} strokeWidth={1.5} />}
          </button>
        )}
      </header>
      <div onScroll={handleScroll} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-1.5 pb-2">
        {column.pinned.length > 0 && (
          <>
            <p className="mx-2 mb-1 text-[11px] text-faint">Pinned</p>
            {group(column.pinned)}
            {column.recent.length > 0 && <div className="mx-2 my-2 border-t border-line" />}
          </>
        )}
        {group(column.recent)}
      </div>
    </section>
  );
}
