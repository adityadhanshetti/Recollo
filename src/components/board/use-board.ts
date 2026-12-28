import { useCallback, useEffect, useRef, useState } from "react";
import { backend, errorMessage } from "../../services/backend";
import type { Cursor, HistorySection, ItemSummary } from "../../types";

export type ColumnId = Exclude<HistorySection, "pinned">;

export interface Column {
  id: ColumnId;
  pinned: ItemSummary[];
  recent: ItemSummary[];
  cursor: Cursor | null;
}

const pageSize = 30;
export const typeColumns: ColumnId[] = ["text", "code", "links", "files", "images", "colors"];

/** Loads every column at once, pinned items first, and keeps them current. */
export function useBoard(ids: ColumnId[], search: string, onError: (message: string) => void, sourceApplication?: string) {
  const [columns, setColumns] = useState<Column[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const request = useRef(0);
  const loading = useRef(new Set<ColumnId>());
  const wanted = ids.join();

  const load = useCallback(async () => {
    const current = ++request.current;
    const filter = { search, sourceApplication, limit: pageSize };
    try {
      const loaded = await Promise.all(
        (wanted.split(",") as ColumnId[]).map(async (id): Promise<Column> => {
          const [pinned, recent] = await Promise.all([
            backend.getHistory({ ...filter, section: id, pinned: true }),
            backend.getHistory({ ...filter, section: id, pinned: false }),
          ]);
          return { id, pinned: pinned.items, recent: recent.items, cursor: recent.nextCursor };
        }),
      );
      if (current !== request.current) return;
      setColumns(loaded);
      setIsLoaded(true);
    } catch (error) {
      if (current === request.current) onError(errorMessage(error));
    }
  }, [wanted, search, sourceApplication, onError]);

  const loadMore = useCallback(
    async (column: Column) => {
      if (!column.cursor || loading.current.has(column.id)) return;
      loading.current.add(column.id);
      const current = request.current;
      try {
        const page = await backend.getHistory({
          section: column.id, search, sourceApplication, pinned: false, limit: pageSize, cursor: column.cursor,
        });
        if (current !== request.current) return;
        const known = new Set(column.recent.map((item) => item.id));
        const recent = [...column.recent, ...page.items.filter((item) => !known.has(item.id))];
        setColumns((all) => all.map((other) => (other.id === column.id ? { ...other, recent, cursor: page.nextCursor } : other)));
      } catch (error) {
        onError(errorMessage(error));
      } finally {
        loading.current.delete(column.id);
      }
    },
    [search, sourceApplication, onError],
  );

  useEffect(() => void load(), [load]);

  const reload = useRef(load);
  reload.current = load;
  useEffect(() => {
    // Several copies in a row cause one reload.
    let pending: ReturnType<typeof setTimeout> | undefined;
    const changed = () => {
      clearTimeout(pending);
      pending = setTimeout(() => void reload.current(), 40);
    };
    const subscriptions = [backend.onItemAdded(changed), backend.onItemUpdated(changed), backend.onItemDeleted(changed)];
    return () => {
      clearTimeout(pending);
      for (const subscription of subscriptions) void subscription.then((unlisten) => unlisten());
    };
  }, []);

  /** Columns without items would only take space from the others. */
  const filled = columns.filter((column) => column.pinned.length + column.recent.length > 0);
  return { columns: filled, isLoaded, load, loadMore };
}
