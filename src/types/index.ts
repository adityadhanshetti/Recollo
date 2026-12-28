export type Theme = "system" | "light" | "dark";

export type CodeTheme = "moss" | "harbor" | "ember" | "plain";

export interface Settings {
  theme: Theme;
  closeToTray: boolean;
  monitoring: boolean;
  historyLimit: number;
  retentionDays: number;
  /** Megabytes. */
  imageStorage: number;
  skipKnownKeys: boolean;
  clearKnownKeys: boolean;
  cleanLinks: boolean;
  /** Sites such as `example.com` whose links are never saved. */
  excludedLinks: string[];
  codeTheme: CodeTheme;
  /** Logical pixels. */
  quickWidth: number;
  quickHeight: number;
  quickPlace: [x: number, y: number] | null;
  shortcut: string;
}

export interface AppInfo {
  version: string;
  dataDirectory: string;
  isShortcutActive: boolean;
  startsOnLogin: boolean;
  features: Features;
}

/** What the edition includes. Rust decides, and `null` means without a limit. */
export interface Features {
  edition: "free" | "pro";
  historyItems: number;
  images: number | null;
  pinnedItems: number | null;
  collections: number | null;
}

export type Category = "text" | "code" | "link" | "image" | "file" | "color";

export interface HistoryOverview {
  all: number;
  text: number;
  code: number;
  links: number;
  images: number;
  files: number;
  colors: number;
  pinned: number;
  collections: number;
  /** Items that are neither pinned nor in a collection. */
  removable: number;
  removableImages: number;
}

export type LibrarySection = Exclude<keyof HistoryOverview, "removable" | "removableImages">;
export type HistorySection = Exclude<LibrarySection, "collections">;
export type Section = LibrarySection | "settings";

export interface Cursor {
  lastCopiedAt: number;
  id: number;
}

export interface HistoryQuery {
  section: HistorySection;
  search?: string;
  sourceApplication?: string;
  pinned?: boolean;
  collectionId?: number;
  cursor?: Cursor;
  limit?: number;
}

export interface ItemSummary {
  id: number;
  category: Category;
  excerpt: string;
  language: string | null;
  sourceApplication: string | null;
  firstCopiedAt: number;
  lastCopiedAt: number;
  copyCount: number;
  isPinned: boolean;
  /** How many files were copied together. Pictures can be files or image data, which counts as 0. */
  fileCount: number;
}

export interface HistoryPage {
  items: ItemSummary[];
  nextCursor: Cursor | null;
}

export interface FileReference {
  path: string;
  /** Network locations are not checked, because that would contact another computer. */
  availability: "available" | "missing" | "network";
  isFolder: boolean;
  byteSize: number | null;
}

export interface ItemDetail extends ItemSummary {
  text: string | null;
  isTruncated: boolean;
  characterCount: number;
  hasFormatting: boolean;
  /** At most the first 100 files. `fileCount` has the full number. */
  files: FileReference[];
  /** Ids of the collections that hold this item. */
  collections: number[];
}

export interface Collection {
  id: number;
  name: string;
  itemCount: number;
}

export interface ExcludedApplication {
  id: number;
  applicationIdentifier: string;
  displayName: string;
}

export interface BackupContents {
  items: number;
  collections: number;
}

export type PasteOutcome = "pasted" | "copied";

/** The structured error every backend command returns. */
export interface AppError {
  code: string;
  message: string;
}
