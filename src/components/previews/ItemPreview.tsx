import { Check, Copy, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { applicationName, copiedAt, fullTime, languageName } from "../../services/format";
import type { ItemDetail } from "../../types";
import { ClipMark } from "../ui/ClipMark";
import { CollectionMenu } from "./CollectionMenu";
import { ItemContent } from "./ItemContent";

interface ItemPreviewProps {
  item: ItemDetail;
  isCopied: boolean;
  onCopy: () => void;
  onTogglePin: () => void;
  onDelete: () => void;
}

export function ItemPreview({ item, isCopied, onCopy, onTogglePin, onDelete }: ItemPreviewProps) {
  return (
    <section aria-label="Preview" className="flex w-[42%] max-w-xl min-w-72 flex-none flex-col border-l border-line">
      <div className="min-h-0 flex-1 overflow-auto p-6 select-text">
        <ItemContent item={item} />
        {item.isTruncated && (
          <p className="mt-4 text-xs text-faint">The preview stops here. Copying gives you the full text.</p>
        )}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 border-t border-line px-6 py-4 text-xs">
        {item.category === "code" && <Fact name="Language">{languageName(item.language)}</Fact>}
        {item.sourceApplication && <Fact name="From">{applicationName(item.sourceApplication)}</Fact>}
        <Fact name="Last copied">
          <time dateTime={new Date(item.lastCopiedAt).toISOString()} title={fullTime.format(item.lastCopiedAt)}>
            {copiedAt(item.lastCopiedAt)}
          </time>
        </Fact>
        {item.copyCount > 1 && <Fact name="Copied">{`${item.copyCount} times`}</Fact>}
        {item.category === "image" && item.fileCount === 0 && <Fact name="Size">{item.excerpt.replace("Image ", "")}</Fact>}
        {item.text !== null && <Fact name="Length">{`${item.characterCount.toLocaleString()} characters`}</Fact>}
      </dl>
      <div className="flex items-center gap-2 border-t border-line p-4">
        <button
          type="button"
          onClick={onCopy}
          className="flex h-9 flex-1 items-center justify-center gap-2 rounded-lg bg-moss font-medium text-on-moss transition-[opacity,transform] hover:opacity-90 active:scale-[0.98]"
        >
          {isCopied ? <Check size={16} strokeWidth={1.5} /> : <Copy size={16} strokeWidth={1.5} />}
          {isCopied ? "Copied" : "Copy"}
        </button>
        <IconButton label={item.isPinned ? "Unpin" : "Pin"} isPressed={item.isPinned} onClick={onTogglePin}>
          <ClipMark className="h-5" />
        </IconButton>
        <CollectionMenu item={item} />
        <IconButton label="Delete" onClick={onDelete}>
          <Trash2 size={16} strokeWidth={1.5} />
        </IconButton>
      </div>
    </section>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-faint">{name}</dt>
      <dd className="truncate text-soft">{children}</dd>
    </>
  );
}

interface IconButtonProps {
  label: string;
  isPressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}

function IconButton({ label, isPressed, onClick, children }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`grid size-9 place-items-center rounded-lg border border-line transition-colors hover:bg-raised ${
        isPressed ? "text-moss" : "text-soft hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}
