import { useState, type KeyboardEvent } from "react";
import { Keycap } from "./Keycap";

interface ShortcutFieldProps {
  value: string;
  labelledBy: string;
  onChange: (shortcut: string) => void;
}

const modifierKeys = ["Control", "Alt", "Shift", "Meta"];

/** Reads `Alt+KeyV` style names, which the backend understands on every keyboard layout. */
function shortcutFrom(event: KeyboardEvent): string | null {
  if (modifierKeys.includes(event.key) || !event.code) return null;
  if (!event.ctrlKey && !event.altKey && !event.metaKey) return null;
  const modifiers = [event.ctrlKey && "Ctrl", event.altKey && "Alt", event.shiftKey && "Shift", event.metaKey && "Super"];
  return [...modifiers.filter(Boolean), event.code].join("+");
}

const keyLabel = (key: string) => (key === "Super" ? "Win" : key.replace(/^(Key|Digit)/, ""));

export function ShortcutField({ value, labelledBy, onChange }: ShortcutFieldProps) {
  const [isRecording, setIsRecording] = useState(false);

  const handleKey = (event: KeyboardEvent) => {
    if (!isRecording) return;
    if (event.key === "Tab") return;
    event.preventDefault();
    if (event.key === "Escape") return setIsRecording(false);
    const shortcut = shortcutFrom(event);
    if (!shortcut) return;
    setIsRecording(false);
    if (shortcut !== value) onChange(shortcut);
  };

  return (
    <button
      type="button"
      aria-describedby={labelledBy}
      onClick={() => setIsRecording(true)}
      onBlur={() => setIsRecording(false)}
      onKeyDown={handleKey}
      className={`flex h-9 flex-none items-center gap-1 rounded-lg border px-3 transition-colors ${
        isRecording ? "border-moss text-soft" : "border-line hover:bg-raised"
      }`}
    >
      {isRecording ? "Press the new shortcut" : value.split("+").map((key) => <Keycap key={key}>{keyLabel(key)}</Keycap>)}
    </button>
  );
}
