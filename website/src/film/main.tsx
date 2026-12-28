import "@fontsource-variable/instrument-sans/wdth.css";
import "@fontsource-variable/jetbrains-mono";
import { gsap } from "gsap";
import { createRoot } from "react-dom/client";
import "./film.css";

/* The set for the product videos. The popup and the window are Recollo's own interface with made-up data. Only used while recording. */

const film = new URLSearchParams(location.search).get("film") ?? "story";
const theme = new URLSearchParams(location.search).get("theme") ?? "dark";
const wait = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));
const $ = <Kind extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<Kind>(selector)!;
const frame = () => $<HTMLIFrameElement>("iframe").contentWindow!;
const inner = () => frame().document;

const Bird = () => (
  <svg viewBox="0 0 64 64" className="bird"><rect width="64" height="64" rx="15" fill="#b7c9a4" /><g transform="translate(6.36 2.96) scale(.82)"><path fill="#e39a4b" d="M50.6 25.6 61 27.2a2.3 2.3 0 0 1 1.900 2.600l-1.700 11.200a2.300 2.300 0 0 1-2.600 1.900l-8.900-1.400a2.300 2.300 0 0 1-1.900-2.600l1.700-11.700Z" /><path fill="#1f2a1c" d="M21.500 23a12.500 12.500 0 0 1 24.200-4.300L58.600 24a1.250 1.250 0 0 1-.3 2.400L46.300 29C45.500 42 38 51 26 51h-5L6.300 61.300a2 2 0 0 1-2.900-.5L1.200 57.200a2 2 0 0 1 .4-2.500L15.500 41c4-4.500 6-10 6-18Z" /><path fill="#fbf9f2" d="M44.600 33.500C42.700 42 36.500 47.100 27.500 47.100c-1.600 0-2-1.600-.9-2.600C30.400 41 32.500 38 33.200 33.900c.2-1.300 1-2 2.200-2.200l7.200-.9c1.600-.2 2.400.9 2 2.700Z" /><circle cx="36.500" cy="20.500" r="2.300" fill="#fbf9f2" /></g></svg>
);
const Pointer = () => <svg id="pointer" viewBox="0 0 24 24" width="30"><path d="M5 2.500v17l4.600-4.300 2.900 6.600 3-1.300-2.900-6.500 6.300-.4Z" fill="#fff" stroke="#111" strokeWidth="1.200" strokeLinejoin="round" /></svg>;

function Set() {
  const isStory = film === "story";
  return (
    <main className={`${film} ${theme}`} style={{ backgroundImage: `url(/demo/wallpaper${theme === "light" ? "-day" : ""}.webp)` }}>
      {isStory && (
        <>
          <section className="win paper" style={{ left: 84, top: 76, width: 760, height: 760 }}>
            <header><i /><b>Weekend in the hills</b></header>
            <article>
              <h1>Weekend in the hills</h1>
              <p>Everyone, here is the plan. Pack light and bring something warm.</p>
              <p className="slot"><span className="label">Getting there</span><span id="slot-text" /><span id="caret" /></p>
              <p className="slot"><span className="label">Where we sleep</span><span id="slot-hut" /></p>
              <div id="slot-pictures" />
            </article>
          </section>
          <section className="win" style={{ left: 896, top: 76, width: 620, height: 330 }}>
            <header><i /><b>Trip messages</b></header>
            <article className="dark">
              <p>Tickets are booked. <mark id="copy-1">Train leaves at 9:30 from platform 4</mark>, so meet by the clock at nine.</p>
              <p><mark id="copy-2">The hut has eight beds, a wood stove and no phone signal. Bring cash for the key deposit.</mark></p>
            </article>
          </section>
          <section className="win" style={{ left: 956, top: 440, width: 560, height: 396 }}>
            <header><i /><b>pack.js</b></header>
            <pre className="dark"><mark id="copy-3">{"function packList(days, isWinter) {\n  const base = ['map', 'water', 'torch'];\n  const extra = isWinter\n    ? ['gloves', 'stove']\n    : [];\n  return [...base, ...extra];\n}"}</mark></pre>
          </section>
          <nav><Bird /><span id="saved">Saved</span></nav>
        </>
      )}
      <div id="pop" className={film === "window" ? "app" : "popup"}><iframe src={`/${film === "window" ? "window" : "popup"}.html?theme=${theme}`} /></div>
      <div id="keys" />
      <Pointer />
    </main>
  );
}

createRoot($("#root")).render(<Set />);

