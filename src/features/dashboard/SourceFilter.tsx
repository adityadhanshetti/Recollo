import { useEffect, useState } from "react";
import { backend } from "../../services/backend";
import { applicationName } from "../../services/format";

interface SourceFilterProps {
  value: string;
  /** The list of programs is read again when this changes. */
  refreshKey: unknown;
  onChange: (source: string) => void;
}

/** Appears once items come from more than one program. */
export function SourceFilter({ value, refreshKey, onChange }: SourceFilterProps) {
  const [sources, setSources] = useState<string[]>([]);
  useEffect(() => {
    backend.getSourceApplications().then(setSources, () => setSources([]));
  }, [refreshKey]);
  if (sources.length < 2 && !value) return null;
  return (
    <select
      aria-label="Copied from"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-9 w-36 flex-none rounded-lg border border-line bg-card px-2 text-soft"
    >
      <option value="">All programs</option>
      {sources.map((name) => (
        <option key={name} value={name}>
          {applicationName(name)}
        </option>
      ))}
    </select>
  );
}
