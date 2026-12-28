import { X } from "lucide-react";
import { NameForm } from "../../components/ui/NameForm";

interface ExcludedLinksProps {
  links: string[];
  onChange: (links: string[]) => Promise<void>;
}

export function ExcludedLinks({ links, onChange }: ExcludedLinksProps) {
  return (
    <div className="p-4">
      <h3 className="font-medium">Excluded sites</h3>
      <p className="text-soft">Links to these sites are never saved</p>
      {links.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {links.map((link) => (
            <li key={link} className="flex h-8 max-w-full items-center gap-1 rounded-lg border border-line bg-page pr-1 pl-3">
              <span className="truncate">{link}</span>
              <button
                type="button"
                aria-label={`Stop excluding ${link}`}
                onClick={() => void onChange(links.filter((other) => other !== link))}
                className="grid size-6 flex-none place-items-center rounded-md text-faint transition-colors hover:bg-raised hover:text-ink"
              >
                <X size={14} strokeWidth={1.5} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex">
        <NameForm
          label="Site, such as example.com"
          action="Exclude"
          onSubmit={async (name) => {
            const link = name.trim().toLowerCase();
            if (!links.includes(link)) await onChange([...links, link]);
            return true;
          }}
        />
      </div>
    </div>
  );
}
