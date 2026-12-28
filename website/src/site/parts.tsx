import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { DownloadIcon, type DownloadIconHandle } from "@/icons/download";
import { cn } from "@/lib/utils";
import { latest, media } from "./facts";

export function Bird({ className, bird = "#eef1ea", belly = "#4d5f41", slip = "#e9a75c" }: { className?: string; bird?: string; belly?: string; slip?: string }) {
  return (
    <svg viewBox="0 9 64 54" className={className} aria-hidden="true">
      <path data-slip fill={slip} d="M50.6 25.6 61 27.2a2.3 2.3 0 0 1 1.9 2.6l-1.7 11.2a2.3 2.3 0 0 1-2.6 1.9l-8.9-1.400a2.300 2.300 0 0 1-1.900-2.600l1.700-11.700Z" />
      <path fill={bird} d="M21.500 23a12.500 12.500 0 0 1 24.200-4.300L58.600 24a1.250 1.250 0 0 1-.3 2.400L46.300 29C45.500 42 38 51 26 51h-5L6.300 61.300a2 2 0 0 1-2.900-.5L1.200 57.200a2 2 0 0 1 .4-2.500L15.500 41c4-4.500 6-10 6-18Z" />
      <path fill={belly} d="M44.600 33.500C42.700 42 36.500 47.100 27.500 47.100c-1.600 0-2-1.600-.9-2.600C30.400 41 32.500 38 33.200 33.900c.2-1.300 1-2 2.200-2.200l7.200-.9c1.600-.2 2.400.9 2 2.700Z" />
      <circle cx="36.500" cy="20.500" r="2.600" fill={belly} />
    </svg>
  );
}

export function Key({ children, down, className }: { children: ReactNode; down?: boolean; className?: string }) {
  return <kbd data-down={down} className={cn("key h-8 min-w-8 px-2.5 font-sans text-[15px] leading-none", className)}>{children}</kbd>;
}

const pull = (event: PointerEvent<HTMLElement>) => {
  if (event.pointerType !== "mouse") return;
  const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--magnetic-x", `${(event.clientX - left - width / 2) * 0.06}px`);
  event.currentTarget.style.setProperty("--magnetic-y", `${(event.clientY - top - height / 2) * 0.12}px`);
};
const release = (event: PointerEvent<HTMLElement>) => {
  event.currentTarget.style.removeProperty("--magnetic-x");
  event.currentTarget.style.removeProperty("--magnetic-y");
};

export function DownloadButton({ children = "Download for Windows", small }: { children?: ReactNode; small?: boolean }) {
  const icon = useRef<DownloadIconHandle>(null);
  return (
    <a
      href={latest.href}
      onPointerMove={pull}
      onPointerLeave={(event) => (release(event), icon.current?.stopAnimation())}
      onPointerEnter={() => icon.current?.startAnimation()}
      className={cn("fill-button", small ? "h-10 px-4 text-[15px]" : "h-13 px-6")}
    >
      <DownloadIcon ref={icon} size={small ? 16 : 18} />
      <span>{children}</span>
    </a>
  );
}

/** Rises once when it comes into view. */
export function Rise({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "0px 0px -12% 0px" }} transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  );
}

/** Loads when it is near, plays while it is visible, and can always be paused. */
export function Film({ name, label, size, className }: { name: string; label: string; size: [number, number]; className?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const isNear = useInView(box, { margin: "600px", once: true });
  const isVisible = useInView(box, { amount: 0.35 });
  const isCalm = useReducedMotion();
  const [wants, setWants] = useState<boolean | null>(null);
  const plays = wants ?? !isCalm;

  useEffect(() => {
    if (plays && isVisible) void video.current?.play().catch(() => setWants(false));
    else video.current?.pause();
  }, [plays, isVisible, isNear]);

  return (
    <div ref={box} className={cn("relative overflow-hidden rounded-2xl bg-wing", className)}>
      <video ref={video} src={isNear ? media(`${name}.mp4`) : undefined} poster={media(`${name}.webp`)} width={size[0]} height={size[1]} muted loop playsInline preload="metadata" aria-label={label} className="block size-full object-cover" />
      <PlayButton plays={plays} onToggle={() => setWants(!plays)} />
    </div>
  );
}

export function PlayButton({ plays, onToggle }: { plays: boolean; onToggle: () => void }) {
  return (
    <button type="button" aria-label={plays ? "Pause the video" : "Play the video"} onClick={onToggle} className="absolute bottom-4 left-4 grid size-11 place-items-center rounded-full bg-night/75 text-bone transition-colors hover:bg-night">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={String(plays)} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }} transition={{ duration: 0.12 }}>
          {plays ? <Pause size={16} strokeWidth={1.5} fill="currentColor" /> : <Play size={16} strokeWidth={1.5} fill="currentColor" />}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
