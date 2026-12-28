import type { ItemSummary } from "../types";
import { mediaKind } from "./media";

const languageNames: Record<string, string> = {
  bash: "Shell",
  c: "C",
  cpp: "C++",
  csharp: "C#",
  css: "CSS",
  go: "Go",
  html: "HTML",
  java: "Java",
  javascript: "JavaScript",
  json: "JSON",
  kotlin: "Kotlin",
  php: "PHP",
  powershell: "PowerShell",
  python: "Python",
  ruby: "Ruby",
  rust: "Rust",
  sql: "SQL",
  swift: "Swift",
  typescript: "TypeScript",
  xml: "XML",
};

/** An unnamed language is shown as plain "Code", never as a guess. */
export function languageName(language: string | null): string {
  return (language && languageNames[language]) || "Code";
}

/** Turns `chrome.exe` into `Chrome`. */
export function applicationName(executable: string): string {
  const name = executable.replace(/\.exe$/i, "");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function linkHost(link: string): string {
  try {
    const url = new URL(link.startsWith("www.") ? `https://${link}` : link);
    return url.host || url.protocol.replace(":", "");
  } catch {
    return "";
  }
}

const minute = 60_000;
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const dayFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
const yearFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });
export const fullTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function copiedAt(timestamp: number, now = Date.now()): string {
  const age = now - timestamp;
  if (age < minute) return "Just now";
  if (age < 60 * minute) return `${Math.floor(age / minute)} min ago`;
  const date = new Date(timestamp);
  const today = new Date(now);
  if (date.toDateString() === today.toDateString()) return timeFormat.format(date);
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return (date.getFullYear() === today.getFullYear() ? dayFormat : yearFormat).format(date);
}

export function fileName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
}

export function fileSize(bytes: number): string {
  if (bytes === 1) return "1 byte";
  const units = ["bytes", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit++;
  }
  return `${value.toLocaleString(undefined, { maximumFractionDigits: value < 10 && unit > 0 ? 1 : 0 })} ${units[unit]}`;
}

/** For copies of several files, such as "3 images". */
export function fileCountLabel(item: Pick<ItemSummary, "category" | "excerpt" | "fileCount">): string {
  const paths = item.excerpt.split("\n").slice(0, item.fileCount);
  // The last path can be cut off.
  const known = item.excerpt.length < excerptLength ? paths : paths.slice(0, -1);
  const isPictures = item.category === "image" && known.every((path) => mediaKind(path) === "picture");
  return `${item.fileCount.toLocaleString()} ${isPictures ? "images" : "files"}`;
}

/** Excerpts end after this many characters. */
const excerptLength = 400;

/** One line for a row. Code keeps going past its first line, which is often only a bracket. */
export function rowText(item: Pick<ItemSummary, "category" | "excerpt" | "fileCount">): string {
  const text = item.excerpt.trim();
  const lines = text.split(/\r?\n/);
  if (item.fileCount > 0) {
    // The excerpt may end in the middle of a path.
    const whole = lines.length > 1 && item.excerpt.length >= excerptLength ? lines.slice(0, -1) : lines;
    return whole.map(fileName).join(", ");
  }
  return (item.category === "code" ? text.replace(/\s+/g, " ") : lines[0]).slice(0, 200);
}
