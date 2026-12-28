import { PanelLeft, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Board, optionId } from "../../components/board/Board";
import { directions, findItem, firstSelection, move, type Direction, type Selection } from "../../components/board/navigation";
import { typeColumns, useBoard, type ColumnId } from "../../components/board/use-board";
import { useView } from "../../components/board/use-view";
import { Keycap } from "../../components/ui/Keycap";
import { useWindowDrag } from "../../hooks/use-window-drag";
import { backend, errorMessage } from "../../services/backend";
import type { ItemSummary } from "../../types";
import { HeldPreview } from "./HeldPreview";

/** The focus never leaves the search field. Every other control is reachable through keys handled there. */
export function QuickAccess() {
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Selection | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const drag = useWindowDrag();
  const { grids, showsHistory, toggleGrid, toggleHistory } = useView();
  const gridSet = useMemo(() => new Set(grids), [grids]);
  const ids = useMemo<ColumnId[]>(() => (showsHistory ? ["all", ...typeColumns] : typeColumns), [showsHistory]);
  const { columns, isLoaded, load, loadMore } = useBoard(ids, search, setNotice);

  // An item that was deleted or no longer matches gives way to the first one.
  const selection = findItem(columns, picked) ? picked : firstSelection(columns);
  const selected = findItem(columns, selection);

  const reload = useRef(load);
  reload.current = load;

  useEffect(() => {
    const opened = backend.onQuickOpened(() => {
      setSearch("");
      setPicked(null);
      setNotice(null);
      setIsPreviewing(false);
      input.current?.focus();
      requestAnimationFrame(() => void backend.takeKeyboard().catch(() => {}));
      void reload.current();
    });
    const release = () => setIsPreviewing(false);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("blur", release);
      void opened.then((unlisten) => unlisten());
    };
  }, []);

  const attempt = useCallback(async (action: () => Promise<unknown>) => {
    try {
      await action();
    } catch (error) {
      setNotice(errorMessage(error));
    }
  }, []);

  const paste = (item: ItemSummary | undefined, asPlainText = false) => {
    if (!item) return;
    void attempt(async () => {
      const outcome = await backend.pasteItem(item.id, asPlainText);
      if (outcome === "copied") setNotice("Copied. Press Ctrl+V where you want it");
    });
  };

  const handleKey = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    const go = (direction: Direction) => setPicked(move(columns, gridSet, selection, direction));
    // With Ctrl or Shift, the arrow keys still edit the search.
    const direction = event.ctrlKey || event.shiftKey ? undefined : directions[event.key];
    if (event.key === "Alt") {
      if (!event.repeat) setIsPreviewing(true);
    } else if (direction) go(direction);
    else if (event.ctrlKey && event.key === "p") {
      if (selected) void attempt(() => backend.setPinned(selected.id, !selected.isPinned));
    } else if (event.ctrlKey && event.key === "f") input.current?.select();
    else if (event.ctrlKey && event.key === "h") toggleHistory();
    else if (event.key === "Enter") paste(selected, event.shiftKey);
    else if (event.key === "Escape") void attempt(backend.closeQuickAccess);
    else if (event.key === "Tab") go(event.shiftKey ? "previous" : "next");
    // While there is text to the right of the cursor, Delete edits the search.
    else if (event.key === "Delete" && input.current?.selectionStart === search.length) {
      if (selected) void attempt(() => backend.deleteItem(selected.id));
    } else return;
    event.preventDefault();
  };

  const isRightHalf = selection !== null && columns.findIndex((column) => column.id === selection.column) >= columns.length / 2;

  return (
    <main
      className="relative flex h-full flex-col"
      onKeyDown={handleKey}
      onKeyUp={(event) => {
        if (event.key !== "Alt") return;
        // Windows would otherwise move the focus to the window menu.
        event.preventDefault();
        setIsPreviewing(false);
      }}
    >
      <div {...drag} className="relative flex h-16 flex-none cursor-grab items-center gap-3 border-b border-line pr-3 pl-5">
        <span className="absolute top-1.5 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-track" title="Drag to move" aria-hidden="true" />
        <Search size={20} strokeWidth={1.5} className="flex-none text-faint" aria-hidden="true" />
        <input
          ref={input}
          autoFocus
          type="text"
          role="combobox"
          aria-label="Search history"
          aria-expanded="true"
          aria-controls="quick-list"
          aria-activedescendant={selection ? optionId(selection) : undefined}
          placeholder="Search"
          spellCheck={false}
          maxLength={200}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPicked(null);
          }}
          className="min-w-0 flex-1 bg-transparent text-xl outline-none placeholder:text-faint"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="History column"
          aria-pressed={showsHistory}
          title={showsHistory ? "Hide the History column (Ctrl+H)" : "Show the History column (Ctrl+H)"}
          onMouseDown={(event) => event.preventDefault()}
          onClick={toggleHistory}
          className={`grid size-9 flex-none cursor-default place-items-center rounded-lg transition-colors hover:bg-raised ${showsHistory ? "text-ink" : "text-faint"}`}
        >
          <PanelLeft size={18} strokeWidth={1.5} />
        </button>
      </div>
      {columns.length > 0 ? (
        // Keeps the caret in the search field when an item is clicked.
        <div className="flex min-h-0 flex-1" onMouseDown={(event) => event.preventDefault()}>
          <Board
            id="quick-list"
            columns={columns}
            grids={gridSet}
            selection={selection}
            onToggleGrid={toggleGrid}
            onLoadMore={loadMore}
            onItemHover={setPicked}
            onItemClick={(_, item, event) => paste(item, event.shiftKey)}
          />
        </div>
      ) : (
        <p className="grid flex-1 place-items-center text-soft">{isLoaded && (search ? "No matches" : "Nothing saved here yet")}</p>
      )}
      {isPreviewing && selected && <HeldPreview key={selected.id} id={selected.id} side={isRightHalf ? "left" : "right"} />}
      <footer {...drag} className="cursor-grab flex h-10 flex-none items-center gap-5 overflow-hidden border-t border-line px-5 text-xs whitespace-nowrap text-faint">
        {notice ? (
          <p role="status" className="text-ink">
            {notice}
          </p>
        ) : (
          <>
            <Hint keys={["Enter"]}>Paste</Hint>
            <Hint keys={["Shift", "Enter"]}>Without formatting</Hint>
            <Hint keys={["Tab"]}>Next column</Hint>
            <Hint keys={["Alt"]}>Hold to preview</Hint>
            <Hint keys={["Ctrl", "P"]}>{selected?.isPinned ? "Unpin" : "Pin"}</Hint>
            <Hint keys={["Esc"]}>Close</Hint>
          </>
        )}
      </footer>
    </main>
  );
}

function Hint({ keys, children }: { keys: string[]; children: string }) {
  return (
    <span className="flex items-center gap-1">
      {keys.map((key) => (
        <Keycap key={key}>{key}</Keycap>
      ))}
      <span className="ml-1">{children}</span>
    </span>
  );
}
