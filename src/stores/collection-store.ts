import { create } from "zustand";
import { backend } from "../services/backend";
import type { Collection } from "../types";
import { useHistoryStore } from "./history-store";

interface CollectionStore {
  collections: Collection[];
  isLoaded: boolean;
  load: () => Promise<void>;
}

export const useCollectionStore = create<CollectionStore>((set) => ({
  collections: [],
  isLoaded: false,
  load: async () => {
    try {
      set({ collections: await backend.getCollections(), isLoaded: true });
    } catch (error) {
      useHistoryStore.getState().fail(error);
    }
  },
}));

/** Runs a change and shows its error, if any. Returns whether it worked. */
export async function attempt(action: () => Promise<unknown>): Promise<boolean> {
  try {
    await action();
    return true;
  } catch (error) {
    useHistoryStore.getState().fail(error);
    return false;
  }
}
