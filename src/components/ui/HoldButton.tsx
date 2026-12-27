import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import "./hold-button.css";

const holdDuration = 900;

interface HoldButtonProps {
  disabled?: boolean;
  onConfirm: () => void;
  children: ReactNode;
}

/** Acts only after being held, so one stray click cannot delete anything. */
export function HoldButton({ disabled, onConfirm, children }: HoldButtonProps) {
  const [isHolding, setIsHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const release = () => {
    clearTimeout(timer.current);
    setIsHolding(false);
  };
  const press = () => {
    if (disabled) return;
    clearTimeout(timer.current);
    setIsHolding(true);
    timer.current = setTimeout(() => {
      setIsHolding(false);
      onConfirm();
    }, holdDuration);
  };
  const isTrigger = (event: KeyboardEvent) => event.key === " " || event.key === "Enter";

  return (
    <button
      type="button"
      className="hold-button"
      style={{ "--hold-duration": `${holdDuration}ms` } as CSSProperties}
      disabled={disabled}
      data-holding={isHolding}
      onPointerDown={(event) => event.button === 0 && press()}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onBlur={release}
      onKeyDown={(event) => {
        if (!isTrigger(event)) return;
        event.preventDefault();
        if (!event.repeat) press();
      }}
      onKeyUp={(event) => isTrigger(event) && release()}
    >
      <span className="hold-button__fill" aria-hidden="true" />
      <span className="relative">{children}</span>
    </button>
  );
}
