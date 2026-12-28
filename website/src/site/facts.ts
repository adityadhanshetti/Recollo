const releases = "https://github.com/adityadhanshetti/Recollo/releases";
export const repository = "https://github.com/adityadhanshetti/Recollo";
export const releasesPage = releases;

const installer = (version: string) => `${releases}/download/v${version}/Recollo_${version}_x64-setup.exe`;

export const versions = [
  { version: "0.3.1", released: "29 Dec 2026", news: "The popup can be moved, and reopens where you left it", size: "4.3 MB" },
  { version: "0.3.0", released: "29 Dec 2026", news: "Frosted glass windows and the magpie logo", size: "4.3 MB" },
  { version: "0.2.0", released: "29 Dec 2026", news: "A column for each type, hold to preview, video and sound, link cleaning", size: "4.2 MB" },
  { version: "0.1.2", released: "29 Dec 2026", news: "Every picture and file of a copy is shown", size: "4.2 MB" },
  { version: "0.1.1", released: "29 Dec 2026", news: "Copied picture files appear with the images", size: "4.2 MB" },
  { version: "0.1.0", released: "28 Dec 2026", news: "First version", size: "3.8 MB" },
].map((entry) => ({ ...entry, href: installer(entry.version) }));

export const latest = versions[0];
export const checksum = "74d2851da117fc2230fab06d933afd1d5acee4a33a10bdfcc162c1cb63e67265";

export const shortcuts: [keys: string[], action: string][] = [
  [["Alt", "V"], "Open or close the popup"],
  [["Enter"], "Paste into the program you came from"],
  [["Shift", "Enter"], "Paste without formatting"],
  [["Alt"], "Hold to see the whole item"],
  [["Tab"], "Go to the next column"],
  [["Ctrl", "P"], "Pin or unpin"],
  [["Ctrl", "H"], "Show or hide the History column"],
  [["Delete"], "Delete the item"],
  [["Esc"], "Close"],
];

export const media = (name: string) => `${import.meta.env.BASE_URL}media/${name}`;
