import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Key } from "./parts";

type Pasted = { id: number; text: string; images: string[]; isMono: boolean };

/** A small desktop with Recollo's real popup on it. Whatever is chosen there lands in the note. */
export function Desk() {
  const desk = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [isOpen, setIsOpen] = useState(true);
  const [pasted, setPasted] = useState<Pasted[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const waiting = useRef<string[]>([]);
  const isReady = useRef(false);

  const send = useCallback((message: object) => frame.current?.contentWindow?.postMessage({ toRecollo: message }, location.origin), []);
  const open = useCallback(() => {
    setIsOpen(true);
    send({ type: "open", focus: true });
    frame.current?.focus({ preventScroll: true });
  }, [send]);

  // The demo is a page of its own, so it waits until the site has been drawn.
  useEffect(() => {
    const start = () => setIsLoaded(true);
    const idle = window.requestIdleCallback?.(start, { timeout: 1500 });
    const fallback = idle === undefined ? setTimeout(start, 400) : undefined;
    return () => {
      if (idle !== undefined) cancelIdleCallback(idle);
      clearTimeout(fallback);
    };
  }, []);

  useEffect(() => {
    const receive = ({ origin, data }: MessageEvent) => {
      const message = data?.recollo;
      if (origin !== location.origin || !message) return;
      if (message.type === "ready") {
        isReady.current = true;
        waiting.current.splice(0).forEach((text) => send({ type: "copy", text }));
      }
      if (message.type === "close") setIsOpen(false);
      if (message.type === "paste") {
        setIsOpen(false);
        setPasted((all) => [...all.slice(-2), { id: Date.now(), text: message.images.length ? "" : message.text, images: message.images, isMono: ["code", "color"].includes(message.category) }]);
      }
    };
    const pressed = (event: KeyboardEvent) => {
      if (!event.altKey || event.code !== "KeyV") return;
      event.preventDefault();
      const box = desk.current!.getBoundingClientRect();
      if (box.top < 0 || box.bottom > innerHeight + 80) desk.current!.scrollIntoView({ block: "center" });
      open();
    };
    const copied = (event: Event) => {
      const text = (event as CustomEvent<string>).detail;
      if (isReady.current) send({ type: "copy", text });
      else waiting.current.push(text);
    };
    window.addEventListener("message", receive);
    window.addEventListener("keydown", pressed);
    window.addEventListener("recollo-copy", copied);
    return () => {
      window.removeEventListener("message", receive);
      window.removeEventListener("keydown", pressed);
      window.removeEventListener("recollo-copy", copied);
    };
  }, [open, send]);

  return (
    <div ref={desk} id="demo" className="relative h-[600px] overflow-hidden rounded-t-2xl bg-wing bg-cover bg-[50%_70%] md:h-[680px]" style={{ backgroundImage: `url(${import.meta.env.BASE_URL}demo/wallpaper.webp)` }}>
      <section aria-label="Demo note" className="absolute inset-x-4 top-4 bottom-20 overflow-hidden rounded-xl bg-paper text-ink md:inset-x-auto md:top-10 md:left-10 md:w-[560px]">
        <div className="flex h-full flex-col justify-end overflow-hidden p-6 md:justify-start md:p-10">
          <h3 className="display text-3xl">Notes</h3>
          <p className="mt-3 text-bark">Choose something in Recollo and it is pasted here.</p>
          <div className="mt-5 space-y-4" aria-live="polite">
            <AnimatePresence initial={false}>
              {pasted.map((one) => (
                <motion.div key={one.id} initial={{ backgroundColor: "rgba(233,167,92,.6)" }} animate={{ backgroundColor: "rgba(233,167,92,0)" }} exit={{ opacity: 0 }} transition={{ duration: 1.4 }} className="rounded-md">
                  {one.images.length > 0 ? (
                    <div className="flex gap-2">{one.images.map((source) => <img key={source} src={source} alt="Pasted landscape" className="h-24 min-w-0 flex-1 rounded-md object-cover" />)}</div>
                  ) : (
                    <p className={`line-clamp-6 break-words whitespace-pre-wrap ${one.isMono ? "font-mono text-sm leading-6" : ""}`}>{one.text}</p>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      </section>

      <motion.div
        initial={false}
        animate={isOpen ? { opacity: 1, scale: 1, y: 0, visibility: "visible" } : { opacity: 0, scale: 0.98, y: 8, transitionEnd: { visibility: "hidden" } }}
        transition={{ duration: 0.2 }}
        className="glass-popup absolute inset-x-2 top-16 h-[440px] overflow-hidden rounded-[14px] md:inset-x-auto md:top-28 md:right-8 md:left-24 md:h-[500px]"
      >
        {isLoaded && <iframe ref={frame} src={`${import.meta.env.BASE_URL}popup.html?theme=dark`} title="Recollo popup, live demo" className="block size-full" />}
      </motion.div>

      <div className="absolute inset-x-0 bottom-5 flex justify-center px-4">
        <AnimatePresence mode="wait" initial={false}>
          {isOpen ? (
            <motion.p key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="rounded-lg bg-night/80 px-4 py-1.5 text-center text-sm text-lichen">
              This is Recollo's real interface with sample data. Click an item to paste it
            </motion.p>
          ) : (
            <motion.button key="open" type="button" onClick={open} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="flex items-center gap-2 rounded-xl bg-night/80 py-2 pr-4 pl-2 text-[15px]">
              <Key>Alt</Key>
              <Key>V</Key>
              <span className="ml-2">Open the popup again</span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
