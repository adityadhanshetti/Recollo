import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Code2, FileText, Image, Link2, Palette, Type } from "lucide-react";
import { useRef, type ReactNode } from "react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const card = "rounded-xl border hairline bg-wing px-4 py-3 text-[14px] leading-5 shadow-[0_12px_30px_rgb(0_0_0/.35)]";
const Words = ({ children }: { children: ReactNode }) => <div className={card}>{children}</div>;
const Code = ({ children }: { children: ReactNode }) => <pre className={`${card} overflow-hidden font-mono text-xs leading-5 text-lichen max-md:whitespace-pre-wrap`}>{children}</pre>;
const Address = ({ name, children }: { name: string; children: string }) => (
  <div className={card}><p className="truncate font-medium">{name}</p><p className="truncate text-[13px] text-[#a9c8dd]">{children}</p></div>
);
const Document = ({ kind, color, children }: { kind: string; color: string; children: string }) => (
  <div className={`${card} flex items-center gap-3`}>
    <span className="grid h-11 w-9 flex-none place-items-end rounded-[5px] bg-paper pb-1"><span className="w-full py-0.5 text-center text-[9px] leading-3 font-semibold text-white" style={{ background: color }}>{kind}</span></span>
    <span className="min-w-0 break-words">{children}</span>
  </div>
);
const Photo = ({ name }: { name: string }) => <img src={`${import.meta.env.BASE_URL}demo/${name}.webp`} alt="" loading="lazy" className="aspect-4/3 w-full rounded-xl object-cover shadow-[0_12px_30px_rgb(0_0_0/.35)]" />;
const Swatch = ({ children }: { children: string }) => (
  <div className={`${card} flex items-center gap-3 font-mono text-xs`}><span className="size-9 flex-none rounded-lg" style={{ background: children }} />{children}</div>
);

const columns = [
  { name: "Text", Icon: Type, items: [<Words>Train leaves at 9:30 from platform 4</Words>, <Words>Order number 48-2207, ready to collect after Thursday</Words>, <Words>Kind regards,<br />The Hill Club</Words>] },
  { name: "Code", Icon: Code2, items: [<Code>{"SELECT hut, COUNT(*)\nFROM bookings\nGROUP BY hut;"}</Code>, <Code>{".trail {\n  color: var(--moss);\n}"}</Code>] },
  { name: "Links", Icon: Link2, items: [<Address name="Oklch">developer.mozilla.org/oklch</Address>, <Address name="Eurasian magpie">en.wikipedia.org/wiki/Eurasian_magpie</Address>, <Address name="Recollo">github.com/adityadhanshetti/Recollo</Address>] },
  { name: "Files", Icon: FileText, items: [<Document kind="PDF" color="#a8503c">route plan.pdf</Document>, <Document kind="XLSX" color="#4b7a4a">budget 2027.xlsx</Document>, <Document kind="DOCX" color="#44698c">packing list.docx</Document>] },
  { name: "Media", Icon: Image, items: [<Photo name="dunes" />, <Photo name="lake" />] },
  { name: "Colors", Icon: Palette, items: [<Swatch>#E9A75C</Swatch>, <Swatch>rgb(83 107 69)</Swatch>, <Swatch>#5AA9B8</Swatch>, <Swatch>#7C4A2F</Swatch>] },
];

/** A heap of copies that sorts itself into Recollo's columns while the visitor scrolls. */
export function Sorting() {
  const root = useRef<HTMLElement>(null);

  useGSAP(() => {
    const queries = gsap.matchMedia();
    queries.add("(min-width: 900px) and (prefers-reduced-motion: no-preference)", () => {
      const cards = gsap.utils.toArray<HTMLElement>("[data-card]");
      const stage = root.current!.querySelector<HTMLElement>("[data-stage]")!;
      // The same heap on every visit.
      const chance = gsap.utils.wrap([0.12, 0.83, 0.41, 0.67, 0.05, 0.92, 0.3, 0.58, 0.76, 0.22, 0.49, 0.97, 0.36]);
      const place = (element: HTMLElement, index: number) => {
        const box = stage.getBoundingClientRect();
        const own = element.getBoundingClientRect();
        return {
          x: box.left + box.width * (0.1 + 0.8 * chance(index)) - own.left - own.width / 2,
          y: box.top + box.height * (0.14 + 0.66 * chance(index * 5 + 3)) - own.top - own.height / 2,
        };
      };
      const heap = cards.map(place);
      const timeline = gsap.timeline({ defaults: { ease: "power3.inOut" }, scrollTrigger: { trigger: root.current, start: "top top", end: "bottom bottom", scrub: 0.7 } });
      timeline
        .from(cards, { x: (i) => heap[i].x, y: (i) => heap[i].y, rotate: (i) => (chance(i * 3 + 1) - 0.5) * 44, scale: 1.12, duration: 1, stagger: { each: 0.035, from: "random" } })
        .from("[data-head]", { opacity: 0, y: 10, stagger: 0.06, duration: 0.35, ease: "power2.out" }, 0.75)
        .to("[data-before]", { opacity: 0, y: -16, duration: 0.3 }, 0.35)
        .from("[data-after]", { opacity: 0, y: 16, duration: 0.3 }, 0.6)
        .to({}, { duration: 0.35 });
    });
    return () => queries.revert();
  }, { scope: root });

  return (
    <section id="features" ref={root} className="overflow-x-clip bg-night min-[900px]:motion-safe:h-[calc(max(100vh,720px)+1500px)]">
      <div className="py-24 min-[900px]:sticky min-[900px]:top-0 min-[900px]:flex min-[900px]:h-screen min-[900px]:min-h-[720px] min-[900px]:flex-col min-[900px]:justify-center min-[900px]:overflow-clip min-[900px]:py-16">
      <div className="wrap">
        <div className="grid *:col-start-1 *:row-start-1">
          <h2 data-before aria-hidden="true" className="display hidden text-7xl min-[900px]:motion-safe:block">A day of copying is a heap</h2>
          <h2 data-after className="display text-5xl md:text-7xl">Recollo puts each kind in its place</h2>
        </div>
        <div data-stage className="mt-12 grid grid-cols-2 gap-x-4 gap-y-10 min-[900px]:h-[440px] min-[900px]:grid-cols-6">
          {columns.map(({ name, Icon, items }) => (
            <div key={name} className="min-w-0">
              <h3 data-head className="mb-4 flex items-center gap-2 border-b hairline pb-3 text-[15px] font-medium"><Icon size={16} strokeWidth={1.5} className="text-slip" aria-hidden="true" />{name}</h3>
              <div className="space-y-3">
                {items.map((item, index) => <div key={index} data-card>{item}</div>)}
              </div>
            </div>
          ))}
        </div>
      </div>
      </div>
    </section>
  );
}
