import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { backend } from "../../services/backend";
import { attempt } from "../../stores/collection-store";

/** A value derived from the item, which one click copies. */
export function CopyRow({ name, value }: { name: string; value: string }) {
  const [isCopied, setIsCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    if (!(await attempt(() => backend.copyText(value)))) return;
    setIsCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setIsCopied(false), 1400);
  };

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={`Copy ${name}: ${value}`}
      className="group flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-raised"
    >
      <span className="w-11 flex-none text-xs text-faint">{name}</span>
      <span className="min-w-0 flex-1 font-mono text-[13px] wrap-anywhere">{value}</span>
      <span className={isCopied ? "text-moss" : "text-faint group-hover:text-ink"}>
        {isCopied ? <Check size={16} strokeWidth={1.5} /> : <Copy size={16} strokeWidth={1.5} />}
      </span>
    </button>
  );
}
