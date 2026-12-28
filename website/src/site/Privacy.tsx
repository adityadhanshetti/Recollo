import { lazy, Suspense } from "react";
import SpotlightCard from "@/bits/SpotlightCard";
import { LockKeyholeIcon } from "@/icons/lock-keyhole";
import { ShieldCheckIcon } from "@/icons/shield-check";
import { repository } from "./facts";
import { Rise } from "./parts";

const Threads = lazy(() => import("@/bits/Threads"));

const kept = [
  ["No account, no cloud, no telemetry", "Your history is a file on your computer. The page inside Recollo cannot load anything from the internet."],
  ["Private copies are skipped", "Many password managers mark what they copy as private. Recollo leaves those out, and has common password managers excluded from the start."],
  ["You decide what counts", "Pause saving, exclude programs and sites, and choose how long and how much to keep."],
];
const open = [
  ["Your history is not encrypted", "Anyone who can open your Windows account can read it."],
  ["Recollo cannot recognize passwords", "It skips API keys in well-known formats. A password copied from a web page or a note is saved like any other text."],
];

export function Privacy() {
  return (
    <section id="privacy" className="relative isolate overflow-hidden bg-night py-28 md:py-44">
      <div aria-hidden="true" className="absolute inset-0 -z-10 [mask-image:linear-gradient(transparent,#000_30%,#000_70%,transparent)]">
        <Suspense><Threads className="absolute inset-0" color="#7fa38c" accentColor="#e9a75c" amplitude={1.5} speed={0.35} lineCount={80} thickness={0.8} brightness={1.5} /></Suspense>
        <div className="absolute inset-0 bg-[linear-gradient(90deg,var(--color-night)_10%,transparent)] opacity-75" />
      </div>
      <div className="wrap">
        <Rise><h2 className="display max-w-[12ch] text-5xl md:text-8xl">What you copy stays with you</h2></Rise>
        <div className="mt-16 grid gap-16 lg:mt-24 lg:grid-cols-[7fr_5fr] lg:gap-24">
          <Rise>
            <ShieldCheckIcon size={26} className="text-slip" />
            <dl className="mt-6">
              {kept.map(([title, text]) => (
                <div key={title} className="border-t hairline py-6"><dt className="text-xl font-medium">{title}</dt><dd className="mt-2 max-w-[36rem] text-lichen">{text}</dd></div>
              ))}
            </dl>
          </Rise>
          <Rise delay={0.1} className="self-start">
            <SpotlightCard className="rounded-2xl! border-0! bg-perch! p-8!" spotlightColor="rgba(233, 167, 92, 0.16)">
            <LockKeyholeIcon size={26} className="text-slip" />
            <h3 className="mt-5 text-xl font-medium">Good to know before you install</h3>
            <dl className="mt-5 space-y-5">
              {open.map(([title, text]) => (
                <div key={title}><dt className="font-medium">{title}</dt><dd className="mt-1 text-[15px] leading-6 text-lichen">{text}</dd></div>
              ))}
            </dl>
            <a href={`${repository}/blob/main/docs/privacy.md`} className="mt-7 inline-block font-medium underline decoration-slip decoration-2 underline-offset-[6px] transition-colors hover:text-slip">What is stored, and where</a>
            </SpotlightCard>
          </Rise>
        </div>
      </div>
    </section>
  );
}
