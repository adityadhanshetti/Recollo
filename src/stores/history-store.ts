import { create } from "zustand";
import { backend, errorMessage } from "../services/backend";
import type { Cursor, HistoryQuery, ItemDetail, ItemSummary } from "../types";

type Filter = Omit<HistoryQuery, "cursor">;

interface HistoryStore {
  filter: Filter;
  items: ItemSummary[];
  nextCursor: Cursor | null;
  isLoaded: boolean;
  selectedId: number | null;
  detail: ItemDetail | null;
  error: string | null;
  setFilter: (filter: Filter) => Promise<void>;
  loadMore: () => Promise<void>;
  /** Brings the start of the list up to date without losing pages that were already loaded. */
  refresh: () => Promise<void>;
  remove: (id: number | null) => Promise<void>;
  select: (id: number | null) => Promise<void>;
  togglePin: (item: ItemSummary) => Promise<void>;
  deleteItem: (id: number) => Promise<void>;
  fail: (error: unknown) => void;
  dismissError: () => void;
}

const isBefore = (a: Cursor, b: Cursor) =>
  a.lastCopiedAt < b.lastCopiedAt || (a.lastCopiedAt === b.lastCopiedAt && a.id < b.id);

export const useHistoryStore = create<HistoryStore>((set, get) => {
  // Answers can arrive out of order while someone types, so only the latest request may write.
  let listRequest = 0;
  let detailRequest = 0;
  let isLoadingMore = false;
  // Until someone picks an item, the newest one stays selected.
  let hasPicked = false;

  const show = (items: ItemSummary[], nextCursor: Cursor | null) => {
    const { selectedId } = get();
    set({ items, nextCursor, isLoaded: true });
    const keepsSelection = hasPicked && items.some((item) => item.id === selectedId);
    if (!keepsSelection) hasPicked = false;
    void open(keepsSelection ? selectedId : (items[0]?.id ?? null));
  };

  const open = async (id: number | null) => {
    const request = ++detailRequest;
    set({ selectedId: id });
    if (id === null) return set({ detail: null });
    try {
      const detail = await backend.getItem(id);
      if (request === detailRequest) set({ detail });
    } catch {
      // The item was removed in the meantime. The deletion event updates the list.
      if (request === detailRequest) set({ detail: null });
    }
  };

  return {
    filter: { section: "all" },
    items: [],
    nextCursor: null,
    isLoaded: false,
    selectedId: null,
    detail: null,
    error: null,

    setFilter: async (filter) => {
      const request = ++listRequest;
      const isNewSection = filter.section !== get().filter.section || filter.collectionId !== get().filter.collectionId;
      set({ filter, ...(isNewSection && { items: [], nextCursor: null, isLoaded: false, selectedId: null, detail: null }) });
      try {
        const page = await backend.getHistory(filter);
        if (request !== listRequest) return;
        set({ selectedId: null });
        show(page.items, page.nextCursor);
      } catch (error) {
        if (request === listRequest) get().fail(error);
      }
    },

    loadMore: async () => {
      const { filter, nextCursor } = get();
      if (!nextCursor || isLoadingMore) return;
      isLoadingMore = true;
      const request = listRequest;
      try {
        const page = await backend.getHistory({ ...filter, cursor: nextCursor });
        if (request !== listRequest) return;
        const known = new Set(get().items.map((item) => item.id));
        set({ items: [...get().items, ...page.items.filter((item) => !known.has(item.id))], nextCursor: page.nextCursor });
      } catch (error) {
        get().fail(error);
      } finally {
        isLoadingMore = false;
      }
    },

    refresh: async () => {
      const request = ++listRequest;
      try {
        const page = await backend.getHistory(get().filter);
        if (request !== listRequest) return;
        const end = page.nextCursor;
        const fresh = new Set(page.items.map((item) => item.id));
        const later = end ? get().items.filter((item) => !fresh.has(item.id) && isBefore(item, end)) : [];
        show([...page.items, ...later], later.length > 0 ? get().nextCursor : end);
      } catch (error) {
        if (request === listRequest) get().fail(error);
      }
    },

    remove: async (id) => {
      if (id === null) return get().setFilter(get().filter);
      const { items, nextCursor, selectedId } = get();
      const index = items.findIndex((item) => item.id === id);
      if (index < 0) return;
      const rest = items.filter((item) => item.id !== id);
      if (selectedId === id) {
        // Deleting several items in a row should not jump back to the top.
        hasPicked = true;
        set({ selectedId: (rest[index] ?? rest[index - 1])?.id ?? null });
      }
      show(rest, nextCursor);
    },

    select: (id) => {
      hasPicked = id !== null;
      return open(id);
    },

    togglePin: async (item) => {
      try {
        await backend.setPinned(item.id, !item.isPinned);
      } catch (error) {
        get().fail(error);
      }
    },

    deleteItem: async (id) => {
      try {
        await backend.deleteItem(id);
      } catch (error) {
        get().fail(error);
      }
    },

    fail: (error) => set({ error: errorMessage(error) }),
    dismissError: () => set({ error: null }),
  };
});
