import { Check, Copy, File, FileX, Folder, Trash2 } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { imageUrl } from "../../services/backend";
import { applicationName, copiedAt, fileName, fileSize, fullTime, languageName } from "../../services/format";
import type { ItemDetail } from "../../types";
import { cssColor, notations, readColor } from "../../services/colors";
import { withoutTracking } from "../../services/links";
import { ClipMark } from "../ui/ClipMark";
import { CollectionMenu } from "./CollectionMenu";
import { CopyRow } from "./CopyRow";
import { highlight } from "./highlight";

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
        <Content item={item} />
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
        {item.category === "image" && !item.hasFiles && <Fact name="Size">{item.excerpt.replace("Image ", "")}</Fact>}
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

function Content({ item }: { item: ItemDetail }) {
  const text = item.text ?? "";
  const code = useMemo(
    () => (item.category === "code" ? highlight(text, item.language) : null),
    [item.category, item.language, text],
  );

  const color = useMemo(() => (item.category === "color" ? readColor(text) : null), [item.category, text]);
  const cleanLink = item.category === "link" ? withoutTracking(text) : null;

  if (item.category === "code") return <pre className="code font-mono text-[13px] whitespace-pre">{code}</pre>;
  if (item.category === "color") {
    return (
      <>
        <div className="h-32 rounded-xl border border-line" style={{ background: cssColor(text) }} aria-hidden="true" />
        <p className="my-4 font-mono">{text.trim()}</p>
        <div className="-mx-3">
          {color && notations(color).map((notation) => <CopyRow key={notation.name} {...notation} />)}
        </div>
      </>
    );
  }
  if (item.hasFiles) {
    return (
      <>
        {item.category === "image" && <PictureOfFile key={item.id} item={item} />}
        <FileList item={item} />
      </>
    );
  }
  if (item.category === "image") {
    return (
      <img
        src={imageUrl(item, "image")}
        alt={item.excerpt}
        draggable={false}
        className="checkered mx-auto max-h-full max-w-full rounded-lg border border-line object-contain"
      />
    );
  }
  if (item.category === "link") {
    return (
      <>
        <p className="break-all">{text.trim()}</p>
        {cleanLink && (
          <div className="-mx-3 mt-6 border-t border-line pt-3">
            <CopyRow name="Clean" value={cleanLink} />
            <p className="px-3 text-xs text-faint">Without the parameters that track where a click came from</p>
          </div>
        )}
      </>
    );
  }
  return <p className="break-words whitespace-pre-wrap">{text}</p>;
}

/** The first readable picture of the copy. Missing when Recollo could not read any. */
function PictureOfFile({ item }: { item: ItemDetail }) {
  const [hasFailed, setHasFailed] = useState(false);
  if (hasFailed) return null;
  return (
    <img
      src={imageUrl(item, "image")}
      alt=""
      draggable={false}
      onError={() => setHasFailed(true)}
      className="checkered mx-auto mb-6 max-h-80 max-w-full rounded-lg border border-line object-contain"
    />
  );
}

const availabilityNotes = { missing: "Moved or deleted", network: "Network location, not checked" };

function FileList({ item }: { item: ItemDetail }) {
  const hidden = item.fileCount - item.files.length;
  return (
    <>
      <ul className="space-y-4">
        {item.files.map((file, index) => {
          const isMissing = file.availability === "missing";
          const Icon = isMissing ? FileX : file.isFolder ? Folder : File;
          const note =
            file.availability === "available"
              ? file.isFolder
                ? "Folder"
                : file.byteSize !== null && fileSize(file.byteSize)
              : availabilityNotes[file.availability];
          return (
            <li key={index} className="flex gap-3">
              <Icon size={16} strokeWidth={1.5} className={`mt-1 flex-none ${isMissing ? "text-danger" : "text-faint"}`} aria-hidden="true" />
              <div className="min-w-0">
                <p className="break-words">{fileName(file.path)}</p>
                <p className="text-xs break-all text-faint">{file.path}</p>
                <p className={`text-xs ${isMissing ? "text-danger" : "text-faint"}`}>{note}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && <p className="mt-4 text-xs text-faint">{`And ${hidden.toLocaleString()} more files`}</p>}
    </>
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
