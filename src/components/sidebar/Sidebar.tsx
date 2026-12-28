import { Play } from "lucide-react";
import { categorySections, keptSections, settingsSection, type SectionInfo } from "../../sections";
import { useAppStore } from "../../stores/app-store";
import { Logo } from "../ui/Logo";

/** Shrinks to icons in small windows, so the list and the preview keep enough room. */
export function Sidebar() {
  return (
    <nav aria-label="Sections" className="flex w-60 max-[880px]:w-[57px] flex-none flex-col overflow-y-auto border-r border-line bg-side p-3 max-[880px]:p-2">
      <div className="mb-4 flex h-9 items-center gap-2 px-3 text-base font-semibold">
        <Logo className="h-7 flex-none max-[880px]:-mx-1" />
        <span className="max-[880px]:hidden">Recollo</span>
      </div>
      <SectionList sections={categorySections} />
      <h2 className="mt-6 mb-2 px-3 text-xs text-faint max-[880px]:sr-only">Kept</h2>
      <div className="mx-3 my-3 hidden border-t border-line max-[880px]:block" />
      <SectionList sections={keptSections} />
      <div className="mt-auto pt-6">
        <MonitoringStatus />
        <SectionList sections={[settingsSection]} />
      </div>
    </nav>
  );
}

function MonitoringStatus() {
  const isPaused = useAppStore((state) => state.settings?.monitoring === false);
  const updateSettings = useAppStore((state) => state.updateSettings);
  if (!isPaused) return null;

  return (
    <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-line py-1 pr-1 pl-3 text-soft max-[880px]:justify-center max-[880px]:p-0">
      <span className="max-[880px]:hidden">Paused</span>
      <button
        type="button"
        onClick={() => void updateSettings({ monitoring: true })}
        title="Monitoring is paused"
        className="h-7 rounded-md px-2 font-medium text-moss transition-colors hover:bg-raised"
      >
        <Play size={16} strokeWidth={1.5} className="hidden max-[880px]:block" aria-hidden="true" />
        <span className="max-[880px]:sr-only">Resume</span>
      </button>
    </div>
  );
}

function SectionList({ sections }: { sections: SectionInfo[] }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {sections.map((section) => (
        <SectionRow key={section.id} {...section} />
      ))}
    </ul>
  );
}

function SectionRow({ id, label, icon: Icon }: SectionInfo) {
  const active = useAppStore((state) => state.section === id);
  const count = useAppStore((state) => (id === "settings" ? 0 : (state.overview?.[id] ?? 0)));
  const navigate = useAppStore((state) => state.navigate);

  return (
    <li>
      <button
        type="button"
        aria-label={count > 0 ? `${label}, ${count} ${count === 1 ? "item" : "items"}` : label}
        title={label}
        aria-current={active ? "page" : undefined}
        onClick={() => navigate(id)}
        className={`flex h-8 w-full items-center gap-2.5 rounded-lg px-3 text-left transition-colors ${
          active ? "bg-raised font-medium text-ink" : "text-soft hover:bg-raised/60 hover:text-ink"
        }`}
      >
        <Icon size={16} strokeWidth={1.5} className="flex-none" aria-hidden="true" />
        <span className="flex-1 max-[880px]:hidden">{label}</span>
        {count > 0 && <span className="font-mono text-xs text-faint tabular-nums max-[880px]:hidden">{count}</span>}
      </button>
    </li>
  );
}
