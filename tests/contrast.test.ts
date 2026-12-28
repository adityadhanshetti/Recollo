import { expect, test } from "vitest";
import css from "../src/styles.css?raw";

type Color = [red: number, green: number, blue: number, alpha: number];

/** What Windows' own blur leaves of a white window behind the dark theme, and of a black one behind the light theme. */
const worstBackdrop = { light: 128, dark: 146 };

function parse(value: string): Color {
  const hex = /^#(..)(..)(..)$/.exec(value);
  if (hex) return [parseInt(hex[1], 16), parseInt(hex[2], 16), parseInt(hex[3], 16), 1];
  const [red, green, blue, alpha] = value.match(/[\d.]+/g)!.map(Number);
  return [red, green, blue, alpha];
}

function luminance(color: number[]): number {
  const [red, green, blue] = color.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

const over = ([red, green, blue, alpha]: Color, below: number[]) =>
  [red, green, blue].map((channel, index) => channel * alpha + below[index] * (1 - alpha));

function contrast(first: number[], second: number[]): number {
  const [high, low] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
}

test.each(["light", "dark"] as const)("text stays readable on %s glass over the worst backdrop", (theme) => {
  const pairs = [...css.matchAll(/--(?:color-)?([\w-]+): light-dark\((#\w+|rgb\([^)]+\)), (#\w+|rgb\([^)]+\))\);/g)];
  const colors = pairs.map(([, name, light, dark]) => ({ name, color: parse(theme === "light" ? light : dark) }));
  const token = (name: string) => colors.find((entry) => entry.name === name)!.color;

  const glass = over(token("glass"), Array<number>(3).fill(worstBackdrop[theme]));
  const card = over(token("card"), glass);
  const surfaces = { glass, card, side: over(token("side"), glass), raised: over(token("raised"), glass) };
  const failures: string[] = [];
  const check = (name: string, surface: string, color: Color, background: number[]) => {
    const ratio = contrast(color, background);
    if (ratio < 4.5) failures.push(`${name} on ${surface}: ${ratio.toFixed(2)}`);
  };
  for (const name of ["ink", "soft", "faint", "moss", "link", "danger"])
    for (const [surface, background] of Object.entries(surfaces)) check(name, surface, token(name), background);
  const code = colors.filter((entry) => entry.name.startsWith("code-"));
  expect(code).toHaveLength(12);
  for (const { name, color } of code) check(name, "card", color, card);
  expect(failures).toEqual([]);
});
