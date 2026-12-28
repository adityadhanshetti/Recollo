import type { ItemSummary } from "../../types";
import type { Column, ColumnId } from "./use-board";

export interface Selection {
  column: ColumnId;
  id: number;
}

/** Items per row in the grid view. */
export const gridColumns = 2;

/** The rows of a column as they are drawn. Pinned items have rows of their own. */
function rows(column: Column, isGrid: boolean): ItemSummary[][] {
  const size = isGrid ? gridColumns : 1;
  const chunk = (items: ItemSummary[]) =>
    Array.from({ length: Math.ceil(items.length / size) }, (_, row) => items.slice(row * size, (row + 1) * size));
  return [...chunk(column.pinned), ...chunk(column.recent)];
}

export function findItem(columns: Column[], selection: Selection | null): ItemSummary | undefined {
  const column = columns.find((candidate) => candidate.id === selection?.column);
  return column && [...column.pinned, ...column.recent].find((item) => item.id === selection?.id);
}

/** The newest copy, which is what someone most likely wants. Pinned items are one step above it. */
export function firstSelection(columns: Column[]): Selection | null {
  const column = columns[0];
  const item = column?.recent[0] ?? column?.pinned[0];
  return item ? { column: column.id, id: item.id } : null;
}

export type Direction = "up" | "down" | "left" | "right" | "next" | "previous" | "pageUp" | "pageDown";

/** Where an arrow key leads. Left and right pass from one column into the next. */
export function move(columns: Column[], grids: ReadonlySet<ColumnId>, from: Selection | null, direction: Direction): Selection | null {
  const x = columns.findIndex((column) => column.id === from?.column);
  if (x < 0 || !from) return firstSelection(columns);
  const at = (column: Column) => rows(column, grids.has(column.id));
  const own = at(columns[x]);
  const y = own.findIndex((row) => row.some((item) => item.id === from.id));
  if (y < 0) return firstSelection(columns);
  const place = own[y].findIndex((item) => item.id === from.id);
  const pick = (column: Column, row: ItemSummary[] | undefined, position: number) => {
    const item = row?.[Math.min(position, row.length - 1)];
    return item ? { column: column.id, id: item.id } : from;
  };
  const vertical = (by: number) => pick(columns[x], own[Math.min(Math.max(y + by, 0), own.length - 1)], place);
  const sideways = (by: number, wraps: boolean) => {
    const target = columns[wraps ? (x + by + columns.length) % columns.length : x + by];
    if (!target) return from;
    const theirs = at(target);
    // Tab starts a column at its top. Arrows stay at about the same height.
    return pick(target, theirs[wraps ? 0 : Math.min(y, theirs.length - 1)], by < 0 && !wraps ? gridColumns : 0);
  };
  if (direction === "up") return vertical(-1);
  if (direction === "down") return vertical(1);
  if (direction === "pageUp") return vertical(-6);
  if (direction === "pageDown") return vertical(6);
  if (direction === "next") return sideways(1, true);
  if (direction === "previous") return sideways(-1, true);
  if (direction === "right") return own[y][place + 1] ? pick(columns[x], own[y], place + 1) : sideways(1, false);
  return place > 0 ? pick(columns[x], own[y], place - 1) : sideways(-1, false);
}

export const directions: Record<string, Direction | undefined> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  PageUp: "pageUp",
  PageDown: "pageDown",
};
