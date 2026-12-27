import "./switch.css";

interface SwitchProps {
  checked: boolean;
  labelledBy: string;
  describedBy?: string;
  onChange: (checked: boolean) => void;
}

export function Switch({ checked, labelledBy, describedBy, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onClick={() => onChange(!checked)}
    >
      <span className="switch__thumb" />
    </button>
  );
}
