import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { useRef } from "react";
import { EyeIcon } from "@/icons/eye";
import { SearchIcon } from "@/icons/search";
import { LayersIcon } from "@/icons/layers";
import { Film, Key, Rise } from "./parts";

export function Features() {
  return (
    <section className="bg-night pb-28 md:pb-40">
      <div className="wrap space-y-28 md:space-y-40">
        <div className="grid items-end gap-10 lg:grid-cols-[4fr_8fr]">
          <Rise>
            <EyeIcon size={26} className="text-slip" />
            <h2 className="display mt-5 text-4xl md:text-5xl">Hold Alt to see all of it</h2>
            <p className="mt-5 text-lichen">Two photos can look alike at the size of a thumbnail. While you hold <Key className="mx-1 h-7 text-sm">Alt</Key> the whole item is there: every picture of a copy, code in color, or a color in other notations. Let go and it is gone.</p>
          </Rise>
          <Rise delay={0.1}><Film name="preview" size={[1280, 800]} label="Holding Alt shows a whole SQL query, then three pictures, then a color in other notations" /></Rise>
        </div>

        <div className="grid items-end gap-10 lg:grid-cols-[7fr_5fr]">
          <Rise className="lg:order-2 lg:pl-6">
            <SearchIcon size={26} className="text-slip" />
            <h2 className="display mt-5 text-4xl md:text-5xl">Type a few letters</h2>
            <p className="mt-5 text-lichen">The popup opens with the cursor in the search. It looks through text, addresses and file names, and columns without a match step aside.</p>
          </Rise>
          <Rise delay={0.1} className="lg:order-1"><Film name="search" size={[1280, 800]} label="Typing hut, then pdf, narrows the columns to what matches" /></Rise>
        </div>

        <CleanLink />

        <div>
          <Rise className="mb-10 grid items-end gap-6 lg:grid-cols-[6fr_6fr]">
            <div>
              <LayersIcon size={26} className="text-slip" />
              <h2 className="display mt-5 text-4xl md:text-5xl">Room for the things you copy every week</h2>
            </div>
            <p className="max-w-[32rem] text-lichen">Pin a signature. Put addresses for a trip in a collection. Write a snippet once. When older history is cleaned up, all of these stay.</p>
          </Rise>
          <Rise><Film name="window" size={[1440, 900]} label="Browsing the Recollo window: all history, media, colors and a collection" /></Rise>
        </div>
      </div>
    </section>
  );
}

/** The tracking half of a link falls off as it scrolls into view. */
function CleanLink() {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    const queries = gsap.matchMedia();
    queries.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.timeline({ scrollTrigger: { trigger: root.current, start: "top 55%", toggleActions: "play none none reverse" } })
        .to("[data-strike]", { scaleX: 1, duration: 0.45, stagger: 0.12, ease: "power2.inOut" })
        .to("[data-tracker]", { y: 90, rotate: (i) => [7, -5, 9][i], opacity: 0, duration: 0.7, stagger: 0.09, ease: "power2.in" }, ">0.1");
    });
    return () => queries.revert();
  }, { scope: root });

  return (
    <div ref={root} className="border-y hairline py-20 md:py-28">
      <p className="font-mono text-xl leading-10 break-all sm:text-2xl md:text-4xl md:leading-[1.6]" aria-label="A link whose utm tracking parameters are removed">
        shop.example/boots
        {["?utm_source=mail", "&utm_campaign=sale", "&fbclid=IwAR2x"].map((part) => (
          <span key={part} data-tracker className="relative inline-block text-stone">{part}<span data-strike className="absolute inset-x-0 top-1/2 h-0.5 origin-left scale-x-0 bg-slip motion-reduce:scale-x-100" /></span>
        ))}
      </p>
      <div className="mt-12 grid gap-6 lg:grid-cols-[6fr_6fr]">
        <h2 className="display text-4xl md:text-5xl">Links leave without their trackers</h2>
        <p className="max-w-[32rem] text-lichen">Known tracking parts such as utm_source are left out when you paste a link from Recollo. The link you copied is kept as it was, and you can turn this off.</p>
      </div>
    </div>
  );
}
