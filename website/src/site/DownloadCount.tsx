import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

declare const __DOWNLOADS__: number | null;

let request: Promise<number | null> | undefined;
const askOnce = () =>
  (request ??= fetch("/api/downloads")
    .then((answer) => answer.json())
    .then(({ downloads }) => (Number.isInteger(downloads) ? downloads : null))
    .catch(() => null));

const format = (count: number) => Math.round(count).toLocaleString("en-US");

/** Starts from the number known when the site was built, then takes the current one. Shows nothing if neither is known. */
export function DownloadCount({ className }: { className?: string }) {
  const [count, setCount] = useState(__DOWNLOADS__);
  const figure = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const isVisible = useInView(figure, { once: true });
  const isCalm = useReducedMotion();

  useEffect(() => {
    void askOnce().then((current) => current !== null && setCount((known) => Math.max(known ?? 0, current)));
  }, []);

  useEffect(() => {
    if (!count || !isVisible) return;
    const motion = animate(shown.current, count, {
      duration: isCalm ? 0 : 1.1,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (value) => {
        shown.current = value;
        if (figure.current) figure.current.textContent = format(value);
      },
    });
    return () => motion.stop();
  }, [count, isVisible, isCalm]);

  if (!count) return null;
  return (
    <p className={cn("flex items-center gap-3", className)}>
      <span aria-hidden="true" className="h-5 w-4 flex-none rotate-6 rounded-[3px] bg-slip" />
      <span className="sr-only">{format(count)} {count === 1 ? "download" : "downloads"} so far</span>
      <span aria-hidden="true">
        <span className="inline-grid text-xl font-semibold tabular-nums *:col-start-1 *:row-start-1">
          <span className="invisible">{format(count)}</span>
          <span ref={figure} className="text-right">0</span>
        </span>{" "}
        {count === 1 ? "download" : "downloads"} so far
      </span>
    </p>
  );
}
