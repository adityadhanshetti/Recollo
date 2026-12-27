import { emit } from "@tauri-apps/api/event";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { QuickAccess } from "../src/features/quick-access/QuickAccess";
import type { HistoryQuery } from "../src/types";
import { makeItem, MockBackend } from "./mock-backend";

let backend: MockBackend;
const field = () => screen.getByRole<HTMLInputElement>("combobox");
const selected = () => screen.getByRole("option", { selected: true }).textContent;

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.scrollTo = () => {};
  backend = new MockBackend();
  backend.items = [makeItem(1, { isPinned: true }), makeItem(2), makeItem(3)];
  const original = backend.commands.get_clipboard_history;
  backend.overrides.get_clipboard_history = (args: { query: HistoryQuery }) => {
    const page = original(args as never) as { items: { isPinned: boolean }[] };
    return { ...page, items: page.items.filter((item) => item.isPinned === args.query.pinned) };
  };
  backend.overrides.paste_clipboard_item = () => "pasted";
  backend.install();
});

afterEach(async () => {
  cleanup();
  await backend.uninstall();
});

test("pinned items come first and Enter pastes the selection", async () => {
  render(<QuickAccess />);
  await waitFor(() => expect(selected()).toContain("item 1"));
  fireEvent.keyDown(field(), { key: "ArrowDown" });
  expect(selected()).toContain("item 3");
  fireEvent.keyDown(field(), { key: "Enter" });
  fireEvent.keyDown(field(), { key: "Enter", shiftKey: true });
  await waitFor(() =>
    expect(backend.argsOf("paste_clipboard_item")).toEqual([
      { id: 3, asPlainText: false },
      { id: 3, asPlainText: true },
    ]),
  );
});

test("explains when the item could only be copied", async () => {
  backend.overrides.paste_clipboard_item = () => "copied";
  render(<QuickAccess />);
  await screen.findAllByRole("option");
  fireEvent.keyDown(field(), { key: "Enter" });
  expect((await screen.findByRole("status")).textContent).toContain("Ctrl+V");
});

test("keys pin, delete, change category and close", async () => {
  render(<QuickAccess />);
  await screen.findAllByRole("option");
  fireEvent.keyDown(field(), { key: "p", ctrlKey: true });
  fireEvent.keyDown(field(), { key: "Delete" });
  fireEvent.keyDown(field(), { key: "Tab" });
  fireEvent.keyDown(field(), { key: "Escape" });
  expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Text");
  await waitFor(() => expect(backend.argsOf("close_quick_access")).toHaveLength(1));
  expect(backend.argsOf("set_item_pinned")).toEqual([{ id: 1, isPinned: false }]);
  expect(backend.argsOf("delete_clipboard_item")).toEqual([{ id: 1 }]);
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
