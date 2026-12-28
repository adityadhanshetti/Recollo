import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { useRef } from "react";
import VariableProximity from "@/bits/VariableProximity";
import { releasesPage, repository } from "./facts";
import { Bird } from "./parts";

/** The bird lands on its name and sets the slip down. */
export function Footer() {
  const root = useRef<HTMLElement>(null);
  const name = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    const queries = gsap.matchMedia();
    queries.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.timeline({ scrollTrigger: { trigger: root.current, start: "top 60%", toggleActions: "play none none reverse" } })
        .from("[data-bird]", { xPercent: 260, yPercent: -120, rotate: 16, duration: 1.1, ease: "power3.out" })
        .to("[data-bird]", { rotate: -4, duration: 0.14, ease: "power1.out" }, ">-0.1")
        .to("[data-bird]", { rotate: 0, duration: 0.4, ease: "power2.out" });
    });
    return () => queries.revert();
  }, { scope: root });

  return (
    <footer ref={root} className="overflow-hidden bg-night pt-24">
      <div className="wrap">
        <div className="flex flex-wrap justify-between gap-10 text-[15px]">
          <p className="max-w-[22rem] text-lichen">Copy any text on this page. The bird takes it to the demo, and it never leaves your browser.</p>
          <ul className="grid grid-cols-2 gap-x-12 gap-y-3 text-lichen">
            {[["Source on GitHub", repository], ["Release notes", releasesPage], ["Privacy and data", `${repository}/blob/main/docs/privacy.md`], ["Report a problem", `${repository}/issues`]].map(([name, href]) => <li key={name}><a href={href} className="transition-colors hover:text-bone">{name}</a></li>)}
          </ul>
        </div>
        <div ref={name} className="@container relative mt-40 md:mt-64">
          <div data-bird className="absolute right-[1.5%] bottom-[61%] z-10 w-[17%]"><Bird className="w-full" /></div>
          <p aria-hidden="true" className="-mb-[0.16em] [font-stretch:82%] text-[40.5cqw] leading-[0.86] font-medium tracking-[-0.04em] whitespace-nowrap text-perch">
            <VariableProximity label="Recollo" containerRef={name} radius={260} falloff="gaussian" fromFontVariationSettings="'wght' 500" toFontVariationSettings="'wght' 700" />
          </p>
        </div>
      </div>
    </footer>
  );
}