/** Large keycaps show what is pressed, as in a screencast. */
async function press(...keys: string[]) {
  const box = $("#keys");
  box.innerHTML = keys.map((key) => `<kbd>${key}</kbd>`).join("");
  gsap.killTweensOf(box);
  gsap.fromTo(box, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.18, ease: "power3.out" });
  gsap.fromTo("#keys kbd", { y: 0 }, { y: 5, duration: 0.1, delay: 0.16, yoyo: true, repeat: 1, stagger: 0.03 });
  gsap.to(box, { opacity: 0, duration: 0.3, delay: 0.85 });
  await wait(0.28);
}
const key = (name: string, options: KeyboardEventInit = {}, type = "keydown") =>
  inner().activeElement?.dispatchEvent(new (frame() as unknown as typeof globalThis).KeyboardEvent(type, { key: name, bubbles: true, cancelable: true, ...options }));
async function arrow(name: string, times = 1) {
  const sign = { ArrowRight: "→", ArrowLeft: "←", ArrowDown: "↓", ArrowUp: "↑" }[name]!;
  for (let i = 0; i < times; i++) {
    void press(sign);
    await wait(0.12);
    key(name);
    await wait(0.42);
  }
}
async function type(text: string) {
  const input = inner().querySelector("input")!;
  const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!;
  for (let end = 1; end <= text.length; end++) {
    set.call(input, text.slice(0, end));
    input.dispatchEvent(new (frame() as unknown as typeof globalThis).Event("input", { bubbles: true }));
    await wait(0.13);
  }
}
async function clear(length: number) {
  const input = inner().querySelector("input")!;
  const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!;
  for (let end = length - 1; end >= 0; end--) {
    set.call(input, input.value.slice(0, end));
    input.dispatchEvent(new (frame() as unknown as typeof globalThis).Event("input", { bubbles: true }));
    await wait(0.06);
  }
}
async function open() {
  await press("Alt", "V");
  frame().postMessage({ toRecollo: { type: "open", focus: true } }, location.origin);
  await gsap.fromTo("#pop", { autoAlpha: 0, scale: 0.975, y: 10 }, { autoAlpha: 1, scale: 1, y: 0, duration: 0.24, ease: "power3.out" });
  await wait(0.5);
}
const close = () => gsap.to("#pop", { autoAlpha: 0, scale: 0.985, duration: 0.14, ease: "power2.in" });
const move = (x: number, y: number, duration = 0.7) => gsap.to("#pointer", { x, y, duration, ease: "power2.inOut" });

async function copy(id: string) {
  const mark = $(id);
  const box = mark.getBoundingClientRect();
  await move(box.left - 4, box.top + 8, 0.55);
  move(Math.min(box.right - 12, 1490), box.bottom - 14, 0.5);
  await gsap.fromTo(mark, { backgroundSize: "0% 100%" }, { backgroundSize: "100% 100%", duration: 0.5, ease: "power1.inOut" });
  await press("Ctrl", "C");
  // The amber slip from the logo carries the copy to the tray.
  const slip = document.createElement("div");
  slip.className = "slip";
  $("main").append(slip);
  const home = $("nav .bird").getBoundingClientRect();
  gsap.set(slip, { x: box.left + box.width / 2, y: box.top + box.height / 2 });
  gsap.to(slip, { x: home.left + 20, duration: 0.62, ease: "power1.in" });
  gsap.to(slip, { y: home.top + 8, duration: 0.62, ease: "back.in(1.4)" });
  gsap.to(slip, { rotate: 200, scale: 0.45, duration: 0.62, ease: "power1.in", onComplete: () => slip.remove() });
  await wait(0.62);
  gsap.fromTo("nav .bird", { scale: 1.22 }, { scale: 1, duration: 0.35, ease: "power3.out" });
  gsap.fromTo("#saved", { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.3, delay: 0.7 });
  gsap.to(mark, { backgroundSize: "0% 100%", duration: 0.01, delay: 0.25 });
  await wait(0.25);
}
/** Presses Enter in the popup and returns what the popup hands over, so the film shows exactly what was selected. */
async function choose() {
  const answer = new Promise<{ text: string; images: string[] }>((resolve) => {
    const receive = ({ data }: MessageEvent) => {
      if (data?.recollo?.type !== "paste") return;
      removeEventListener("message", receive);
      resolve(data.recollo);
    };
    addEventListener("message", receive);
  });
  await press("Enter");
  key("Enter");
  const chosen = await answer;
  close();
  return chosen;
}
async function paste(target: string) {
  const { text } = await choose();
  await wait(0.16);
  const slot = $(target);
  slot.textContent = text;
  gsap.fromTo(slot, { backgroundColor: "rgba(227,154,75,.55)" }, { backgroundColor: "rgba(227,154,75,0)", duration: 1.3, ease: "power1.out" });
  $("#caret").remove();
  const caret = Object.assign(document.createElement("span"), { id: "caret" });
  slot.after(caret);
}
async function hold(seconds: number) {
  const box = $("#keys");
  gsap.killTweensOf(box);
  box.innerHTML = "<kbd>Alt</kbd>";
  gsap.fromTo(box, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.18 });
  gsap.set("#keys kbd", { y: 5 });
  key("Alt", { altKey: true });
  await wait(seconds);
  key("Alt", {}, "keyup");
  gsap.to(box, { opacity: 0, duration: 0.2 });
  await wait(0.35);
}
/** Finds a control in the window by its text and clicks it with the drawn pointer. */
async function click(test: (element: HTMLElement) => boolean, dx = 0.5) {
  const target = [...inner().querySelectorAll<HTMLElement>("button, [role=option], a")].find(test);
  if (!target) throw new Error("nothing to click");
  const box = target.getBoundingClientRect();
  const at = $("iframe").getBoundingClientRect();
  await move(at.left + box.left + Math.min(box.width * dx, 160), at.top + box.top + box.height / 2, 0.6);
  gsap.fromTo("#pointer", { scale: 0.82 }, { scale: 1, duration: 0.25 });
  target.click();
}
const says = (text: string) => (element: HTMLElement) => (element.innerText || element.ariaLabel || "").includes(text);

