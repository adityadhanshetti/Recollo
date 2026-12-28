import { openQuickAccess, receiveCopy, useTheme } from "./backend";

/** Keeps the demo from taking the focus or scrolling the page around it before a visitor uses it. */
export function settleInFrame() {
  const theme = new URLSearchParams(location.search).get("theme");
  if (theme === "light" || theme === "dark") {
    document.documentElement.style.colorScheme = theme;
    useTheme(theme);
  }
  if (window.parent === window) return;

  let mayFocus = false;
  const focus = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function () {
    if (mayFocus) focus.call(this, { preventScroll: true });
  };
  window.addEventListener("pointerdown", () => (mayFocus = true), true);

  // The browser's own version would also scroll the website.
  Element.prototype.scrollIntoView = function () {
    for (let box = this.parentElement; box; box = box.parentElement) {
      const inner = this.getBoundingClientRect();
      const outer = box.getBoundingClientRect();
      if (box.scrollHeight > box.clientHeight) box.scrollTop += Math.min(0, inner.top - outer.top - 40) + Math.max(0, inner.bottom - outer.bottom + 8);
      if (box.scrollWidth > box.clientWidth) box.scrollLeft += Math.min(0, inner.left - outer.left) + Math.max(0, inner.right - outer.right);
    }
  };

  window.addEventListener("message", ({ origin, data }) => {
    if (origin !== location.origin || !data?.toRecollo) return;
    const { type, text, focus: takesFocus } = data.toRecollo;
    if (type === "copy") receiveCopy(String(text));
    if (type === "open") {
      mayFocus = Boolean(takesFocus);
      openQuickAccess();
    }
  });
  window.addEventListener("keydown", (event) => {
    if (!event.altKey || event.code !== "KeyV") return;
    event.preventDefault();
    window.parent.postMessage({ recollo: { type: "close" } }, location.origin);
  });
  window.parent.postMessage({ recollo: { type: "ready" } }, location.origin);
}
