import { emit } from "@tauri-apps/api/event";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../src/App";
import { useAppStore } from "../src/stores/app-store";
import { useHistoryStore } from "../src/stores/history-store";
import { makeItem, MockBackend } from "./mock-backend";

let backend: MockBackend;

beforeEach(() => {
  // jsdom has no layout, and the virtual list needs a height to decide what to draw.
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  const size = { offsetHeight: 600, offsetWidth: 400 } as const;
  for (const [name, value] of Object.entries(size)) vi.spyOn(HTMLElement.prototype, name as keyof typeof size, "get").mockReturnValue(value);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(600);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(400);
  Element.prototype.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  backend = new MockBackend();
  backend.install();
});

afterEach(async () => {
  cleanup();
  await backend.uninstall();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useAppStore.setState(useAppStore.getInitialState(), true);
  useHistoryStore.setState(useHistoryStore.getInitialState(), true);
});

const heading = () => screen.getByRole("heading", { level: 1 }).textContent;

test("moves between sections and shows their counts", async () => {
  render(<App />);
  const links = await screen.findByRole("button", { name: "Links, 2 items" });
  fireEvent.click(links);
  expect(heading()).toBe("Links");
  expect(links.getAttribute("aria-current")).toBe("page");
});

test("the list works with the keyboard alone", async () => {
  backend.items = [makeItem(1), makeItem(2), makeItem(3)];
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Text" }));
  const list = await screen.findByRole("listbox");
  const selected = () => screen.getByRole("option", { selected: true }).textContent;
  await waitFor(() => expect(selected()).toContain("item 3"));
  fireEvent.keyDown(list, { key: "ArrowDown" });
  expect(selected()).toContain("item 2");
  fireEvent.keyDown(list, { key: "Enter" });
  fireEvent.keyDown(window, { key: "p", ctrlKey: true });
  fireEvent.keyDown(list, { key: "Delete" });
  await waitFor(() => expect(backend.argsOf("delete_clipboard_item")).toEqual([{ id: 2 }]));
  expect(backend.argsOf("copy_clipboard_item")).toEqual([{ id: 2 }]);
  expect(backend.argsOf("set_item_pinned")).toEqual([{ id: 2, isPinned: true }]);
});

test("copied markup is shown as text", async () => {
  const markup = '<img src=x onerror="window.hacked = true">';
  backend.items = [makeItem(1, { excerpt: markup, category: "code", language: "xml" })];
  const { container } = render(<App />);
  await waitFor(() => expect(container.querySelector("pre")?.textContent).toBe(markup));
  expect(container.querySelector("img")).toBeNull();
});

test("new copies appear while the window is open", async () => {
  render(<App />);
  await screen.findByText("Nothing saved yet");
  backend.items = [makeItem(7)];
  await act(() => emit("clipboard:item-added", 7));
  expect(await screen.findByRole("option")).toBeTruthy();
});

test("saves settings and keeps number fields inside their range", async () => {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Settings" }));
  fireEvent.click(await screen.findByRole("radio", { name: "Dark" }));
  const limit = screen.getByRole("textbox", { name: "Keep at most" });
  fireEvent.change(limit, { target: { value: "3" } });
  fireEvent.blur(limit);
  await waitFor(() => expect(backend.settings).toMatchObject({ theme: "dark", historyLimit: 10 }));
});

test("a failed save keeps the old value and explains why", async () => {
  backend.overrides.update_settings = () => {
    throw { code: "storage_unavailable", message: "Database busy" };
  };
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Settings" }));
  const toggle = await screen.findByRole("switch", { name: "Save what I copy" });
  fireEvent.click(toggle);
  expect((await screen.findByRole("alert")).textContent).toContain("Database busy");
  expect(toggle.getAttribute("aria-checked")).toBe("true");
});

