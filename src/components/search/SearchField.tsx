import { Search, X } from "lucide-react";
import type { Ref } from "react";

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  ref?: Ref<HTMLInputElement>;
}

export function SearchField({ value, onChange, ref }: SearchFieldProps) {
  return (
    <div className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg pane border border-line bg-card pr-1 pl-3 focus-within:border-moss">
      <Search size={16} strokeWidth={1.5} className="flex-none text-faint" aria-hidden="true" />
      <input
        ref={ref}
        type="text"
        aria-label="Search history"
        placeholder="Search"
        spellCheck={false}
        maxLength={200}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-faint"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="grid size-7 place-items-center rounded-md text-faint transition-colors hover:bg-raised hover:text-ink"
        >
          <X size={16} strokeWidth={1.5} />
        </button>
      )}
    </div>
  );
}
