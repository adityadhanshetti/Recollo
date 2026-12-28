import { expect, test } from "vitest";
import { applicationName, copiedAt, fileSize, linkHost, rowText } from "../src/services/format";

test("rows show the most telling line", () => {
  expect(rowText({ hasFiles: true, category: "file", excerpt: "C:\\a\\b.pdf" })).toBe("b.pdf");
  expect(rowText({ hasFiles: true, category: "file", excerpt: "C:\\a\\\nD:\\c.txt\nD:\\d.txt" })).toBe("a and 2 more");
  expect(rowText({ hasFiles: true, category: "image", excerpt: "C:\\a\\photo.jpg" })).toBe("photo.jpg");
  expect(rowText({ hasFiles: false, category: "code", excerpt: '{\n  "a": 1\n}' })).toBe('{ "a": 1 }');
  expect(rowText({ hasFiles: false, category: "text", excerpt: "\n\n  first\nsecond" })).toBe("first");
});

test("labels", () => {
  expect([fileSize(0), fileSize(999), fileSize(1500), fileSize(25_000_000)]).toEqual(["0 bytes", "999 bytes", `${(1.5).toLocaleString()} KB`, "25 MB"]);
  expect([linkHost("www.a.example/x"), linkHost("https://b.example:80/"), linkHost("not a link")]).toEqual(["www.a.example", "b.example:80", ""]);
  expect(applicationName("chrome.exe")).toBe("Chrome");
});

test("recent times are relative and older ones are not", () => {
  const now = new Date(2026, 4, 10, 12, 0).getTime();
  const at = (hoursAgo: number) => copiedAt(now - hoursAgo * 3_600_000, now);
  expect(at(0)).toBe("Just now");
  expect(at(0.5)).toBe("30 min ago");
  expect(at(20)).toBe("Yesterday");
  expect(at(24 * 400)).toContain("2025");
});
