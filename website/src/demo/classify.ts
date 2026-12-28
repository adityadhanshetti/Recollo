import type { Category } from "../../../src/types";

/** Far simpler than the classifier in Recollo, which is written in Rust. Enough for what a visitor copies here. */
export function classify(text: string): { category: Category; language: string | null } {
  const value = text.trim();
  if (/^(https?:\/\/|www\.)\S+$/i.test(value)) return { category: "link", language: null };
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value) || /^(rgb|hsl|oklch)a?\([\d.,%\s/]+\)$/i.test(value)) return { category: "color", language: null };
  if (/^Get-FileHash\b/.test(value)) return { category: "code", language: "powershell" };
  if (/[{};]\s*$/m.test(value) && /[=(){}]/.test(value)) return { category: "code", language: null };
  return { category: "text", language: null };
}
