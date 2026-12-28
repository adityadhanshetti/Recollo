import { X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Board } from "../../components/board/Board";
import { directions, findItem, move, type Selection } from "../../components/board/navigation";
import { typeColumns, useBoard } from "../../components/board/use-board";
import { useView } from "../../components/board/use-view";
import { ItemPreview } from "../../components/previews/ItemPreview";
import { SearchField } from "../../components/search/SearchField";
import { useCopy } from "../../hooks/use-copy";
import { backend } from "../../services/backend";
import { useHistoryStore } from "../../stores/history-store";
import type { ItemDetail } from "../../types";
import { EmptyState } from "./EmptyState";
import { SourceFilter } from "./SourceFilter";

/** Everything that was copied, with one column for each type. */
export function BoardView() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [detail, setDetail] = useState<ItemDetail | null>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const { copiedId, copy } = useCopy();
  const { deleteItem, togglePin, fail } = useHistoryStore.getState();
  const { grids, toggleGrid } = useView();
  const gridSet = useMemo(() => new Set(grids), [grids]);
  const showError = useCallback((message: string) => fail({ code: "board", message }), [fail]);
  const { columns, isLoaded, loadMore } = useBoard(typeColumns, query, showError, source || undefined);
  const selected = findItem(columns, selection);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search), search ? 120 : 0);
    return () => clearTimeout(timer);
  }, [search]);

  // The summary changes with every pin and repeated copy, and the preview shows both.
  useEffect(() => {
    if (!selected) return setDetail(null);
    let isCurrent = true;
    backend.getItem(selected.id).then((item) => isCurrent && setDetail(item), () => isCurrent && setDetail(null));
    return () => void (isCurrent = false);
  }, [selected?.id, selected?.isPinned, selected?.lastCopiedAt]);

  useEffect(() => {
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setSelection(null);
      if (!event.ctrlKey || event.altKey || event.shiftKey) return;
      if (event.key === "f") {
        event.preventDefault();
        searchField.current?.select();
      } else if (event.key === "p") {
        event.preventDefault();
        if (selected) void togglePin(selected);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [selected, togglePin]);

  const handleKey = (event: KeyboardEvent) => {
    const direction = directions[event.key];
    if (direction) setSelection(move(columns, gridSet, selected ? selection : null, direction));
    else if (event.key === "Enter" && selected) void copy(selected.id);
    else if (event.key === "Delete" && selected) void deleteItem(selected.id);
    else return;
    event.preventDefault();
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-16 flex-none items-center gap-3 border-b border-line px-6">
        <h1 className="mr-3 flex-none text-lg font-medium">All history</h1>
        <SearchField ref={searchField} value={search} onChange={setSearch} />
        <SourceFilter value={source} refreshKey={columns} onChange={setSource} />
      </header>
      {columns.length > 0 ? (
        <div className="flex min-h-0 flex-1">
          <div
            ref={area}
            tabIndex={0}
            aria-label="Columns"
            onKeyDown={handleKey}
            className="flex min-w-0 flex-1 focus-visible:outline-offset-[-2px]"
          >
            <Board
              id="board"
              columns={columns}
              grids={gridSet}
              selection={selected ? selection : null}
              onToggleGrid={toggleGrid}
              onLoadMore={loadMore}
              onItemClick={(own) => setSelection(own)}
              onItemDoubleClick={(item) => void copy(item.id)}
            />
          </div>
          {detail && selected && (
            <div className="relative flex w-80 flex-none [&>section]:w-full [&>section]:max-w-none [&>section]:pt-8">
              <ItemPreview
                key={detail.id}
                item={detail}
                isCopied={copiedId === detail.id}
                onCopy={() => void copy(detail.id)}
                onTogglePin={() => void togglePin(detail)}
                onDelete={() => void deleteItem(detail.id)}
              />
              <button
                type="button"
                aria-label="Close preview"
                title="Close preview (Esc)"
                onClick={() => {
                  setSelection(null);
                  area.current?.focus();
                }}
                className="absolute top-2 right-2 grid size-7 place-items-center rounded-md bg-page text-faint transition-colors hover:bg-raised hover:text-ink"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
          )}
        </div>
      ) : (
        isLoaded && <EmptyState section="all" isFiltered={query.trim() !== "" || source !== ""} isCollection={false} />
      )}
    </div>
  );
}
