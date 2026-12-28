import { clearMocks, mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import type { Features, HistoryPage, HistoryQuery, ItemSummary, Settings } from "../src/types";

export const defaultSettings: Settings = {
  theme: "system",
  closeToTray: true,
  monitoring: true,
  historyLimit: 100,
  retentionDays: 0,
  imageStorage: 500,
  skipKnownKeys: true,
  clearKnownKeys: false,
  cleanLinks: true,
  excludedLinks: [],
  codeTheme: "moss",
  quickWidth: 1120,
  quickHeight: 520,
  quickPlace: null,
  shortcut: "Alt+V",
};

export function makeItem(id: number, changes: Partial<ItemSummary> = {}): ItemSummary {
  return {
    id,
    category: "text",
    excerpt: `item ${id}`,
    language: null,
    sourceApplication: null,
    firstCopiedAt: id,
    lastCopiedAt: id,
    copyCount: 1,
    isPinned: false,
    fileCount: 0,
    ...changes,
  };
}

/** An in-memory stand-in for the Rust side, with the same ordering and paging rules. */
export class MockBackend {
  settings = { ...defaultSettings };
  items: ItemSummary[] = [];
  features: Features = { edition: "free", historyItems: 100, images: 25, pinnedItems: 25, collections: 3 };
  pageSize = 50;
  calls: [command: string, args: unknown][] = [];
  overrides: Record<string, (args: never) => unknown> = {};

  install() {
    mockWindows("main");
    mockIPC(
      (command, args) => {
        this.calls.push([command, args]);
        return (this.overrides[command] ?? this.commands[command])?.(args as never);
      },
      { shouldMockEvents: true },
    );
  }

  /** Listeners unsubscribe asynchronously and still need the mocks. */
  async uninstall() {
    await new Promise((resolve) => setTimeout(resolve));
    clearMocks();
  }

  argsOf(command: string) {
    return this.calls.filter(([name]) => name === command).map(([, args]) => args);
  }

  commands: Record<string, (args: never) => unknown> = {
    get_app_info: () => ({ version: "0.1.0", dataDirectory: "C:\\Data\\Recollo", isShortcutActive: true, startsOnLogin: false, features: this.features }),
    get_settings: () => this.settings,
    update_settings: ({ patch }: { patch: Partial<Settings> }) => (this.settings = { ...this.settings, ...patch }),
    get_source_applications: () => [],
    get_collections: () => [],
    get_excluded_applications: () => [],
    get_history_overview: () => ({
      all: this.items.length, text: 0, code: 0, links: 2, images: 0, files: 0, colors: 0, pinned: 0, collections: 0, removable: this.items.length, removableImages: 0,
    }),
    get_clipboard_history: ({ query }: { query: HistoryQuery }): HistoryPage => {
      const { cursor, search = "" } = query;
      const matching = [...this.items]
        .filter((item) => item.excerpt.includes(search))
        .filter((item) => query.pinned === undefined || item.isPinned === query.pinned)
        .filter((item) => ["all", "pinned", { link: "links", image: "images", file: "files", color: "colors" }[item.category as string] ?? item.category].includes(query.section))
        .sort((a, b) => b.lastCopiedAt - a.lastCopiedAt || b.id - a.id)
        .filter((item) => !cursor || item.lastCopiedAt < cursor.lastCopiedAt);
      const items = matching.slice(0, this.pageSize);
      const last = items.at(-1);
      return { items, nextCursor: last && matching.length > items.length ? { id: last.id, lastCopiedAt: last.lastCopiedAt } : null };
    },
    get_clipboard_item: ({ id }: { id: number }) => {
      const item = this.items.find((candidate) => candidate.id === id);
      if (!item) throw { code: "item_not_found", message: "Gone" };
      return { ...item, text: item.excerpt, isTruncated: false, characterCount: item.excerpt.length, hasFormatting: false, files: item.fileCount > 0 ? item.excerpt.split("\n").map((path) => ({ path, availability: "available", isFolder: false, byteSize: 2000 })) : [], collections: [] };
    },
  };
}
