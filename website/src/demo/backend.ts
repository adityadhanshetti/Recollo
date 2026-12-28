import type { AppError, AppInfo, BackupContents, Collection, ExcludedApplication, HistoryOverview, HistoryPage, HistoryQuery, ItemDetail, ItemSummary, PasteOutcome, Settings } from "../../../src/types";
import { classify } from "./classify";
import { samples } from "./samples";

/** Stands in for Recollo's Rust side. It keeps a made-up history in memory and sends nothing anywhere. */

interface Stored extends Omit<ItemSummary, "excerpt"> {
  text: string;
  collections: number[];
}

const now = Date.now();
let nextId = 1000;
let items: Stored[] = samples.map((sample, index) => ({
  id: samples.length - index,
  category: sample.category,
  text: sample.text,
  language: sample.language ?? null,
  sourceApplication: sample.app,
  firstCopiedAt: now - index * index * 90_000,
  lastCopiedAt: now - index * index * 90_000,
  copyCount: sample.copies ?? 1,
  isPinned: sample.isPinned ?? false,
  fileCount: sample.category === "file" || sample.category === "image" ? sample.text.split("\n").length : 0,
  collections: index % 5 === 0 ? [1] : [],
}));
let collections = [{ id: 1, name: "Winter trip" }, { id: 2, name: "Replies" }];
let settings: Settings = {
  theme: "system", closeToTray: true, monitoring: true, historyLimit: 100, retentionDays: 0, imageStorage: 500, skipKnownKeys: true,
  clearKnownKeys: false, cleanLinks: true, excludedLinks: [], codeTheme: "moss", quickWidth: 1120, quickHeight: 520, quickPlace: null, shortcut: "Alt+V",
};

const bus = new EventTarget();
const emit = (name: string, detail?: unknown) => bus.dispatchEvent(new CustomEvent(name, { detail }));
const on = async <Payload>(name: string, handler: (payload: Payload) => void) => {
  const listener = (event: Event) => handler((event as CustomEvent<Payload>).detail);
  bus.addEventListener(name, listener);
  return () => bus.removeEventListener(name, listener);
};
const tell = (message: object) => window.parent !== window && window.parent.postMessage({ recollo: message }, location.origin);

const summary = ({ text, collections: _, ...item }: Stored): ItemSummary => ({ ...item, excerpt: text.slice(0, 400) });
const find = (id: number) => {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) throw { code: "item_not_found", message: "This item was deleted." } satisfies AppError;
  return item;
};
const sectionOf = { text: "text", code: "code", link: "links", image: "images", file: "files", color: "colors" } as const;
const count = (test: (item: Stored) => boolean) => items.filter(test).length;
const change = (id: number, patch: (item: Stored) => Partial<Stored>) => {
  items = items.map((item) => (item.id === id ? { ...item, ...patch(item) } : item));
  emit("updated", id);
};

/** A copy made on the website. The same text again moves up instead of appearing twice, as in Recollo. */
export function receiveCopy(text: string) {
  const known = items.find((item) => item.text === text);
  if (known) return change(known.id, (item) => ({ lastCopiedAt: Date.now(), copyCount: item.copyCount + 1 }));
  const id = nextId++;
  items = [{ id, text, ...classify(text), sourceApplication: "This page.exe", firstCopiedAt: Date.now(), lastCopiedAt: Date.now(), copyCount: 1, isPinned: false, fileCount: 0, collections: [] }, ...items];
  emit("added", id);
}
export const openQuickAccess = () => emit("opened");
export const useTheme = (theme: Settings["theme"]) => (settings = { ...settings, theme });

const picture = (path: string) => `${import.meta.env.BASE_URL}demo/${path.split("\\").at(-1)!.replace(".jpg", ".webp")}`;
const fileIcon = (path: string) => {
  const extension = path.split(".").at(-1)!.toUpperCase();
  const color = { PDF: "#a8503c", XLSX: "#4b7a4a", DOCX: "#44698c", PY: "#8a6d2c" }[extension] ?? "#6b756b";
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="M11 5h18l9 9v26a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z" fill="#f7f5ee"/><path d="M29 5l9 9h-7a2 2 0 0 1-2-2Z" fill="#d5d3c8"/><rect x="8" y="24" width="30" height="13" fill="${color}"/><text x="23" y="34" font-family="Segoe UI,sans-serif" font-weight="600" font-size="9.500" text-anchor="middle" fill="#fff">${extension}</text></svg>`)}`;
};
export const fileImageUrl = (item: ItemSummary, position: number) => {
  const path = item.excerpt.split("\n")[position];
  return item.category === "image" ? picture(path) : fileIcon(path);
};
export const imageUrl = (item: ItemSummary, _size: "image" | "thumbnail") => fileImageUrl(item, 0);

