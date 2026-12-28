import { emit } from "@tauri-apps/api/event";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { QuickAccess } from "../src/features/quick-access/QuickAccess";
import { makeItem, MockBackend } from "./mock-backend";

let backend: MockBackend;
const field = () => screen.getByRole<HTMLInputElement>("combobox");
const selected = () => screen.getByRole("option", { selected: true }).textContent;

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.scrollTo = () => {};
  backend = new MockBackend();
  backend.items = [makeItem(1, { isPinned: true }), makeItem(2), makeItem(3)];
  backend.overrides.paste_clipboard_item = () => "pasted";
  backend.install();
});

afterEach(async () => {
  cleanup();
  await backend.uninstall();
});

test("the newest copy is selected, pinned items are above it, and Enter pastes", async () => {
  render(<QuickAccess />);
  await waitFor(() => expect(selected()).toContain("item 3"));
  fireEvent.keyDown(field(), { key: "ArrowUp" });
  expect(selected()).toContain("item 1");
  fireEvent.keyDown(field(), { key: "ArrowDown" });
  fireEvent.keyDown(field(), { key: "ArrowDown" });
  expect(selected()).toContain("item 2");
  fireEvent.keyDown(field(), { key: "Enter" });
  fireEvent.keyDown(field(), { key: "Enter", shiftKey: true });
  await waitFor(() =>
    expect(backend.argsOf("paste_clipboard_item")).toEqual([
      { id: 2, asPlainText: false },
      { id: 2, asPlainText: true },
    ]),
  );
});

test("arrows and Tab move between the columns of each type", async () => {
  backend.items = [makeItem(1, { category: "color", excerpt: "#536b45" }), makeItem(2, { category: "code", excerpt: "let a = 1;", language: "rust" }), makeItem(3)];
  render(<QuickAccess />);
  await screen.findAllByRole("option");
  const column = () => screen.getByRole("option", { selected: true }).closest('[role="group"]')?.getAttribute("aria-label");
  expect(column()).toBe("History");
  const visited = ["ArrowRight", "Tab", "ArrowRight", "ArrowRight", "ArrowLeft"].map((key) => {
    fireEvent.keyDown(field(), { key });
    return column();
  });
  expect(visited).toEqual(["Text", "Code", "Colors", "Colors", "Code"]);
});

test("holding Alt shows the whole item", async () => {
  render(<QuickAccess />);
  await screen.findAllByRole("option");
  fireEvent.keyDown(field(), { key: "Alt" });
  expect((await screen.findByRole("region", { name: "Preview" })).textContent).toContain("item 3");
  fireEvent.keyUp(field(), { key: "Alt" });
  expect(screen.queryByRole("region", { name: "Preview" })).toBeNull();
});

test("explains when the item could only be copied", async () => {
  backend.overrides.paste_clipboard_item = () => "copied";
  render(<QuickAccess />);
  await screen.findAllByRole("option");
  fireEvent.keyDown(field(), { key: "Enter" });
  expect((await screen.findByRole("status")).textContent).toContain("Ctrl+V");
});

test("keys pin, delete, and close", async () => {
  render(<QuickAccess />);
  await screen.findAllByRole("option");
  fireEvent.keyDown(field(), { key: "p", ctrlKey: true });
  fireEvent.keyDown(field(), { key: "Delete" });
  fireEvent.keyDown(field(), { key: "Escape" });
  await waitFor(() => expect(backend.argsOf("close_quick_access")).toHaveLength(1));
  expect(backend.argsOf("set_item_pinned")).toEqual([{ id: 3, isPinned: true }]);
  expect(backend.argsOf("delete_clipboard_item")).toEqual([{ id: 3 }]);
});

test("Delete edits the search while there is text after the cursor", async () => {
  render(<QuickAccess />);
  await screen.findAllByRole("option");
  fireEvent.change(field(), { target: { value: "item" } });
  field().setSelectionRange(0, 0);
  fireEvent.keyDown(field(), { key: "Delete" });
  expect(backend.argsOf("delete_clipboard_item")).toHaveLength(0);
});

test("starts fresh every time it opens", async () => {
  render(<QuickAccess />);
  await screen.findAllByRole("option");
  fireEvent.change(field(), { target: { value: "item 2" } });
  await act(() => emit("quick:opened"));
  expect(field().value).toBe("");
});

test("the top bar moves the window, but not while selecting typed text or after a click", async () => {
  render(<QuickAccess />);
  await screen.findAllByRole("option");
  const pull = (distance: number) => {
    fireEvent.mouseDown(field(), { button: 0, screenX: 100, screenY: 100 });
    fireEvent.mouseMove(field(), { buttons: 1, screenX: 100 + distance, screenY: 100 });
    fireEvent.mouseUp(field());
  };
  const drags = () => backend.argsOf("plugin:window|start_dragging").length;
  pull(2);
  expect(drags()).toBe(0);
  pull(30);
  await waitFor(() => expect(drags()).toBe(1));
  fireEvent.change(field(), { target: { value: "item" } });
  pull(30);
  expect(drags()).toBe(1);
});
