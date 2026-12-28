import { useRef, type MouseEvent } from "react";
import { backend } from "../services/backend";

/** Fewer pixels than this are a click with an unsteady hand. */
const threshold = 4;

/** Lets an area move the window. A click there still does what it did before. */
export function useWindowDrag() {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onMouseDown: (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      const field = target.closest("input");
      // Dragging over a search that was typed selects its text.
      const canDrag = event.button === 0 && !target.closest("button") && !field?.value;
      start.current = canDrag ? { x: event.screenX, y: event.screenY } : null;
      // A text selection would hold on to the mouse, and a click elsewhere would take the caret out of the search.
      if (canDrag || !field) event.preventDefault();
      if (canDrag) field?.focus();
    },
    onMouseMove: (event: MouseEvent) => {
      if (!start.current) return;
      if (event.buttons !== 1) {
        start.current = null;
      } else if (Math.hypot(event.screenX - start.current.x, event.screenY - start.current.y) >= threshold) {
        start.current = null;
        void backend.dragWindow().catch(() => {});
      }
    },
  };
}
