import type { Category } from "../../../src/types";

export interface Sample {
  category: Category;
  text: string;
  language?: string;
  app: string;
  isPinned?: boolean;
  copies?: number;
}

const files = (...names: string[]) => names.map((name) => `C:\\Users\\you\\Documents\\${name}`).join("\n");
const pictures = (...names: string[]) => names.map((name) => `C:\\Users\\you\\Pictures\\${name}.jpg`).join("\n");

/** Newest first. Everything here is made up. */
export const samples: Sample[] = [
  { category: "text", text: "Train leaves at 9:30 from platform 4", app: "chrome.exe" },
  { category: "color", text: "#E9A75C", app: "Figma.exe" },
  { category: "code", text: "function packList(days, isWinter) {\n  const base = ['map', 'water', 'torch'];\n  const extra = isWinter ? ['gloves', 'stove'] : [];\n  return [...base, ...extra].slice(0, days * 3);\n}", language: "javascript", app: "Code.exe" },
  { category: "link", text: "https://www.nationalrail.co.uk/plan-a-journey/?utm_source=newsletter&utm_medium=email&utm_campaign=winter", app: "chrome.exe" },
  { category: "image", text: pictures("ridge", "lake", "forest"), app: "explorer.exe" },
  { category: "file", text: files("route plan.pdf", "budget 2027.xlsx", "packing list.docx"), app: "explorer.exe" },
  { category: "text", text: "The hut has eight beds, a wood stove and no phone signal. Bring cash for the key deposit.", app: "chrome.exe", copies: 2 },
  { category: "color", text: "rgb(83, 107, 69)", app: "Figma.exe", isPinned: true },
  { category: "code", text: "SELECT hut, COUNT(*) AS nights\nFROM bookings\nWHERE season = 'winter'\nGROUP BY hut\nORDER BY nights DESC;", language: "sql", app: "Code.exe" },
  { category: "link", text: "https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/oklch", app: "chrome.exe" },
  { category: "image", text: pictures("dunes"), app: "explorer.exe" },
  { category: "text", text: "Kind regards,\nThe Hill Club", app: "WINWORD.EXE", isPinned: true, copies: 14 },
  { category: "file", text: files("contract signed.pdf"), app: "explorer.exe" },
  { category: "color", text: "oklch(0.72 0.09 210)", app: "chrome.exe" },
  { category: "code", text: ".trail {\n  color: var(--moss);\n  border-left: 2px solid;\n  padding-left: 1rem;\n}", language: "css", app: "Code.exe" },
  { category: "image", text: pictures("harbor"), app: "explorer.exe" },
  { category: "link", text: "https://github.com/adityadhanshetti/Recollo", app: "chrome.exe", isPinned: true },
  { category: "text", text: "Order number 48-2207, ready to collect after Thursday", app: "OUTLOOK.EXE" },
  { category: "file", text: files("meeting notes.txt"), app: "explorer.exe" },
  { category: "color", text: "hsl(173, 40%, 34%)", app: "Code.exe" },
  { category: "code", text: "import csv\n\nwith open('huts.csv') as file:\n    for row in csv.DictReader(file):\n        print(row['name'], row['beds'])", language: "python", app: "Code.exe" },
  { category: "image", text: pictures("hill"), app: "explorer.exe" },
  { category: "link", text: "https://en.wikipedia.org/wiki/Eurasian_magpie", app: "chrome.exe" },
  { category: "text", text: "Two tablespoons of cocoa, one of sugar, a pinch of salt, 300 ml of milk", app: "chrome.exe" },
  { category: "file", text: files("setup.py"), app: "explorer.exe" },
  { category: "color", text: "#7C4A2F", app: "Figma.exe" },
];
