import { useCallback, useEffect, useRef, useState } from "react";
import { backend } from "../services/backend";
import { useHistoryStore } from "../stores/history-store";

/** Copies an item and reports for a moment which one was copied. */
export function useCopy() {
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = useCallback(async (id: number) => {
    try {
      await backend.copyItem(id);
      setCopiedId(id);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopiedId(null), 1400);
    } catch (error) {
      useHistoryStore.getState().fail(error);
    }
  }, []);

  return { copiedId, copy };
}
