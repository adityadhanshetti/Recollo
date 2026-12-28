import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef } from "react";
import { Film, Rise } from "./parts";

gsap.registerPlugin(ScrollTrigger, useGSAP);

/** The film grows to the whole window while the visitor scrolls. */
export function Story() {
  const root = useRef<HTMLElement>(null);
  useGSAP(() => {
    const queries = gsap.matchMedia();
    queries.add("(min-width: 900px) and (prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo("[data-film]", { scale: 0.64, borderRadius: 28 }, { scale: 1, borderRadius: 12, ease: "none", scrollTrigger: { trigger: "[data-screen]", start: "top 85%", end: "top top", scrub: 0.5 } });
      ScrollTrigger.create({ trigger: "[data-screen]", start: "top top", end: "+=700", pin: true });
    });
    return () => queries.revert();
  }, { scope: root });

  return (
    <section id="film" ref={root} className="relative overflow-hidden bg-night">
      <div className="wrap grid items-end gap-6 pt-28 md:pt-40 lg:grid-cols-[8fr_4fr]">
        <Rise><h2 className="display max-w-[16ch] text-5xl md:text-7xl">Copy three things. Paste them where they belong</h2></Rise>
        <Rise delay={0.1}><p className="text-lichen">Windows remembers only the last thing you copied, unless you turn its history on. Recollo keeps each copy and hands it back in the program you are writing in.</p></Rise>
      </div>
      <div data-screen className="flex justify-center px-5 py-14 min-[900px]:h-screen min-[900px]:px-0 min-[900px]:pt-20 min-[900px]:pb-3">
        <div data-film className="aspect-[8/5] w-full overflow-hidden rounded-2xl min-[900px]:h-full min-[900px]:w-auto min-[900px]:max-w-full">
          <Film name="story" size={[1600, 1000]} className="h-full rounded-none" label="Three things are copied from two programs, then pasted into a letter with Alt+V and Enter" />
        </div>
      </div>
    </section>
  );
}
