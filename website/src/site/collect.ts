import { gsap } from "gsap";

const isCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Hands a copy to the demo. The amber slip from the logo carries it to the bird in the corner. Nothing leaves the page. */
export function announceCopy(text: string, from: DOMRect) {
  window.dispatchEvent(new CustomEvent("recollo-copy", { detail: text }));
  const bird = document.querySelector("#bird");
  if (!bird || isCalm()) return;
  const home = bird.getBoundingClientRect();
  const slip = document.createElement("div");
  slip.className = "pointer-events-none fixed top-0 left-0 z-60 -mt-5 -ml-4 h-10 w-8 rounded-md bg-slip shadow-[0_8px_20px_rgb(0_0_0/.35)]";
  document.body.append(slip);
  gsap.set(slip, { x: from.left + from.width / 2, y: from.top + from.height / 2 });
  gsap.timeline({ onComplete: () => slip.remove() })
    .to(slip, { x: home.right - 4, duration: 0.7, ease: "power1.in" }, 0)
    .to(slip, { y: home.top + home.height / 2, duration: 0.7, ease: "back.in(1.3)" }, 0)
    .to(slip, { rotate: -170, scale: 0.35, duration: 0.7, ease: "power1.in" }, 0)
    .fromTo(bird, { rotate: -14 }, { rotate: 0, duration: 0.5, ease: "power3.out" });
}

export function watchCopies() {
  const copied = () => {
    const selection = getSelection();
    const text = selection?.toString().trim();
    if (text && selection!.rangeCount > 0) announceCopy(text.slice(0, 5000), selection!.getRangeAt(0).getBoundingClientRect());
  };
  document.addEventListener("copy", copied);
  return () => document.removeEventListener("copy", copied);
}
