import { useCallback, useSyncExternalStore } from "react";
import type { ColumnId } from "./use-board";

/** How the board looks is kept in the page. Both windows share it, and it holds nothing that was copied. */
interface View {
  grids: ColumnId[];
  showsHistory: boolean;
}

const key = "recollo.view";
const initial: View = { grids: ["images"], showsHistory: true };
const listeners = new Set<() => void>();
let view = read();

function read(): View {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "{}") as Partial<View>;
    return {
      grids: Array.isArray(stored.grids) ? stored.grids : initial.grids,
      showsHistory: typeof stored.showsHistory === "boolean" ? stored.showsHistory : initial.showsHistory,
    };
  } catch {
    return initial;
  }
}

function change(next: View) {
  view = next;
  localStorage.setItem(key, JSON.stringify(next));
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  const changedElsewhere = (event: StorageEvent) => {
    if (event.key !== key) return;
    view = read();
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", changedElsewhere);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", changedElsewhere);
  };
}

export function useView() {
  const current = useSyncExternalStore(subscribe, () => view);
  const toggleGrid = useCallback((id: ColumnId) => {
    const grids = view.grids.includes(id) ? view.grids.filter((other) => other !== id) : [...view.grids, id];
    change({ ...view, grids });
  }, []);
  const toggleHistory = useCallback(() => change({ ...view, showsHistory: !view.showsHistory }), []);
  return { ...current, toggleGrid, toggleHistory };
}
