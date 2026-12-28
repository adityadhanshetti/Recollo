import { useEffect, useState } from "react";
import { ItemContent } from "../../components/previews/ItemContent";
import { backend } from "../../services/backend";
import { applicationName, copiedAt } from "../../services/format";
import type { ItemDetail } from "../../types";

/** The whole content of the selected item, for as long as Alt is held. It never covers the item itself. */
export function HeldPreview({ id, side }: { id: number; side: "left" | "right" }) {
  const [detail, setDetail] = useState<ItemDetail | null>(null);
  useEffect(() => {
    let isCurrent = true;
    // An item that was just deleted has no preview.
    backend.getItem(id).then((item) => isCurrent && setDetail(item), () => {});
    return () => void (isCurrent = false);
  }, [id]);
  if (!detail) return null;

  const facts = [detail.sourceApplication && applicationName(detail.sourceApplication), copiedAt(detail.lastCopiedAt)];
  return (
    <section
      aria-label="Preview"
      className={`pointer-events-none absolute top-20 bottom-14 flex w-[min(420px,48%)] flex-col overflow-hidden rounded-xl border border-line bg-card shadow-lg shadow-black/20 ${
        side === "left" ? "left-4" : "right-4"
      }`}
    >
      <div className="min-h-0 flex-1 overflow-hidden p-5">
        <ItemContent item={detail} />
      </div>
      <p className="border-t border-line px-5 py-2.5 text-xs text-faint">{facts.filter(Boolean).join(" · ")}</p>
    </section>
  );
}
