import { Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type UIEvent } from "react";
import { ItemTile } from "../../components/clipboard/ItemTile";
import { ClipMark } from "../../components/ui/ClipMark";
import { Keycap } from "../../components/ui/Keycap";
import { categorySections } from "../../sections";
import { backend, errorMessage } from "../../services/backend";
import { copiedAt, rowText } from "../../services/format";
import type { HistorySection, ItemSummary } from "../../types";
import { useQuickItems } from "./use-quick-items";

const tabs = categorySections as { id: HistorySection; label: string }[];
const optionId = (id: number) => `quick-${id}`;

/** The focus never leaves the search field. Every other control is reachable through keys handled there. */
export function QuickAccess() {
  const [section, setSection] = useState<HistorySection>("all");
  const [search, setSearch] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const { items, isLoaded, load, loadMore } = useQuickItems(section, search, setNotice);
  const index = Math.min(selectedIndex, items.length - 1);
  const selected: ItemSummary | undefined = items[index];

  const reload = useRef(load);
  reload.current = load;

  useEffect(() => {
    const subscriptions = [
      backend.onQuickOpened(() => {
        setSearch("");
        setSection("all");
        setSelectedIndex(0);
        setNotice(null);
        input.current?.focus();
        requestAnimationFrame(() => void backend.takeKeyboard().catch(() => {}));
        list.current?.scrollTo({ top: 0 });
        void reload.current();
      }),
      // Keeps the hidden popup current, so it opens with the newest copy already drawn.
      backend.onItemAdded(() => void reload.current()),
      backend.onItemUpdated(() => void reload.current()),
      backend.onItemDeleted(() => void reload.current()),
    ];
    return () => {
      for (const subscription of subscriptions) void subscription.then((unlisten) => unlisten());
    };
  }, []);

  useEffect(() => {
    if (selected) document.getElementById(optionId(selected.id))?.scrollIntoView({ block: "nearest" });
  }, [selected]);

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

  const changeSection = (id: HistorySection) => {
    setSection(id);
    setSelectedIndex(0);
    input.current?.focus();
  };

  const handleKey = (event: KeyboardEvent) => {
    const step = (by: number) => setSelectedIndex(Math.min(Math.max(index + by, 0), Math.max(items.length - 1, 0)));
    const current = tabs.findIndex((tab) => tab.id === section);
    if (event.nativeEvent.isComposing) return;
    if (event.ctrlKey && event.key === "p") {
      if (selected) void attempt(() => backend.setPinned(selected.id, !selected.isPinned));
    } else if (event.ctrlKey && event.key === "f") {
      input.current?.select();
    } else if (event.key === "ArrowDown") step(1);
    else if (event.key === "ArrowUp") step(-1);
    else if (event.key === "PageDown") step(7);
    else if (event.key === "PageUp") step(-7);
    else if (event.key === "Enter") paste(selected, event.shiftKey);
    else if (event.key === "Escape") void attempt(backend.closeQuickAccess);
    else if (event.key === "Tab") changeSection(tabs[(current + (event.shiftKey ? -1 : 1) + tabs.length) % tabs.length].id);
    // While there is text to the right of the cursor, Delete edits the search.
    else if (event.key === "Delete" && input.current?.selectionStart === search.length) {
      if (selected) void attempt(() => backend.deleteItem(selected.id));
    } else return;
    event.preventDefault();
  };

  const handleScroll = ({ currentTarget: element }: UIEvent<HTMLDivElement>) => {
    if (element.scrollHeight - element.scrollTop - element.clientHeight < 200) void loadMore();
  };

  return (
    <main className="flex h-full flex-col bg-page" onKeyDown={handleKey}>
      <div className="flex h-14 flex-none items-center gap-3 px-5">
        <Search size={18} strokeWidth={1.5} className="flex-none text-faint" aria-hidden="true" />
        <input
          ref={input}
          autoFocus
          type="text"
          role="combobox"
          aria-label="Search history"
          aria-expanded="true"
          aria-controls="quick-list"
          aria-activedescendant={selected && optionId(selected.id)}
          placeholder="Search"
          spellCheck={false}
          maxLength={200}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setSelectedIndex(0);
          }}
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-faint"
        />
      </div>
      <div role="tablist" aria-label="Category" className="flex flex-none gap-1 border-y border-line px-3 py-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            tabIndex={-1}
            aria-selected={tab.id === section}
            onClick={() => changeSection(tab.id)}
            className={`h-7 rounded-md px-3 text-[13px] transition-colors ${
              tab.id === section ? "bg-raised font-medium text-ink" : "text-soft hover:text-ink"
            }`}
          >
            {tab.id === "all" ? "All" : tab.label}
          </button>
        ))}
      </div>
      <div
        ref={list}
        id="quick-list"
        role="listbox"
        aria-label="Clipboard items"
        tabIndex={-1}
        onScroll={handleScroll}
        // Keeps the caret in the search field when a row is clicked.
        onMouseDown={(event) => event.preventDefault()}
        className="min-h-0 flex-1 overflow-y-auto p-2"
      >
        {items.map((item, position) => (
          <div
            key={item.id}
            id={optionId(item.id)}
            role="option"
            aria-selected={position === index}
            // A list that appears or scrolls under a resting pointer also reports a move, but one of no distance.
            onMouseMove={({ movementX, movementY }) => {
              if (position !== index && (movementX !== 0 || movementY !== 0)) setSelectedIndex(position);
            }}
            onClick={(event) => paste(item, event.shiftKey)}
            className={`flex h-11 items-center gap-3 rounded-lg px-3 ${position === index ? "bg-raised" : ""}`}
          >
            <ItemTile item={item} isSmall />
            <span className={`min-w-0 flex-1 truncate ${item.category === "code" || item.category === "color" ? "font-mono text-[13px]" : ""}`}>
              {rowText(item)}
            </span>
            {item.isPinned ? (
              <>
                <ClipMark className="h-5 flex-none text-moss" />
                <span className="sr-only">Pinned</span>
              </>
            ) : (
              <span className="flex-none text-xs text-faint">{copiedAt(item.lastCopiedAt)}</span>
            )}
          </div>
        ))}
        {isLoaded && items.length === 0 && (
          <p className="pt-24 text-center text-soft">{search ? "No matches" : "Nothing saved here yet"}</p>
        )}
      </div>
      <footer className="flex h-10 flex-none items-center gap-4 border-t border-line px-5 text-xs text-faint">
        {notice ? (
          <p role="status" className="text-ink">
            {notice}
          </p>
        ) : (
          <>
            <Hint keys={["Enter"]}>Paste</Hint>
            <Hint keys={["Shift", "Enter"]}>Without formatting</Hint>
            <Hint keys={["Tab"]}>Category</Hint>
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
