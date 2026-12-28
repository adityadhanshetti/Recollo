// Records the product videos and photos from the film set into public/media.
// Needs `npm run dev` in another terminal, Microsoft Edge, and ffmpeg (its path in FFMPEG, or on the PATH).
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const sizes = { story: [1600, 1000], preview: [1280, 800], search: [1280, 800], window: [1440, 900] };
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(sizes);
const out = "public/media";
mkdirSync(out, { recursive: true });
const ffmpeg = (...args) => {
  const { status, stderr } = spawnSync(process.env.FFMPEG ?? "ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...args], { encoding: "utf8" });
  if (status !== 0) throw new Error(stderr);
};

const browser = await chromium.launch({ channel: "msedge" });
await Promise.all(wanted.map(async (film) => {
  const [width, height] = sizes[film];
  const page = await browser.newPage({ viewport: { width, height } });
  page.on("pageerror", (error) => console.log(film, String(error)));
  await page.goto(`http://localhost:4180/film.html?film=${film}`);
  await page.evaluate(() => window.prepare());
  const folder = mkdtempSync(join(tmpdir(), "recollo-film-"));
  const frames = [];
  const client = await page.context().newCDPSession(page);
  client.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    const name = `${String(frames.length).padStart(5, "0")}.jpg`;
    writeFileSync(join(folder, name), Buffer.from(data, "base64"));
    frames.push([name, metadata.timestamp]);
    void client.send("Page.screencastFrameAck", { sessionId });
  });
  await client.send("Page.startScreencast", { format: "jpeg", quality: 96, maxWidth: width, maxHeight: height });
  await page.evaluate(() => window.play());
  await client.send("Page.stopScreencast");
  const list = frames.map(([name, at], i) => `file '${name}'\nduration ${Math.max(0.001, (frames[i + 1]?.[1] ?? at + 0.05) - at).toFixed(4)}`).join("\n");
  writeFileSync(join(folder, "list.txt"), `${list}\nfile '${frames.at(-1)[0]}'\n`);
  const input = ["-f", "concat", "-safe", "0", "-i", join(folder, "list.txt"), "-vf", "fps=30,scale=in_range=full:out_range=limited:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p", "-an", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"];
  ffmpeg(...input, "-c:v", "libx264", "-preset", "slow", "-crf", "23", "-movflags", "+faststart", `${out}/${film}.mp4`);
  const seconds = frames.at(-1)[1] - frames[0][1];
  ffmpeg("-ss", String(seconds * { story: 0.62, preview: 0.35, search: 0.4, window: 0.2 }[film]), "-i", `${out}/${film}.mp4`, "-frames:v", "1", "-quality", "82", `${out}/${film}.webp`);
  console.log(film, `${seconds.toFixed(1)} s`, `${frames.length} frames`);
  rmSync(folder, { recursive: true });
}));
// Photos of both windows in both themes.
if (process.argv.length === 2) {
  await Promise.all(["light", "dark"].flatMap((theme) => ["window", "preview"].map(async (film) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
    await page.goto(`http://localhost:4180/film.html?film=${film}&theme=${theme}`);
    await page.evaluate(() => window.prepare());
    await page.evaluate(() => window.photograph());
    const png = join(tmpdir(), `recollo-${film}-${theme}.png`);
    await page.screenshot({ path: png });
    ffmpeg("-i", png, "-quality", "84", `${out}/photo-${film === "window" ? "window" : "popup"}-${theme}.webp`);
    rmSync(png);
  })));
}
await browser.close();
