import { useEffect, useRef, useState } from "react";
import { ItemList } from "../../components/clipboard/ItemList";
import { ItemPreview } from "../../components/previews/ItemPreview";
import { SearchField } from "../../components/search/SearchField";
import { useCopy } from "../../hooks/use-copy";
import { librarySections } from "../../sections";
import { backend } from "../../services/backend";
import { applicationName } from "../../services/format";
import { useAppStore } from "../../stores/app-store";
import { useHistoryStore } from "../../stores/history-store";
import type { Collection, HistorySection } from "../../types";
import { EmptySlips } from "./EmptySlips";

const emptyStates: Record<HistorySection, [title: string, detail: string]> = {
  all: ["Nothing saved yet", "Copy something in any program and it appears here"],
  text: ["No text saved yet", "Plain text you copy appears here"],
  code: ["No code saved yet", "Snippets, JSON and SQL you copy appear here"],
  links: ["No links saved yet", "Web addresses you copy appear here"],
  images: ["No images saved yet", "Pictures and screenshots you copy appear here"],
  files: ["No files saved yet", "Files you copy in File Explorer appear here"],
  colors: ["No colors saved yet", "Values such as #536b45 or rgb(83 107 69) appear here"],
  pinned: ["Nothing pinned yet", "Pinned items stay here when older history is cleaned up"],
};

export function LibraryView({ section, collection }: { section: HistorySection; collection?: Collection }) {
  const store = useHistoryStore();
  const collectionId = collection?.id;
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");
  const [sources, setSources] = useState<string[]>([]);
  const searchField = useRef<HTMLInputElement>(null);
  const { copiedId, copy } = useCopy();
  const { setFilter, select, loadMore, deleteItem, togglePin } = store;

  useEffect(() => {
    // Typing waits for a short pause. Everything else applies at once.
    const delay = search ? 120 : 0;
    const timer = setTimeout(() => void setFilter({ section, search, sourceApplication: source || undefined, collectionId }), delay);
    return () => clearTimeout(timer);
  }, [section, search, source, collectionId, setFilter]);

  useEffect(() => {
    backend.getSourceApplications().then(setSources, () => setSources([]));
  }, [store.items.length]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.altKey || event.shiftKey) return;
      if (event.key === "f") {
        event.preventDefault();
        searchField.current?.select();
      } else if (event.key === "p") {
        event.preventDefault();
        const { items, selectedId } = useHistoryStore.getState();
        const selected = items.find((item) => item.id === selectedId);
        if (selected) void togglePin(selected);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [togglePin]);

  const label = collection?.name ?? librarySections.find((candidate) => candidate.id === section)?.label;
  const isFiltered = search.trim() !== "" || source !== "";

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-16 flex-none items-center gap-3 border-b border-line px-6">
        <h1 className="mr-3 max-w-60 flex-none truncate text-lg font-medium">{label}</h1>
        <SearchField ref={searchField} value={search} onChange={setSearch} />
        {(sources.length > 1 || source) && (
          <select
            aria-label="Copied from"
            value={source}
            onChange={(event) => setSource(event.target.value)}
            className="h-9 w-36 flex-none rounded-lg border border-line bg-card px-2 text-soft"
          >
            <option value="">All programs</option>
            {sources.map((name) => (
              <option key={name} value={name}>
                {applicationName(name)}
              </option>
            ))}
          </select>
        )}
      </header>
      {store.items.length > 0 ? (
        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col pt-3">
            <ItemList
              items={store.items}
              selectedId={store.selectedId}
              copiedId={copiedId}
              onSelect={select}
              onCopy={copy}
              onDelete={deleteItem}
              onEndReached={loadMore}
            />
          </div>
          {store.detail && (
            <ItemPreview
              key={store.detail.id}
              item={store.detail}
              isCopied={copiedId === store.detail.id}
              onCopy={() => void copy(store.detail!.id)}
              onTogglePin={() => void togglePin(store.detail!)}
              onDelete={() => void deleteItem(store.detail!.id)}
            />
          )}
        </div>
      ) : (
        store.isLoaded && <EmptyState section={section} isFiltered={isFiltered} isCollection={collection !== undefined} />
      )}
    </div>
  );
}

interface EmptyStateProps {
  section: HistorySection;
  isFiltered: boolean;
  isCollection: boolean;
}

function EmptyState({ section, isFiltered, isCollection }: EmptyStateProps) {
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
