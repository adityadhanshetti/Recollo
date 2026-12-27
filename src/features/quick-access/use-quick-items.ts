import { useCallback, useEffect, useRef, useState } from "react";
import { backend, errorMessage } from "../../services/backend";
import type { Cursor, HistorySection, ItemSummary } from "../../types";

const pageSize = 30;

/** Pinned items first, then the rest in pages. */
export function useQuickItems(section: HistorySection, search: string, onError: (message: string) => void) {
  const [items, setItems] = useState<ItemSummary[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const cursor = useRef<Cursor | null>(null);
  const request = useRef(0);

  const load = useCallback(async () => {
    const current = ++request.current;
    try {
      const [pinned, recent] = await Promise.all([
        backend.getHistory({ section, search, pinned: true, limit: pageSize }),
        backend.getHistory({ section, search, pinned: false, limit: pageSize }),
      ]);
      if (current !== request.current) return;
      cursor.current = recent.nextCursor;
      setItems([...pinned.items, ...recent.items]);
      setIsLoaded(true);
    } catch (error) {
      if (current === request.current) onError(errorMessage(error));
    }
  }, [section, search, onError]);

  const loadMore = useCallback(async () => {
    const from = cursor.current;
    if (!from) return;
    cursor.current = null;
    const current = request.current;
    try {
      const page = await backend.getHistory({ section, search, pinned: false, limit: pageSize, cursor: from });
      if (current !== request.current) return;
      cursor.current = page.nextCursor;
      setItems((known) => [...known, ...page.items.filter((item) => !known.some((other) => other.id === item.id))]);
    } catch (error) {
      onError(errorMessage(error));
    }
  }, [section, search, onError]);

  useEffect(() => void load(), [load]);

  return { items, isLoaded, load, loadMore };
}