export const backend = {
  getAppInfo: async (): Promise<AppInfo> => ({ version: "0.3.1", dataDirectory: "C:\\Users\\you\\AppData\\Local\\app.recollo.desktop", isShortcutActive: true, startsOnLogin: true, features: { edition: "free", historyItems: 100, images: 25, pinnedItems: 25, collections: 3 } }),
  getOverview: async (): Promise<HistoryOverview> => ({
    all: items.length, text: count((i) => i.category === "text"), code: count((i) => i.category === "code"), links: count((i) => i.category === "link"),
    images: count((i) => i.category === "image"), files: count((i) => i.category === "file"), colors: count((i) => i.category === "color"),
    pinned: count((i) => i.isPinned), collections: collections.length, removable: count((i) => !i.isPinned), removableImages: 0,
  }),
  getHistory: async (query: HistoryQuery): Promise<HistoryPage> => {
    const words = (query.search ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const found = items
      .filter((item) => query.section === "all" || (query.section === "pinned" ? item.isPinned : sectionOf[item.category] === query.section))
      .filter((item) => query.pinned === undefined || item.isPinned === query.pinned)
      .filter((item) => !query.sourceApplication || item.sourceApplication === query.sourceApplication)
      .filter((item) => query.collectionId === undefined || item.collections.includes(query.collectionId))
      .filter((item) => words.every((word) => item.text.toLowerCase().includes(word)))
      .sort((a, b) => b.lastCopiedAt - a.lastCopiedAt || b.id - a.id);
    return { items: found.map(summary), nextCursor: null };
  },
  getItem: async (id: number): Promise<ItemDetail> => {
    const item = find(id);
    return {
      ...summary(item), text: item.fileCount ? null : item.text, isTruncated: false, characterCount: item.text.length, hasFormatting: false, collections: item.collections,
      files: item.fileCount ? item.text.split("\n").map((path, index) => ({ path, availability: "available", isFolder: false, byteSize: 184_000 + index * 61_000 })) : [],
    };
  },
  getSourceApplications: async () => [...new Set(items.map((item) => item.sourceApplication!))].sort(),
  copyItem: async (_id: number) => {},
  pasteItem: async (id: number, _asPlainText: boolean): Promise<PasteOutcome> => {
    const item = find(id);
    tell({ type: "paste", category: item.category, text: item.text, images: item.category === "image" ? item.text.split("\n").map(picture) : [] });
    return "pasted";
  },
  takeKeyboard: async () => {},
  dragWindow: async () => {},
  closeQuickAccess: async () => void tell({ type: "close" }),
  setPinned: async (id: number, isPinned: boolean) => change(id, () => ({ isPinned })),
  deleteItem: async (id: number) => {
    items = items.filter((item) => item.id !== id);
    emit("deleted", id);
  },
  clearHistory: async () => {
    const before = items.length;
    items = items.filter((item) => item.isPinned || item.collections.length > 0);
    emit("deleted", null);
    return before - items.length;
  },
  copyText: async (_text: string) => {},

  getCollections: async (): Promise<Collection[]> => collections.map((one) => ({ ...one, itemCount: count((item) => item.collections.includes(one.id)) })),
  createCollection: async (name: string) => {
    const id = nextId++;
    collections = [...collections, { id, name }];
    emit("collections");
    return id;
  },
  renameCollection: async (id: number, name: string) => {
    collections = collections.map((one) => (one.id === id ? { id, name } : one));
    emit("collections");
  },
  deleteCollection: async (id: number) => {
    collections = collections.filter((one) => one.id !== id);
    emit("collections");
  },
  addToCollection: async (collectionId: number, itemId: number) => {
    change(itemId, (item) => ({ collections: [...item.collections, collectionId] }));
    emit("collections");
  },
  removeFromCollection: async (collectionId: number, itemId: number) => {
    change(itemId, (item) => ({ collections: item.collections.filter((id) => id !== collectionId) }));
    emit("collections");
  },
  createSnippet: async (_collectionId: number, text: string) => receiveCopy(text),

  getExcludedApplications: async (): Promise<ExcludedApplication[]> => [],
  excludeApplication: async (_executable: string): Promise<ExcludedApplication[]> => [],
  stopExcludingApplication: async (_id: number): Promise<ExcludedApplication[]> => [],
  setStartOnLogin: async (_enabled: boolean) => {},
  createBackup: async () => false,
  prepareRestore: async (): Promise<BackupContents | null> => null,
  confirmRestore: async () => {},
  cancelRestore: async () => {},

  getSettings: async () => settings,
  updateSettings: async (patch: Partial<Settings>) => {
    settings = { ...settings, ...patch };
    emit("settings", settings);
    return settings;
  },

  onItemAdded: (handler: (id: number) => void) => on("added", handler),
  onItemUpdated: (handler: (id: number) => void) => on("updated", handler),
  onItemDeleted: (handler: (id: number | null) => void) => on("deleted", handler),
  onCollectionsUpdated: (handler: () => void) => on("collections", handler),
  onSettingsUpdated: (handler: (value: Settings) => void) => on("settings", handler),
  onQuickOpened: (handler: () => void) => on("opened", handler),
  onNavigate: (handler: (section: string) => void) => on("navigate", handler),
};

export function errorMessage(error: unknown): string {
  return typeof error === "object" && error !== null && "message" in error ? String(error.message) : "Something went wrong in the demo.";
}
