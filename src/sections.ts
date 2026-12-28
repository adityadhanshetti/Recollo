import {
  Clipboard,
  CodeXml,
  File,
  FolderOpen,
  Image,
  Link,
  Palette,
  Paperclip,
  Settings,
  TextAlignStart,
  type LucideIcon,
} from "lucide-react";
import type { Category, LibrarySection, Section } from "./types";

export interface SectionInfo<Id extends Section = Section> {
  id: Id;
  label: string;
  icon: LucideIcon;
}

export const categoryIcons: Record<Category, LucideIcon> = {
  text: TextAlignStart,
  code: CodeXml,
  link: Link,
  image: Image,
  file: File,
  color: Palette,
};

export const categorySections: SectionInfo<LibrarySection>[] = [
  { id: "all", label: "All history", icon: Clipboard },
  { id: "text", label: "Text", icon: TextAlignStart },
  { id: "code", label: "Code", icon: CodeXml },
  { id: "links", label: "Links", icon: Link },
  { id: "images", label: "Media", icon: Image },
  { id: "files", label: "Files", icon: File },
  { id: "colors", label: "Colors", icon: Palette },
];

export const keptSections: SectionInfo<LibrarySection>[] = [
  { id: "pinned", label: "Pinned", icon: Paperclip },
  { id: "collections", label: "Collections", icon: FolderOpen },
];

export const settingsSection: SectionInfo = { id: "settings", label: "Settings", icon: Settings };

export const librarySections = [...categorySections, ...keptSections];

export function isSection(value: string): value is Section {
  return value === "settings" || librarySections.some((section) => section.id === value);
}
