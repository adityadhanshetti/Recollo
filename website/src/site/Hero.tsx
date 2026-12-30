import { motion } from "motion/react";
import { lazy, Suspense } from "react";
import SplitText from "@/bits/SplitText";
import { Desk } from "./Desk";
import { DownloadCount } from "./DownloadCount";
import { latest } from "./facts";
import { DownloadButton } from "./parts";

const GhostFibers = lazy(() => import("@/bits/GhostFibers"));

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden pt-28 md:pt-36">
      {/* A magpie's wing looks black until the light turns it green and blue. */}
      <motion.div aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.6 }} className="absolute inset-x-0 top-0 -z-10 h-[1000px] [mask-image:linear-gradient(#000_55%,transparent)]">
        <Suspense>
          <GhostFibers className="absolute inset-0" glowColor="#2f7f6d" lineColor="#8fc9a8" secondaryColor="#3f7fa6" gradient="across" fiberStyle="lines" speed={0.28} rotation={-24} rollSpeed={0.06} threads={96} layers={3} twist={0.8} scale={1.25} spread={1.25} particles={0} sparkle={0.15} glow={0.9} brightness={1.7} grain={0.04} pulseOnClick={false} mouseStrength={0.7} dpr={1.25} />
        </Suspense>
        <div className="absolute inset-0 bg-[linear-gradient(90deg,var(--color-night),transparent_60%)] opacity-70" />
      </motion.div>

      <div className="wrap">
        <SplitText tag="h1" text="Everything you copied, one shortcut away" splitType="words" effect="rise" mask trigger="load" delay={45} duration={0.8} textAlign="left" className="display max-w-[13ch] text-[52px] sm:text-7xl md:max-w-[21ch] lg:text-[100px] [&_*]:pb-[0.16em] [&_*]:-mb-[0.16em]" />
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.45 }}>
          <p className="mt-7 max-w-[34rem] text-lg text-lichen md:text-xl md:leading-8">
            Recollo keeps what you copy on Windows and sorts it by type. Press Alt+V in any program, find it, press Enter. It works offline.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
            <DownloadButton />
            <a href="#film" className="font-medium underline decoration-slip decoration-2 underline-offset-[6px] transition-colors hover:text-slip">Watch it work</a>
          </div>
          <DownloadCount className="mt-6 text-bone" />
          <p className="mt-3 text-sm text-stone">Version {latest.version}, {latest.size}, for 64-bit Windows 11 and 10</p>
        </motion.div>
      </div>
      <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.55 }} className="wrap mt-14 md:mt-16">
        <Desk />
      </motion.div>
    </section>
  );
}
