import { FileX } from "lucide-react";
import { useState } from "react";
import { fileImageUrl, imageUrl } from "../../services/backend";
import { mediaKind } from "../../services/media";
import { Picture } from "../clipboard/Picture";
import { fileCountLabel, fileName, fileSize } from "../../services/format";
import type { FileReference, ItemDetail } from "../../types";

/** Everything that was copied together: pictures as a gallery, other files as a list. */
export function CopiedFiles({ item }: { item: ItemDetail }) {
  const hidden = item.fileCount - item.files.length;
  const isGallery = item.category === "image" && item.fileCount > 1;
  return (
    <>
      {item.fileCount > 1 && <h2 className="mb-4 font-medium">{fileCountLabel(item)}</h2>}
      {item.category === "image" && !isGallery && <LargePicture item={item} />}
      {isGallery ? (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-4">
          {item.files.map((file, position) => (
            <li key={position} title={file.path} className="min-w-0">
              <FilePicture item={item} file={file} position={position} className="aspect-4/3 w-full rounded-lg" />
              <p className="mt-2 truncate text-xs">{fileName(file.path)}</p>
              <Note file={file} />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="space-y-4">
          {item.files.map((file, position) => (
            <li key={position} className="flex gap-3">
              {item.category === "file" && (
                <FilePicture item={item} file={file} position={position} className="size-10 flex-none rounded-lg" />
              )}
              <div className="min-w-0">
                <p className="break-words">{fileName(file.path)}</p>
                <p className="text-xs break-all text-faint">{file.path}</p>
                <Note file={file} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && <p className="mt-4 text-xs text-faint">{`And ${hidden.toLocaleString()} more`}</p>}
    </>
  );
}

/** A missing file has nothing to show, and one on the network is not looked at. */
function FilePicture({ item, file, position, className }: { item: ItemDetail; file: FileReference; position: number; className: string }) {
  if (file.availability === "missing") {
    return (
      <span className={`${className} grid place-items-center border border-line bg-card text-danger`} aria-hidden="true">
        <FileX size={16} strokeWidth={1.5} />
      </span>
    );
  }
  return <Picture item={item} position={position} path={file.path} isFolder={file.isFolder} className={className} />;
}

/** The stored preview stays when the file is gone. */
function LargePicture({ item }: { item: ItemDetail }) {
  // Videos and sound have no stored preview, so Windows is asked for a frame or an icon.
  const isPicture = mediaKind(item.excerpt.split("\n")[0]) === "picture";
  const sources = isPicture ? [imageUrl(item, "image"), fileImageUrl(item, 0)] : [fileImageUrl(item, 0)];
  const [failures, setFailures] = useState(0);
  if (!sources[failures]) return null;
  return (
    <img
      src={sources[failures]}
      alt=""
      draggable={false}
      onError={() => setFailures(failures + 1)}
      className="checkered mx-auto mb-6 max-h-80 max-w-full rounded-lg border border-line object-contain"
    />
  );
}

function Note({ file }: { file: FileReference }) {
  if (file.availability === "missing") return <p className="text-xs text-danger">Moved or deleted</p>;
  if (file.availability === "network") return <p className="text-xs text-faint">Network location, not checked</p>;
  const size = file.byteSize === null ? "" : fileSize(file.byteSize);
  return <p className="text-xs text-faint">{file.isFolder ? "Folder" : size}</p>;
}
