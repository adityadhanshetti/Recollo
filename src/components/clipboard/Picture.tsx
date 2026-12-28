import { File, Folder, Image, Music, Play, Video } from "lucide-react";
import { useState } from "react";
import { fileImageUrl, imageUrl } from "../../services/backend";
import { mediaKind } from "../../services/media";
import type { ItemSummary } from "../../types";

interface PictureProps {
  item: ItemSummary;
  /** The copied file to show. Without it, the item's own picture is shown. */
  position?: number;
  path?: string;
  isFolder?: boolean;
  className: string;
  /** Icons keep their own shape. Pictures fill the space. */
  fit?: "cover" | "contain";
}

/** A thumbnail, a video frame or the icon Windows has for a file. Falls back to a drawn icon. */
export function Picture({ item, position, path = item.excerpt.split("\n")[0], isFolder, className, fit }: PictureProps) {
  const kind = item.fileCount > 0 ? mediaKind(path) : "picture";
  const stored = imageUrl(item, "thumbnail");
  const live = fileImageUrl(item, position ?? 0);
  // A stored thumbnail outlives the file. Videos, sound and documents have none.
  const sources = item.fileCount === 0 ? [stored] : position === undefined && kind === "picture" ? [stored, live] : [live];
  const [failures, setFailures] = useState(0);
  const source = sources[failures];
  const isIcon = kind === "other" || kind === "sound";
  const Icon = isFolder ? Folder : { picture: Image, video: Video, sound: Music, other: File }[kind];

  return (
    <span className={`${className} relative grid flex-none place-items-center overflow-hidden border border-line bg-card text-faint`}>
      {source ? (
        <img
          key={source}
          src={source}
          alt=""
          loading="lazy"
          draggable={false}
          onError={() => setFailures(failures + 1)}
          className={`absolute inset-0 size-full ${(fit ?? (isIcon ? "contain" : "cover")) === "contain" ? "object-contain p-1" : "object-cover"}`}
        />
      ) : (
        <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
      )}
      {kind === "video" && source && (
        <span className="absolute grid size-5 place-items-center rounded-full bg-black/55 text-white" aria-hidden="true">
          <Play size={10} fill="currentColor" strokeWidth={0} />
        </span>
      )}
    </span>
  );
}
