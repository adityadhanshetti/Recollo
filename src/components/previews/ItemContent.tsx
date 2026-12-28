import { useMemo } from "react";
import { imageUrl } from "../../services/backend";
import { cssColor, notations, readColor } from "../../services/colors";
import { withoutTracking } from "../../services/links";
import type { ItemDetail } from "../../types";
import { CopiedFiles } from "./CopiedFiles";
import { CopyRow } from "./CopyRow";
import { highlight } from "./highlight";

/** The full content of an item, drawn for its type. */
export function ItemContent({ item }: { item: ItemDetail }) {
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
  if (item.fileCount > 0) return <CopiedFiles key={item.id} item={item} />;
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
