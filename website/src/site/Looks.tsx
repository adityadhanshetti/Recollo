import { useState } from "react";
import { media } from "./facts";
import { Rise } from "./parts";

/** The same window by day and by night, with a slider between the two photos. */
export function Looks() {
  const [split, setSplit] = useState(52);
  return (
    <section className="bg-paper py-24 text-ink md:py-36">
      <div className="wrap">
        <Rise className="mb-12 grid items-end gap-6 lg:grid-cols-[7fr_5fr]">
          <h2 className="display text-5xl md:text-7xl">Glass by day, glass by night</h2>
          <p className="max-w-[30rem] text-bark">On Windows 11 both windows let your desktop shine through. They follow the light or dark mode of Windows, or the one you choose.</p>
        </Rise>
        <Rise>
          <div className="relative overflow-hidden rounded-2xl has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-ink">
            <img src={media("photo-window-dark.webp")} alt="The Recollo window in dark mode" width={2160} height={1350} loading="lazy" className="block h-auto w-full" />
            <img src={media("photo-window-light.webp")} alt="The Recollo window in light mode" width={2160} height={1350} loading="lazy" className="absolute inset-0 size-full" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} />
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-0.5 bg-slip" style={{ left: `calc(${split}% - 1px)` }}>
              <span className="absolute top-1/2 left-1/2 h-14 w-11 -translate-1/2 rotate-6 rounded-lg bg-slip shadow-[0_8px_24px_rgb(0_0_0/.35)]" />
            </div>
            <input type="range" min={0} max={100} value={split} onChange={(event) => setSplit(+event.target.value)} aria-label="Compare light and dark" className="absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0" />
          </div>
        </Rise>
      </div>
    </section>
  );
}
