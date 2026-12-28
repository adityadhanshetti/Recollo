import { X } from "lucide-react";

export function ErrorNotice({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div
      role="alert"
      className="mx-8 mt-6 flex items-center gap-3 rounded-[10px] pane border border-line bg-card py-2 pr-2 pl-4 text-danger"
    >
      <p className="flex-1">{message}</p>
      <button
        type="button"
        aria-label="Dismiss"
        className="grid size-8 place-items-center rounded-md text-soft transition-colors hover:bg-raised hover:text-ink"
        onClick={onDismiss}
      >
        <X size={16} strokeWidth={1.5} />
      </button>
    </div>
  );
}
