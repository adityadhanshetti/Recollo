import { AnimatePresence, motion } from "motion/react";
import { ArrowDownToLine, Check, Copy, Plus } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { announceCopy } from "./collect";
import { DownloadCount } from "./DownloadCount";
import { checksum, latest, releasesPage, versions } from "./facts";
import { DownloadButton, Rise } from "./parts";

const steps = [
  ["Run the installer", "It needs no admin rights."],
  ["Get past the blue window", "The installer is not code signed, so Windows may say it protected your PC. Choose More info, then Run anyway."],
  ["Copy something and press Alt+V", "Recollo waits in the tray, next to the clock."],
];

const questions = [
  ["Does Recollo need the internet?", "No. After you install it, Recollo works without a connection and has no update check. On a Windows 10 computer without Microsoft's WebView2 Runtime, the installer downloads that once."],
  ["How much does it keep?", "Up to 100 items, 25 media items, 25 pins and 3 collections. The oldest items make room for new ones. Pinned items and items in collections stay."],
  ["Which versions of Windows does it run on?", "It is made for 64-bit Windows 11 and Windows 10. So far it was tested on Windows 11 only."],
  ["Does it paste into every program?", "Into most. Windows does not let a normal program type into one that runs as administrator. Recollo then copies the item and asks you to press Ctrl+V."],
  ["How do I update, or remove it?", "To update, quit Recollo from the tray and run the newer installer. To remove it, uninstall it in Windows Settings. Your history stays unless you tick the box that deletes the application data."],
];

export function Download() {
  const [showsAll, setShowsAll] = useState(false);
  return (
    <section id="download" className="bg-paper py-24 text-ink md:py-36">
      <div className="wrap">
        <div className="grid grid-cols-1 gap-14 lg:grid-cols-[6fr_6fr] lg:gap-20 [&>*]:min-w-0">
          <Rise>
            <h2 className="display text-5xl md:text-7xl">Take it home</h2>
            <p className="mt-6 max-w-[28rem] text-bark">Recollo {latest.version} for 64-bit Windows, {latest.size}. The download starts right away from GitHub.</p>
            <div className="on-paper mt-8"><DownloadButton>Download Recollo {latest.version}</DownloadButton></div>
            <DownloadCount className="mt-5" />
            <Checksum />
          </Rise>
          <ol>
            {steps.map(([title, text], index) => (
              <li key={title} className="flex gap-6 border-t border-ink/15 py-6 last:border-b">
                <span className="display w-8 flex-none text-4xl text-bark tabular-nums" aria-hidden="true">{index + 1}</span>
                <div><h3 className="text-xl font-medium">{title}</h3><p className="mt-1 text-bark">{text}</p></div>
              </li>
            ))}
          </ol>
        </div>

        <Rise className="mt-24 md:mt-32">
          <div className="mb-6 flex flex-wrap items-baseline justify-between gap-4">
            <h2 className="display text-4xl">All versions</h2>
            <a href={releasesPage} className="font-medium underline decoration-ink/30 underline-offset-[6px] transition-colors hover:decoration-ink">Release notes on GitHub</a>
          </div>
          <table className="w-full text-left">
            <thead className="text-sm text-bark"><tr className="[&>th]:pb-3 [&>th]:font-normal"><th className="w-28">Version</th><th className="hidden w-36 md:table-cell">Released</th><th className="hidden md:table-cell">What is new</th><th className="w-24 text-right">Size</th><th className="w-36" /></tr></thead>
            <tbody>
              {versions.slice(0, showsAll ? undefined : 3).map((entry, index) => (
                <motion.tr key={entry.version} initial={index > 2 ? { opacity: 0 } : false} animate={{ opacity: 1 }} className="border-t border-ink/15 [&>td]:py-4">
                  <td className="font-medium tabular-nums">{entry.version}{index === 0 && <span className="block text-sm font-normal text-bark">Latest</span>}</td>
                  <td className="hidden text-bark tabular-nums md:table-cell">{entry.released}</td>
                  <td className="hidden md:table-cell">{entry.news}</td>
                  <td className="text-right text-bark tabular-nums">{entry.size}</td>
                  <td className="text-right"><a href={entry.href} aria-label={`Download Recollo ${entry.version}`} className="inline-flex h-11 items-center gap-2 rounded-lg px-3 font-medium transition-colors hover:bg-ink/10"><ArrowDownToLine size={16} strokeWidth={1.5} aria-hidden="true" />Download</a></td>
                </motion.tr>
              ))}
            </tbody>
          </table>
          {!showsAll && <button type="button" onClick={() => setShowsAll(true)} className="w-full border-y border-ink/15 py-4 text-left font-medium transition-colors hover:bg-ink/5">Show {versions.length - 3} older versions</button>}
        </Rise>

        <Rise className="mt-24 grid gap-10 md:mt-32 lg:grid-cols-[4fr_8fr]">
          <h2 className="display text-4xl">Questions</h2>
          <div>{questions.map(([question, answer]) => <Question key={question} question={question} answer={answer} />)}</div>
        </Rise>
      </div>
    </section>
  );
}

function Question({ question, answer }: { question: string; answer: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  return (
    <div className="border-t border-ink/15 last:border-b">
      <h3>
        <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={() => setIsOpen(!isOpen)} className="flex w-full items-center justify-between gap-6 py-5 text-left text-lg font-medium">
          {question}
          <motion.span animate={{ rotate: isOpen ? 45 : 0 }} transition={{ duration: 0.2 }} className="flex-none"><Plus size={18} strokeWidth={1.5} aria-hidden="true" /></motion.span>
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div id={id} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
            <p className="max-w-[42rem] pb-6 text-bark">{answer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** After MicroKit's copy confirmation (MIT): the label rolls from Copy to Copied. */
function Checksum() {
  const [isCopied, setIsCopied] = useState(false);
  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => setIsCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [isCopied]);
  const copy = async (button: HTMLElement) => {
    try {
      await navigator.clipboard.writeText(checksum);
    } catch {
      return;
    }
    setIsCopied(true);
    announceCopy(checksum, button.getBoundingClientRect());
  };
  return (
    <div className="mt-10">
      <p className="text-sm text-bark">SHA-256, to check the download</p>
      <div className="mt-2 flex items-center gap-2 rounded-lg border border-ink/15 py-1 pr-1 pl-4">
        <code className="min-w-0 flex-1 truncate font-mono text-[13px]">{checksum}</code>
        <button type="button" aria-label="Copy the checksum" onClick={(event) => void copy(event.currentTarget)} className="flex h-10 items-center gap-2 rounded-md bg-ink/8 px-3 text-sm font-medium transition-colors hover:bg-ink/15 active:scale-[.98]">
          {isCopied ? <Check size={15} strokeWidth={2} aria-hidden="true" /> : <Copy size={15} strokeWidth={1.5} aria-hidden="true" />}
          <span className="grid h-5 overflow-hidden text-left leading-5" aria-hidden="true">
            <AnimatePresence initial={false} mode="popLayout"><motion.span key={String(isCopied)} initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "-100%" }} transition={{ duration: 0.3 }}>{isCopied ? "Copied" : "Copy"}</motion.span></AnimatePresence>
          </span>
        </button>
        <span role="status" className="sr-only">{isCopied ? "Copied" : ""}</span>
      </div>
    </div>
  );
}
