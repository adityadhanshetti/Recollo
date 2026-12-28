// Drives the real app through its debugging port, with real copies. Usage: node app.mjs [recollo.exe] [screenshot folder]
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const exe = process.argv[2] ?? "D:\\Recollo\\src-tauri\\target\\debug\\recollo.exe";
const shots = process.argv[3];
const port = 9377;
const started = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 19);
const folder = mkdtempSync(join(tmpdir(), "recollo-"));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let failures = 0;
const check = (name, ok, note = "") => {
  if (!ok) failures++;
  console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(note));
};

const python = spawn("python", [join(dirname(fileURLToPath(import.meta.url)), "clipd.py")], { stdio: ["pipe", "pipe", "inherit"] });
const answers = createInterface({ input: python.stdout })[Symbol.asyncIterator]();
const clipboard = async (command) => {
  python.stdin.write(JSON.stringify(command) + "\n");
  return JSON.parse((await answers.next()).value);
};

const visible = async () => (await clipboard({ visible: "Recollo" })).visible;

class Page {
  static async open(match) {
    for (let attempt = 0; attempt < 100; attempt++) {
      const pages = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json(), () => []);
      const target = pages.find((page) => match(page.url));
      if (target) {
        const page = new Page();
        page.socket = new WebSocket(target.webSocketDebuggerUrl);
        page.waiting = new Map();
        page.socket.onmessage = ({ data }) => {
          const { id, result } = JSON.parse(data);
          page.waiting.get(id)?.(result);
        };
        await new Promise((resolve) => (page.socket.onopen = resolve));
        return page;
      }
      await wait(100);
    }
    throw new Error("page not found");
  }
  next = 1;
  send(method, params = {}) {
    const id = this.next++;
    this.socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve) => this.waiting.set(id, resolve));
  }
  async run(expression) {
    const { result, exceptionDetails } = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }
  invoke(command, args = {}) {
    return this.run(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(command)}, ${JSON.stringify(args)}).then((ok) => ({ ok }), (error) => ({ error }))`);
  }
  async until(expression, ms = 5000) {
    for (const end = Date.now() + ms; Date.now() < end; await wait(50)) if (await this.run(expression)) return true;
    return false;
  }
  click(name) {
    return this.run(`(() => { const el = [...document.querySelectorAll("button,[role=option]")].find((el) => (el.ariaLabel ?? el.textContent).startsWith(${JSON.stringify(name)})); el?.click(); return Boolean(el); })()`);
  }
  async shot(name) {
    if (!shots) return;
    await wait(350);
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(shots, `${name}.png`), Buffer.from(data, "base64"));
  }
}

let app;
const launch = (...args) => {
  app = spawn(exe, args, { env: { ...process.env, RECOLLO_DATA_DIR: join(folder, "data"), WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` } });
  return connect();
};
const connect = () =>
  Page.open((url) => !url.includes("quick.html") && url.includes("tauri.localhost")).then(async (page) => {
    await page.until(`document.readyState === "complete" && window.__TAURI_INTERNALS__ !== undefined`);
    return page;
  });
