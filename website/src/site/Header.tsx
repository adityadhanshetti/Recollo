import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { GithubIcon } from "@/icons/github";
import { watchCopies } from "./collect";
import { repository } from "./facts";
import { Bird, DownloadButton, Key } from "./parts";

const links = [["Features", "#features"], ["Privacy", "#privacy"], ["Versions", "#download"]];

export function Header() {
  const { scrollY } = useScroll();
  const [isDown, setIsDown] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [kept, setKept] = useState(0);
  useMotionValueEvent(scrollY, "change", (y) => setIsDown(y > 40));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const count = () => {
      setKept((n) => n + 1);
      clearTimeout(timer);
      timer = setTimeout(() => setKept(0), 6000);
    };
    window.addEventListener("recollo-copy", count);
    const stop = watchCopies();
    return () => {
      clearTimeout(timer);
      stop();
      window.removeEventListener("recollo-copy", count);
    };
  }, []);

  return (
    <header className={`fixed inset-x-0 top-0 z-50 border-b text-bone transition-colors duration-300 ${isDown || isMenuOpen ? "hairline bg-night" : "border-transparent"}`}>
      <div className="wrap flex h-18 items-center gap-8">
        <a href="#top" className="flex items-center gap-3 text-lg font-medium" aria-label="Recollo, to the top"><span id="bird"><Bird className="h-7" /></span>Recollo</a>
        <AnimatePresence>
          {kept > 0 && (
            <motion.a href="#demo" role="status" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ delay: 0.6, duration: 0.25 }} className="flex items-center gap-1.5 text-sm text-lichen max-sm:hidden">
              Kept in the demo. Press <Key className="h-6 min-w-6 px-1.5 text-xs">Alt</Key><Key className="h-6 min-w-6 px-1.5 text-xs">V</Key>
            </motion.a>
          )}
        </AnimatePresence>
        <nav aria-label="Main" className="ml-auto hidden items-center gap-7 text-[15px] md:flex">
          {links.map(([name, href]) => <a key={name} href={href} className="text-lichen transition-colors hover:text-bone">{name}</a>)}
          <a href={repository} aria-label="Source on GitHub" className="text-lichen transition-colors hover:text-bone"><GithubIcon size={20} /></a>
          <DownloadButton small>Download</DownloadButton>
        </nav>
        <button type="button" aria-expanded={isMenuOpen} aria-label={isMenuOpen ? "Close the menu" : "Open the menu"} onClick={() => setIsMenuOpen(!isMenuOpen)} className="ml-auto grid size-11 place-items-center rounded-lg md:hidden">
          {isMenuOpen ? <X size={22} strokeWidth={1.5} /> : <Menu size={22} strokeWidth={1.5} />}
        </button>
      </div>
      <AnimatePresence>
        {isMenuOpen && (
          <motion.nav aria-label="Main" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }} className="absolute inset-x-0 top-18 border-b hairline bg-night px-5 pb-6 md:hidden">
            {[...links, ["Source on GitHub", repository]].map(([name, href]) => <a key={name} href={href} onClick={() => setIsMenuOpen(false)} className="block border-b hairline py-4 text-lg">{name}</a>)}
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
