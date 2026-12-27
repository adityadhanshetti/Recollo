import { create } from "zustand";
import { backend, errorMessage } from "../services/backend";
import type { AppInfo, HistoryOverview, Section, Settings } from "../types";

interface AppStore {
  section: Section;
  info: AppInfo | null;
  overview: HistoryOverview | null;
  settings: Settings | null;
  error: string | null;
  navigate: (section: Section) => void;
  load: () => Promise<void>;
  refreshOverview: () => Promise<void>;
  refreshInfo: () => Promise<void>;
  receiveSettings: (settings: Settings) => void;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  dismissError: () => void;
}

export const useAppStore = create<AppStore>((set) => ({
  section: "all",
  info: null,
  overview: null,
  settings: null,
  error: null,

  navigate: (section) => set({ section }),

  load: async () => {
    try {
      const [info, overview, settings] = await Promise.all([
        backend.getAppInfo(),
        backend.getOverview(),
        backend.getSettings(),
      ]);
      set({ info, overview, settings, error: null });
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  refreshOverview: async () => {
    try {
      set({ overview: await backend.getOverview() });
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  refreshInfo: async () => {
    try {
      set({ info: await backend.getAppInfo() });
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  receiveSettings: (settings) => set({ settings }),

  updateSettings: async (patch) => {
    try {
      set({ settings: await backend.updateSettings(patch), error: null });
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  dismissError: () => set({ error: null }),
}));
