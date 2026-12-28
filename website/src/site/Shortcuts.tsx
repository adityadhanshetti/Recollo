import { useEffect, useState } from "react";
import { KeyboardIcon } from "@/icons/keyboard";
import { shortcuts } from "./facts";
import { Key, Rise } from "./parts";

const names: Record<string, string> = { Control: "Ctrl", Escape: "Esc", v: "V", p: "P", h: "H" };

/** The drawn keys go down with the real ones. */
export function Shortcuts() {
  const [down, setDown] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const name = (event: KeyboardEvent) => names[event.key] ?? event.key;
    const press = (event: KeyboardEvent) => setDown((held) => new Set(held).add(name(event)));
    const release = (event: KeyboardEvent) => setDown((held) => new Set([...held].filter((key) => key !== name(event))));
    const clear = () => setDown(new Set());
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", release);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", release);
      window.removeEventListener("blur", clear);
    };
  }, []);

  return (
    <section className="border-t hairline bg-wing py-24 md:py-36">
      <div className="wrap grid gap-14 lg:grid-cols-[4fr_8fr]">
        <Rise className="lg:sticky lg:top-32 lg:self-start">
          <KeyboardIcon size={26} className="text-slip" />
          <h2 className="display mt-5 text-5xl">Your hands stay on the keys</h2>
          <p className="mt-5 text-lichen">Everything in the popup has a key. If Alt+V is taken on your computer, choose another one in Settings.</p>
        </Rise>
        <ul>
          {shortcuts.map(([keys, action]) => (
            <li key={action} className="group flex min-h-20 items-center gap-6 border-t hairline py-4 last:border-b">
              <span className="flex w-40 flex-none gap-2 md:w-60">
                {keys.map((key) => <Key key={key} down={keys.every((one) => down.has(one))} className="h-11 min-w-11 px-3.5 text-[17px]">{key}</Key>)}
              </span>
              <span className="text-lg text-lichen transition-colors group-hover:text-bone md:text-xl">{action}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
