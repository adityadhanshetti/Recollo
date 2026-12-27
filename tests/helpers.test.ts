import { expect, test } from "vitest";
import { cssColor, notations } from "../src/services/colors";
import { withoutTracking } from "../src/services/links";

test("tracking parameters go and everything else stays as copied", () => {
  expect(withoutTracking("https://a.example/p?utm_source=x&id=5&fbclid=1#top")).toBe("https://a.example/p?id=5#top");
  expect(withoutTracking("https://a.example/?UTM_medium=x")).toBe("https://a.example/");
  expect(withoutTracking("https://a.example/?q=a%20b+c&gclid=")).toBe("https://a.example/?q=a%20b+c");
  for (const link of ["https://a.example/", "https://a.example/?id=5", "https://a.example/#?utm_source=x"]) {
    expect(withoutTracking(link)).toBeNull();
  }
});

test("colors convert between notations", () => {
  const values = (red: number, green: number, blue: number, alpha = 1) =>
    notations({ red, green, blue, alpha }).map((notation) => notation.value);
  expect(values(255, 0, 0)).toEqual(["#ff0000", "rgb(255 0 0)", "hsl(0 100% 50%)", "oklch(0.628 0.258 29.2)"]);
  expect(values(255, 255, 255)).toEqual(["#ffffff", "rgb(255 255 255)", "hsl(0 0% 100%)", "oklch(1 0 0)"]);
  expect(values(83, 107, 69, 0.5)[0]).toBe("#536b4580");
  expect(cssColor("cmyk(0%, 50%, 100%, 0%)")).toBe("rgb(255 128 0)");
  expect(cssColor("cmyk(100 0 0 50)")).toBe("rgb(0 128 128)");
  expect(cssColor(" #fff ")).toBe("#fff");
});
