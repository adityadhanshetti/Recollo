import { afterEach, beforeEach, expect, test } from "vitest";
import { useHistoryStore } from "../src/stores/history-store";
import type { HistoryQuery } from "../src/types";
import { makeItem, MockBackend } from "./mock-backend";

let backend: MockBackend;
const store = () => useHistoryStore.getState();
const ids = () => store().items.map((item) => item.id);

beforeEach(() => {
  backend = new MockBackend();
  backend.pageSize = 2;
  backend.items = [1, 2, 3, 4, 5].map((id) => makeItem(id));
  backend.install();
});

afterEach(async () => {
  await backend.uninstall();
  useHistoryStore.setState(useHistoryStore.getInitialState(), true);
});

test("a new copy moves to the top without losing loaded pages", async () => {
  await store().setFilter({ section: "all" });
  await store().loadMore();
  expect(ids()).toEqual([5, 4, 3, 2]);

  backend.items = backend.items.map((item) => (item.id === 3 ? { ...item, lastCopiedAt: 10 } : item));
  await store().refresh();
  expect(ids()).toEqual([3, 5, 4, 2]);
  await store().loadMore();
  expect(ids()).toEqual([3, 5, 4, 2, 1]);
});

test("a slow answer for an older search is ignored", async () => {
  let release = () => {};
  const original = backend.commands.get_clipboard_history;
  backend.overrides.get_clipboard_history = async (args: { query: HistoryQuery }) => {
    if (args.query.search === "slow") await new Promise<void>((resolve) => (release = resolve));
    return original(args as never);
  };
  const slow = store().setFilter({ section: "all", search: "slow" });
  await store().setFilter({ section: "all", search: "item 4" });
  release();
  await slow;
  expect(ids()).toEqual([4]);
});

test("deleting the selected item selects its neighbor", async () => {
  backend.pageSize = 10;
  await store().setFilter({ section: "all" });
  await store().select(3);
  await store().remove(3);
  expect([ids(), store().selectedId]).toEqual([[5, 4, 2, 1], 2]);
  await store().select(1);
  await store().remove(1);
  expect(store().selectedId).toBe(2);
});
