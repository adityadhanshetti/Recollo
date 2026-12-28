export interface Rgb {
  red: number;
  green: number;
  blue: number;
  alpha: number;
}

/** Notations that CSS does not have are converted before the browser sees them. */
export function cssColor(text: string): string {
  const packed = /^Color\(\s*0x([0-9a-f]{2})?([0-9a-f]{6})\s*\)$/i.exec(text.trim());
  if (packed) return `#${packed[2]}${packed[1] ?? ""}`;
  const named = /^(?:UIColor|NSColor|Color)\((.+)\)$/.exec(text.trim());
  if (named) {
    const [red, green, blue, alpha = 1] = named[1].split(",").map((part) => parseFloat(part.split(":")[1]));
    return `rgb(${[red, green, blue].map((value) => Math.round(value * 255)).join(" ")} / ${alpha})`;
  }
  const hsv = /^hs[vb]\((.+)\)$/i.exec(text.trim());
  if (hsv) {
    const [hue, saturation, value] = hsv[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
    // HWB measures the same thing: how much white and how much black is mixed in.
    return `hwb(${hue} ${((100 - saturation) * value) / 100}% ${100 - value}%)`;
  }
  const cmyk = /^(?:device-)?cmyk\((.+)\)$/i.exec(text.trim());
  if (!cmyk) return text.trim();
  const [cyan, magenta, yellow, key] = cmyk[1]
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map((part) => Math.min(Math.max(part.endsWith("%") ? parseFloat(part) / 100 : parseFloat(part) > 1 ? parseFloat(part) / 100 : parseFloat(part), 0), 1));
  const channel = (ink: number) => Math.round(255 * (1 - ink) * (1 - key));
  return `rgb(${channel(cyan)} ${channel(magenta)} ${channel(yellow)})`;
}

/** Lets the browser draw one pixel, which understands every notation that CSS has. */
export function readColor(text: string): Rgb | null {
  const color = cssColor(text);
  if (!CSS.supports("color", color)) return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
  return { red, green, blue, alpha: Math.round((alpha / 255) * 100) / 100 };
}

export function notations(color: Rgb): { name: string; value: string }[] {
  const { red, green, blue, alpha } = color;
  const channels = [red, green, blue];
  const hex = (value: number) => value.toString(16).padStart(2, "0");
  const opacity = alpha < 1 ? ` / ${alpha}` : "";
  return [
    { name: "Hex", value: `#${channels.map(hex).join("")}${alpha < 1 ? hex(Math.round(alpha * 255)) : ""}` },
    { name: "RGB", value: `rgb(${channels.join(" ")}${opacity})` },
    { name: "HSL", value: `hsl(${hsl(channels)}${opacity})` },
    { name: "OKLCH", value: `oklch(${oklch(channels)}${opacity})` },
    { name: "CMYK", value: `cmyk(${cmyk(channels)})` },
    { name: "Swift", value: `Color(${["red", "green", "blue"].map((name, index) => `${name}: ${Number((channels[index] / 255).toFixed(3))}`).join(", ")})` },
  ];
}

function cmyk(channels: number[]): string {
  const lightest = Math.max(...channels);
  const inks = channels.map((channel) => (lightest === 0 ? 0 : 1 - channel / lightest));
  return [...inks, 1 - lightest / 255].map((ink) => `${Math.round(ink * 100)}%`).join(", ");
}

function hsl(channels: number[]): string {
  const [red, green, blue] = channels.map((value) => value / 255);
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const range = max - min;
  const lightness = (max + min) / 2;
  const saturation = range === 0 ? 0 : range / (1 - Math.abs(2 * lightness - 1));
  let hue = 0;
  if (range > 0) {
    if (max === red) hue = ((green - blue) / range + 6) % 6;
    else if (max === green) hue = (blue - red) / range + 2;
    else hue = (red - green) / range + 4;
  }
  return `${Math.round(hue * 60)} ${Math.round(saturation * 100)}% ${Math.round(lightness * 100)}%`;
}

/** Matrices from the OKLab definition by Björn Ottosson. */
function oklch(channels: number[]): string {
  const [r, g, b] = channels.map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const chroma = Math.hypot(a, bb);
  const hue = chroma < 0.0005 ? 0 : ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
  return `${Number(lightness.toFixed(3))} ${Number(chroma.toFixed(3))} ${Number(hue.toFixed(1))}`;
}