const films: Record<string, () => Promise<void>> = {
  story: async () => {
    gsap.set("#pointer", { x: 760, y: 560 });
    await wait(0.5);
    await copy("#copy-3");
    await copy("#copy-2");
    await copy("#copy-1");
    await move(560, 300, 0.45);
    await open();
    await wait(1.3);
    await paste("#slot-text");
    await wait(0.9);
    await open();
    await wait(0.5);
    await arrow("ArrowRight");
    await arrow("ArrowUp");
    await wait(0.6);
    await paste("#slot-hut");
    await wait(0.8);
    await open();
    await arrow("ArrowRight", 5);
    await arrow("ArrowUp");
    await wait(0.5);
    const { images } = await choose();
    await wait(0.15);
    $("#slot-pictures").innerHTML = images.map((source) => `<img src="${source}">`).join("");
    await gsap.fromTo("#slot-pictures img", { opacity: 0, y: 10 }, { opacity: 1, y: 0, stagger: 0.06, duration: 0.4 });
    await wait(1.6);
  },
  preview: async () => {
    gsap.set("#pointer", { autoAlpha: 0 });
    await open();
    await arrow("ArrowRight", 2);
    await arrow("ArrowUp", 3);
    await hold(1.9);
    await arrow("ArrowRight", 3);
    await arrow("ArrowUp");
    await hold(1.9);
    await arrow("ArrowRight", 1);
    await hold(1.6);
    await wait(0.4);
    key("Escape");
  },
  search: async () => {
    gsap.set("#pointer", { autoAlpha: 0 });
    await open();
    await wait(0.2);
    await type("hut");
    await wait(1.4);
    await arrow("ArrowRight", 1);
    await wait(0.6);
    await clear(3);
    await type("pdf");
    await wait(1.4);
    await clear(3);
    await wait(0.8);
  },
  window: async () => {
    gsap.set("#pointer", { x: 700, y: 520 });
    gsap.set("#pop", { autoAlpha: 1 });
    await wait(0.6);
    await click(says("eight beds"));
    await wait(1.1);
    await click(says("Images"), 0.4).catch(() => click(says("Media"), 0.4));
    await wait(1.1);
    await click(says("Colors"), 0.4);
    await wait(1);
    await click(says("Collections"), 0.4);
    await wait(0.9);
    await click(says("Winter trip"));
    await wait(1.4);
  },
};

const ready = Promise.all([
  document.fonts.ready,
  new Promise((resolve) => $("main") ? resolve(0) : requestAnimationFrame(resolve)),
  new Promise<void>((resolve) => addEventListener("message", ({ data }) => data?.recollo?.type === "ready" && resolve())),
]);
Object.assign(window, {
  prepare: async () => {
    await ready;
    if (film !== "window") frame().postMessage({ toRecollo: { type: "open", focus: true } }, location.origin);
    await wait(1);
  },
  play: () => films[film](),
  photograph: async () => {
    gsap.set("#pointer, #keys", { display: "none" });
    gsap.set("#pop", { autoAlpha: 1 });
    if (film === "window") [...inner().querySelectorAll<HTMLElement>("[role=option]")].find(says("3 files") )?.click();
    await wait(1);
  },
});
