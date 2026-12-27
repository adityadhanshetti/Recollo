import { useId, type CSSProperties } from "react";
import "./segmented.css";

interface SegmentedProps<Value extends string> {
  value: Value;
  options: { value: Value; label: string }[];
  labelledBy: string;
  onChange: (value: Value) => void;
}

/** Native radio inputs, so arrow keys and screen readers work without extra code. */
export function Segmented<Value extends string>({ value, options, labelledBy, onChange }: SegmentedProps<Value>) {
  const name = useId();
  const index = options.findIndex((option) => option.value === value);
  const style = { "--count": options.length, "--index": index } as CSSProperties;

  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="segmented" style={style}>
      <span className="segmented__indicator" aria-hidden="true" />
      {options.map((option) => (
        <label key={option.value} className="segmented__option">
          <input
            type="radio"
            className="sr-only"
            name={name}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}