test("clearing history needs a full hold", async () => {
  backend.items = [makeItem(1)];
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Settings" }));
  const button = await screen.findByRole("button", { name: "Hold to clear" });
  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
  fireEvent.pointerDown(button, { button: 0 });
  fireEvent.pointerUp(button);
  await new Promise((resolve) => setTimeout(resolve, 1000));
  expect(backend.argsOf("clear_history")).toHaveLength(0);
  fireEvent.pointerDown(button, { button: 0 });
  await waitFor(() => expect(backend.argsOf("clear_history")).toHaveLength(1), { timeout: 2000 });
});

test("follows tray navigation and ignores unknown sections", async () => {
  render(<App />);
  await screen.findByRole("button", { name: "Links, 2 items" });
  await act(() => emit("app:navigate", "settings"));
  await act(() => emit("app:navigate", "nowhere"));
  expect(heading()).toBe("Settings");
});

test("a history over the limit of the edition explains why nothing new is saved", async () => {
  backend.items = Array.from({ length: 101 }, (_, index) => makeItem(index + 1));
  render(<App />);
  expect((await screen.findByRole("status")).textContent).toContain("more than the 100 items");
});

test("creates a collection, opens it and saves a snippet", async () => {
  let collections: { id: number; name: string; itemCount: number }[] = [];
  backend.overrides.get_collections = () => collections;
  backend.overrides.create_collection = ({ name }: { name: string }) => {
    collections = [{ id: 4, name, itemCount: 0 }];
    void emit("collections:updated");
    return 4;
  };
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Collections" }));
  fireEvent.change(await screen.findByRole("textbox", { name: "New collection" }), { target: { value: "Work" } });
  fireEvent.click(screen.getByRole("button", { name: "Create" }));
  fireEvent.click(await screen.findByRole("button", { name: /Work/ }));
  await waitFor(() => expect(backend.argsOf("get_clipboard_history").at(-1)).toMatchObject({ query: { collectionId: 4 } }));
  fireEvent.click(screen.getByRole("button", { name: "New snippet" }));
  fireEvent.change(screen.getByRole("textbox", { name: "New snippet in Work" }), { target: { value: "Best regards" } });
  fireEvent.click(screen.getByRole("button", { name: "Save snippet" }));
  await waitFor(() => expect(backend.argsOf("create_snippet")).toEqual([{ collectionId: 4, text: "Best regards" }]));
});

test("a copy of several pictures shows each of them", async () => {
  const names = ["one.jpg", "two.png", "three.webp"];
  backend.items = [makeItem(1, { category: "image", fileCount: 3, excerpt: names.map((name) => `C:\\pictures\\${name}`).join("\n") })];
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Media" }));
  const row = await screen.findByRole("option");
  expect(row.textContent).toContain("one.jpg, two.png, three.webp");
  expect(row.textContent).toContain("3 images");
  const preview = await screen.findByRole("region", { name: "Preview" });
  await waitFor(() => expect(preview.querySelectorAll('img[src*="/file/1/"]').length).toBe(3));
  names.forEach((name) => expect(preview.textContent).toContain(name));
});

test("the board has a column for each type that was copied", async () => {
  backend.items = [
    makeItem(1, { category: "link", excerpt: "https://www.example.com/guides/tie-a-knot?utm_source=x" }),
    makeItem(2, { category: "color", excerpt: "#536b45" }),
    makeItem(3, { excerpt: "plain words" }),
  ];
  render(<App />);
  await screen.findByText("plain words");
  expect(screen.getAllByRole("group").map((group) => group.getAttribute("aria-label"))).toEqual(["Text", "Links", "Colors"]);
  expect(screen.getByText("Tie a knot")).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Preview" })).toBeNull();
  fireEvent.keyDown(screen.getByLabelText("Columns"), { key: "ArrowRight" });
  fireEvent.keyDown(screen.getByLabelText("Columns"), { key: "ArrowRight" });
  expect(screen.getByRole("option", { selected: true }).textContent).toContain("Tie a knot");
  await screen.findByRole("region", { name: "Preview" });
  fireEvent.keyDown(window, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("region", { name: "Preview" })).toBeNull());
});
