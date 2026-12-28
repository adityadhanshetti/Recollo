import { useAppStore } from "../../stores/app-store";
import type { HistorySection } from "../../types";
import { EmptySlips } from "./EmptySlips";

const emptyStates: Record<HistorySection, [title: string, detail: string]> = {
  all: ["Nothing saved yet", "Copy something in any program and it appears here"],
  text: ["No text saved yet", "Plain text you copy appears here"],
  code: ["No code saved yet", "Snippets, JSON and SQL you copy appear here"],
  links: ["No links saved yet", "Web addresses you copy appear here"],
  images: ["No media saved yet", "Pictures, screenshots, videos and sound you copy appear here"],
  files: ["No files saved yet", "Files you copy in File Explorer appear here"],
  colors: ["No colors saved yet", "Values such as #536b45 or rgb(83 107 69) appear here"],
  pinned: ["Nothing pinned yet", "Pinned items stay here when older history is cleaned up"],
};

interface EmptyStateProps {
  section: HistorySection;
  isFiltered: boolean;
  isCollection: boolean;
}

export function EmptyState({ section, isFiltered, isCollection }: EmptyStateProps) {
  const isPaused = useAppStore((state) => state.settings?.monitoring === false);
  const [title, detail] = isFiltered
    ? ["No matches", "Try fewer words, or search in All history"]
    : isCollection
      ? ["This collection is empty", "Add items from their preview, or write a snippet"]
    : isPaused
      ? [emptyStates[section][0], "Monitoring is paused, so new copies are not saved"]
      : emptyStates[section];

  return (
    <div className="flex flex-1 flex-col items-center justify-center pb-16 text-center">
      <EmptySlips />
      <h2 className="mt-6 text-base font-medium">{title}</h2>
      <p className="mt-1 max-w-80 text-soft">{detail}</p>
    </div>
  );
}
