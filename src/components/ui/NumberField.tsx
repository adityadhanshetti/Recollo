import { useEffect, useState } from "react";

interface NumberFieldProps {
  value: number;
  min: number;
  max: number;
  unit: string;
  labelledBy: string;
  describedBy?: string;
  onCommit: (value: number) => void;
}

/** Saves on Enter or when leaving the field, and never sends a number outside the range. */
export function NumberField({ value, min, max, unit, labelledBy, describedBy, onCommit }: NumberFieldProps) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  const commit = () => {
    const parsed = Number.parseInt(draft, 10);
    const next = Number.isNaN(parsed) ? value : Math.min(Math.max(parsed, min), max);
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  return (
    <div className="flex h-9 flex-none items-center gap-2 rounded-lg border border-line bg-page px-3 focus-within:border-moss">
      <input
        type="text"
        inputMode="numeric"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        value={draft}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, ""))}
        onBlur={commit}
        onKeyDown={(event) => event.key === "Enter" && commit()}
        className="w-12 bg-transparent text-right tabular-nums outline-none"
      />
      <span className="text-faint">{unit}</span>
    </div>
  );
}
