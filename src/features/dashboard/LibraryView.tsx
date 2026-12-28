import { useEffect, useRef, useState } from "react";
import { ItemList } from "../../components/clipboard/ItemList";
import { ItemPreview } from "../../components/previews/ItemPreview";
import { SearchField } from "../../components/search/SearchField";
import { useCopy } from "../../hooks/use-copy";
import { librarySections } from "../../sections";
import { useHistoryStore } from "../../stores/history-store";
import type { Collection, HistorySection } from "../../types";
import { EmptyState } from "./EmptyState";
import { SourceFilter } from "./SourceFilter";

export function LibraryView({ section, collection }: { section: HistorySection; collection?: Collection }) {
  const store = useHistoryStore();
  const collectionId = collection?.id;
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");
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
        <SourceFilter value={source} refreshKey={store.items.length} onChange={setSource} />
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