try {
  await clipboard({});
  let page = await launch();
  const history = async (query = { section: "all" }) => (await page.invoke("get_clipboard_history", { query })).ok.items;
  const has = (count) => page.until(`document.querySelectorAll("[role=option]").length === ${count}`);
  const copyAndCount = async (command, count) => {
    await clipboard(command);
    return has(count);
  };
  await wait(1000);
  check("opens its window", await visible());
  check("starts empty", await page.until(`document.body.innerText.includes("Nothing saved yet")`));
  const code = "fn main() {\n    let mut names = Vec::new();\n    println!(\"{names:?}\");\n}";
  await copyAndCount({ text: "Quarterly numbers look good. Send the summary to the team before Friday." }, 1);
  await copyAndCount({ text: code }, 2);
  await copyAndCount({ text: "https://example.com/article?id=7&utm_source=mail&fbclid=abc" }, 3);
  await copyAndCount({ text: "oklch(0.66 0.12 45)" }, 4);
  await copyAndCount({ text: "SELECT name, COUNT(*)\nFROM customers\nGROUP BY name;" }, 5);
  const file = join(folder, "report.pdf");
  writeFileSync(file, "x".repeat(2300));
  await copyAndCount({ files: [file, "C:\\gone\\old.docx"] }, 6);
  check("copies appear live", await copyAndCount({ image: [900, 500] }, 7), await history());
  check("thumbnail loads", await page.until(`document.querySelector("[id^=images-] img")?.naturalWidth === 320`));
  const columns = await page.run(`[...document.querySelectorAll("#board [role=group]")].map((group) => group.getAttribute("aria-label")).join()`);
  check("every type has its column", columns === "Text,Code,Links,Files,Media,Colors", columns);
  await page.run(`document.querySelector("[id^=images-]").click()`);
  check("full image loads", await page.until(`document.querySelector("[aria-label=Preview] img")?.naturalWidth === 900`));
  await page.shot("image");

  const items = await history();
  const id = (category) => items.find((item) => item.category === category).id;
  await page.invoke("copy_clipboard_item", { id: id("image") });
  let now = await clipboard({ get: 1 });
  check("image goes back as bitmap and PNG", now.image?.[0] === 900 && now.png, now);
  await page.invoke("copy_clipboard_item", { id: id("file") });
  now = await clipboard({ get: 1 });
  check("files go back in order", now.files?.[0] === file && now.files.length === 2, now);
  await page.invoke("copy_clipboard_item", { id: id("code") });
  await wait(400);
  check("own copies are not recorded", (await history()).every((item) => item.copyCount === 1));

  for (const [name, shot] of [["report.pdf", "files"], ["oklch", "color"], ["example.com", "link"]]) {
    await page.run(`[...document.querySelectorAll("[role=option]")].find((el) => el.textContent.includes(${JSON.stringify(name)})).click()`);
    await wait(300);
    await page.shot(shot);
  }
  check("tracking removed", await page.run(`document.body.innerText.includes("https://example.com/article?id=7\\n")`));
  await page.click("Copy Clean");
  await wait(300);
  check("clean link is copied", (await clipboard({ get: 1 })).text === "https://example.com/article?id=7");
  await page.run(`[...document.querySelectorAll("[role=option]")].find((el) => el.textContent.includes("Quarterly")).click()`);

  await page.click("Collections");
  await wait(400);
  check("collection is created", (await page.invoke("create_collection", { name: "Work" })).ok > 0);
  check("same name is refused", (await page.invoke("create_collection", { name: "work" })).error?.code === "name_taken");
  await page.invoke("create_snippet", { collectionId: 1, text: "Best regards" });
  await page.invoke("add_item_to_collection", { collectionId: 1, itemId: id("code") });
  await wait(300);
  await page.shot("collections");
  await page.click("Work");
  check("collection shows its two items", await has(2));
  await page.shot("collection");
  await page.invoke("create_collection", { name: "Two" });
  await page.invoke("create_collection", { name: "Three" });
  check("free edition stops at three collections", (await page.invoke("create_collection", { name: "Four" })).error?.code === "collection_limit");
  check("free edition refuses a longer history", (await page.invoke("update_settings", { patch: { historyLimit: 500 } })).error?.code === "history_limit");

  await page.click("Settings");
  await wait(300);
  await page.shot("settings");
  await page.run(`document.querySelector("[title='KeePass.exe']").scrollIntoView({ block: "center" })`);
  await page.shot("settings-privacy");
  const count = (await history()).length;
  await page.invoke("exclude_application", { executable: "python.exe" });
  await clipboard({ text: "from an excluded program" });
  await wait(600);
  check("excluded programs are not read", (await history()).length === count);
  check("removed items stay in the history count", (await page.invoke("get_history_overview")).ok.collections === 3);
  await page.invoke("clear_history");
  check("clearing keeps collections", (await history()).length === 2);

  await page.send("Emulation.setDeviceMetricsOverride", { width: 720, height: 480, deviceScaleFactor: 1, mobile: false });
  await page.click("All history");
  await wait(400);
  await page.shot("narrow");
  check("smallest window has no sideways scrolling", await page.run(`document.documentElement.scrollWidth <= 720`));

  spawnSync("taskkill", ["/PID", String(app.pid), "/T", "/F"]);
  await wait(500);
  page = await launch("--in-tray");
  await wait(1500);
  check("starts hidden in the tray", !(await visible()));
  check("history survives a restart", (await history()).length === 2);

  // The file dialog needs a person, so a backup is placed where the dialog step would unpack it.
  const data = join(folder, "data");
  await page.invoke("cancel_restore");
  check("restore without a backup is refused", (await page.invoke("confirm_restore")).error?.code === "invalid_backup");
  mkdirSync(join(data, "restore", "assets"), { recursive: true });
  const copy = `import sqlite3,sys; sqlite3.connect(sys.argv[1]).execute("VACUUM INTO ?", (sys.argv[2],))`;
  spawnSync("python", ["-c", copy, join(data, "recollo.db"), join(data, "restore", "recollo.db")]);
  await page.invoke("delete_clipboard_item", { id: (await history())[0].id });
  check("one item is left before the restore", (await history()).length === 1);
  void page.invoke("confirm_restore");
  const stopped = await Promise.race([new Promise((resolve) => app.once("exit", () => resolve(true))), wait(8000)]);
  check("the old process ends", stopped === true);
  page = await connect();
  check("the backup is back after the restart", (await history()).length === 2);
  check("no restore files are left", !existsSync(join(data, "restore")) && !existsSync(join(data, "replaced")));
} catch (error) {
  failures++;
  console.log("FAIL", error.message);
} finally {
  // A restore starts a new process, so every copy that began during this test is closed.
  const own = `Get-Process recollo -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq '${exe}' -and $_.StartTime -ge [datetime]'${started}' } | ForEach-Object { taskkill /PID $_.Id /T /F }`;
  spawnSync("powershell", ["-NoProfile", "-Command", own]);
  python.stdin.end();
  await wait(700);
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log("failures:", failures);
process.exit(failures ? 1 : 0);
