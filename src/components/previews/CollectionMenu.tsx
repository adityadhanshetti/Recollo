import { Check, FolderPlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { backend } from "../../services/backend";
import { attempt, useCollectionStore } from "../../stores/collection-store";
import type { ItemDetail } from "../../types";
import { NameForm } from "../ui/NameForm";

/** Adds the item to collections or takes it out again. */
export function CollectionMenu({ item }: { item: ItemDetail }) {
  const { collections, load } = useCollectionStore();
  const [isOpen, setIsOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    void load();
    const close = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [isOpen, load]);

  const toggle = (id: number) =>
    attempt(() => (item.collections.includes(id) ? backend.removeFromCollection(id, item.id) : backend.addToCollection(id, item.id)));
  const createAndAdd = (name: string) =>
    attempt(async () => backend.addToCollection(await backend.createCollection(name), item.id));

  return (
    <div
      ref={container}
      className="relative"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        setIsOpen(false);
        container.current?.querySelector("button")?.focus();
      }}
    >
      <button
        type="button"
        aria-label="Collections"
        title="Collections"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className={`grid size-9 place-items-center rounded-lg border border-line transition-colors hover:bg-raised ${
          item.collections.length > 0 ? "text-moss" : "text-soft hover:text-ink"
        }`}
      >
        <FolderPlus size={16} strokeWidth={1.5} />
      </button>
      {isOpen && (
        <div className="section-enter absolute right-0 bottom-11 z-10 w-72 rounded-xl border border-line bg-card p-2 shadow-lg shadow-black/10">
          <div role="group" aria-label="Collections" className="max-h-52 overflow-y-auto">
            {collections.map((collection) => {
              const isMember = item.collections.includes(collection.id);
              return (
                <button
                  key={collection.id}
                  type="button"
                  role="checkbox"
                  aria-checked={isMember}
                  onClick={() => void toggle(collection.id)}
                  className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-left transition-colors hover:bg-raised"
                >
                  <span className="grid size-4 place-items-center text-moss">
                    {isMember && <Check size={16} strokeWidth={1.5} />}
                  </span>
                  <span className="truncate">{collection.name}</span>
                </button>
              );
            })}
          </div>
          <div className={collections.length > 0 ? "mt-2 border-t border-line pt-2" : ""}>
            <NameForm label="New collection" action="Add" onSubmit={createAndAdd} />
          </div>
        </div>
      )}
    </div>
  );
}
