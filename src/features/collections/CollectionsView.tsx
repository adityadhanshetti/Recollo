import { ChevronLeft, FolderOpen, Pencil, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { HoldButton } from "../../components/ui/HoldButton";
import { NameForm } from "../../components/ui/NameForm";
import { backend } from "../../services/backend";
import { attempt, useCollectionStore } from "../../stores/collection-store";
import type { Collection } from "../../types";
import { EmptySlips } from "../dashboard/EmptySlips";
import { LibraryView } from "../dashboard/LibraryView";

export function CollectionsView() {
  const { collections, isLoaded, load } = useCollectionStore();
  const [openId, setOpenId] = useState<number | null>(null);
  const open = collections.find((collection) => collection.id === openId);
  useEffect(() => void load(), [load]);

  if (open) return <OpenCollection key={open.id} collection={open} onClose={() => setOpenId(null)} />;
  return (
    <div className="mx-auto flex min-h-full max-w-2xl flex-col p-8">
      <h1 className="text-2xl font-medium">Collections</h1>
      <p className="mt-1 mb-6 text-soft">Groups of items and snippets that are kept when older history is cleaned up</p>
      <div className="flex">
        <NameForm label="New collection" action="Create" onSubmit={(name) => attempt(() => backend.createCollection(name))} />
      </div>
      {collections.length > 0 ? (
        <ul className="mt-6 divide-y divide-line rounded-xl pane border border-line bg-card">
          {collections.map((collection) => (
            <li key={collection.id}>
              <button
                type="button"
                onClick={() => setOpenId(collection.id)}
                className="flex h-14 w-full items-center gap-3 px-4 text-left transition-colors hover:bg-raised"
              >
                <FolderOpen size={16} strokeWidth={1.5} className="text-faint" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate font-medium">{collection.name}</span>
                <span className="text-xs text-faint tabular-nums">
                  {collection.itemCount === 1 ? "1 item" : `${collection.itemCount} items`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        isLoaded && (
          <div className="flex flex-1 flex-col items-center justify-center pb-16 text-center">
            <EmptySlips />
            <h2 className="mt-6 text-base font-medium">No collections yet</h2>
            <p className="mt-1 text-soft">Name one above, then add items to it from their preview</p>
          </div>
        )
      )}
    </div>
  );
}

function OpenCollection({ collection, onClose }: { collection: Collection; onClose: () => void }) {
  const [mode, setMode] = useState<"items" | "rename" | "snippet">("items");
  const showItems = () => setMode("items");

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 flex-none items-center gap-2 border-b border-line px-6">
        {mode === "rename" ? (
          <NameForm
            label="Collection name"
            action="Rename"
            initial={collection.name}
            onCancel={showItems}
            onSubmit={async (name) => {
              const isRenamed = await attempt(() => backend.renameCollection(collection.id, name));
              if (isRenamed) showItems();
              return isRenamed;
            }}
          />
        ) : (
          <>
            <Button onClick={onClose} className="-ml-4 border-transparent">
              <ChevronLeft size={16} strokeWidth={1.5} />
              Collections
            </Button>
            <span className="flex-1" />
            <Button onClick={() => setMode("snippet")}>
              <Plus size={16} strokeWidth={1.5} />
              New snippet
            </Button>
            <Button onClick={() => setMode("rename")} aria-label="Rename" title="Rename" isIcon>
              <Pencil size={16} strokeWidth={1.5} />
            </Button>
            <HoldButton onConfirm={() => void attempt(() => backend.deleteCollection(collection.id)).then(onClose)}>
              Hold to delete
            </HoldButton>
          </>
        )}
      </div>
      {mode === "snippet" ? (
        <SnippetForm collection={collection} onDone={showItems} />
      ) : (
        <div className="min-h-0 flex-1">
          <LibraryView section="all" collection={collection} />
        </div>
      )}
    </div>
  );
}

function SnippetForm({ collection, onDone }: { collection: Collection; onDone: () => void }) {
  const [text, setText] = useState("");
  const save = async () => {
    if (await attempt(() => backend.createSnippet(collection.id, text))) onDone();
  };

  return (
    <form
      className="flex min-h-0 flex-1 flex-col gap-4 p-6"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <label htmlFor="snippet" className="font-medium">
        New snippet in {collection.name}
      </label>
      <textarea
        id="snippet"
        autoFocus
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => event.key === "Escape" && onDone()}
        placeholder="An answer, address or command you paste often"
        className="min-h-32 flex-1 resize-none rounded-xl pane border border-line bg-card p-4 outline-none placeholder:text-faint focus:border-moss"
      />
      <div className="flex justify-end gap-2">
        <Button onClick={onDone}>Cancel</Button>
        <Button type="submit" isPrimary disabled={!text.trim()}>
          Save snippet
        </Button>
      </div>
    </form>
  );
}
