import { useState, type FormEvent } from "react";
import { Button } from "./Button";

interface NameFormProps {
  label: string;
  action: string;
  initial?: string;
  /** Returns whether it worked. The text stays when it did not. */
  onSubmit: (name: string) => Promise<boolean>;
  onCancel?: () => void;
}

export function NameForm({ label, action, initial = "", onSubmit, onCancel }: NameFormProps) {
  const [name, setName] = useState(initial);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (name.trim() && (await onSubmit(name))) setName("");
  };

  return (
    <form onSubmit={submit} className="flex min-w-0 flex-1 gap-2" onKeyDown={(event) => event.key === "Escape" && onCancel?.()}>
      <input
        type="text"
        aria-label={label}
        placeholder={label}
        maxLength={60}
        spellCheck={false}
        autoFocus={onCancel !== undefined}
        value={name}
        onChange={(event) => setName(event.target.value)}
        className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-card px-3 outline-none placeholder:text-faint focus:border-moss"
      />
      <Button type="submit" disabled={!name.trim()}>
        {action}
      </Button>
      {onCancel && <Button onClick={onCancel}>Cancel</Button>}
    </form>
  );
}
