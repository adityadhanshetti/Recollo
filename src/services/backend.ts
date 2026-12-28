import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { AppError, AppInfo, BackupContents, Collection, ExcludedApplication, HistoryOverview, HistoryPage, HistoryQuery, ItemDetail, ItemSummary, PasteOutcome, Settings } from "../types";

const on = <Payload>(event: string, handler: (payload: Payload) => void): Promise<UnlistenFn> =>
  listen<Payload>(event, ({ payload }) => handler(payload));

/** Answered by Recollo inside this process. The version keeps a reused id from showing an old picture. */
export const imageUrl = (item: ItemSummary, size: "image" | "thumbnail") =>
  `http://recollo.localhost/${size}/${item.id}?v=${item.firstCopiedAt}`;

/** A small picture of one copied file, by its position in the copy. */
export const fileImageUrl = (item: ItemSummary, position: number) =>
  `http://recollo.localhost/file/${item.id}/${position}?v=${item.firstCopiedAt}`;

/** The only module that talks to Rust. */
export const backend = {
  getAppInfo: () => invoke<AppInfo>("get_app_info"),
  getOverview: () => invoke<HistoryOverview>("get_history_overview"),
  getHistory: (query: HistoryQuery) => invoke<HistoryPage>("get_clipboard_history", { query }),
  getItem: (id: number) => invoke<ItemDetail>("get_clipboard_item", { id }),
  getSourceApplications: () => invoke<string[]>("get_source_applications"),
  copyItem: (id: number) => invoke<void>("copy_clipboard_item", { id }),
  pasteItem: (id: number, asPlainText: boolean) => invoke<PasteOutcome>("paste_clipboard_item", { id, asPlainText }),
  /** Windows gives the keyboard to a page only once it has been drawn, so call this after a frame. */
  takeKeyboard: async () => getCurrentWebview().setFocus(),
  /** Moves the window with the mouse until the button is released. */
  dragWindow: () => getCurrentWindow().startDragging(),
  closeQuickAccess: () => invoke<void>("close_quick_access"),
  setPinned: (id: number, isPinned: boolean) => invoke<void>("set_item_pinned", { id, isPinned }),
  deleteItem: (id: number) => invoke<void>("delete_clipboard_item", { id }),
  clearHistory: () => invoke<number>("clear_history"),
  copyText: (text: string) => invoke<void>("copy_text", { text }),

  getCollections: () => invoke<Collection[]>("get_collections"),
  createCollection: (name: string) => invoke<number>("create_collection", { name }),
  renameCollection: (id: number, name: string) => invoke<void>("rename_collection", { id, name }),
  deleteCollection: (id: number) => invoke<void>("delete_collection", { id }),
  addToCollection: (collectionId: number, itemId: number) => invoke<void>("add_item_to_collection", { collectionId, itemId }),
  removeFromCollection: (collectionId: number, itemId: number) =>
    invoke<void>("remove_item_from_collection", { collectionId, itemId }),
  createSnippet: (collectionId: number, text: string) => invoke<void>("create_snippet", { collectionId, text }),

  getExcludedApplications: () => invoke<ExcludedApplication[]>("get_excluded_applications"),
  excludeApplication: (executable: string) => invoke<ExcludedApplication[]>("exclude_application", { executable }),
  stopExcludingApplication: (id: number) => invoke<ExcludedApplication[]>("stop_excluding_application", { id }),
  setStartOnLogin: (enabled: boolean) => invoke<void>("set_start_on_login", { enabled }),

  createBackup: () => invoke<boolean>("create_backup"),
  prepareRestore: () => invoke<BackupContents | null>("prepare_restore"),
  confirmRestore: () => invoke<void>("confirm_restore"),
  cancelRestore: () => invoke<void>("cancel_restore"),

  getSettings: () => invoke<Settings>("get_settings"),
  updateSettings: (patch: Partial<Settings>) => invoke<Settings>("update_settings", { patch }),

  onItemAdded: (handler: (id: number) => void) => on("clipboard:item-added", handler),
  onItemUpdated: (handler: (id: number) => void) => on("clipboard:item-updated", handler),
  onItemDeleted: (handler: (id: number | null) => void) => on("clipboard:item-deleted", handler),
  onCollectionsUpdated: (handler: () => void) => on("collections:updated", handler),
  onSettingsUpdated: (handler: (settings: Settings) => void) => on("settings:updated", handler),
  onQuickOpened: (handler: () => void) => on("quick:opened", handler),
  onNavigate: (handler: (section: string) => void) => on("app:navigate", handler),
};

export function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "message" in error && "code" in error) {
    return (error as AppError).message;
  }
  return "Recollo's background service did not respond. Quit from the tray and open it again.";
}
