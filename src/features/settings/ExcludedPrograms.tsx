import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { NameForm } from "../../components/ui/NameForm";
import { backend } from "../../services/backend";
import { attempt } from "../../stores/collection-store";
import type { ExcludedApplication } from "../../types";

export function ExcludedPrograms() {
  const [programs, setPrograms] = useState<ExcludedApplication[]>([]);
  const change = (action: () => Promise<ExcludedApplication[]>) => attempt(async () => setPrograms(await action()));
  useEffect(() => void change(backend.getExcludedApplications), []);

  return (
    <div className="p-4">
      <h3 className="font-medium">Excluded programs</h3>
      <p className="text-soft">Recollo never reads what you copy in these programs</p>
      <ul className="my-4 flex flex-wrap gap-2">
        {programs.map((program) => (
          <li
            key={program.id}
            title={program.applicationIdentifier}
            className="flex h-8 items-center gap-1 rounded-lg border border-line bg-page pr-1 pl-3"
          >
            {program.displayName}
            <button
              type="button"
              aria-label={`Stop excluding ${program.displayName}`}
              onClick={() => void change(() => backend.stopExcludingApplication(program.id))}
              className="grid size-6 place-items-center rounded-md text-faint transition-colors hover:bg-raised hover:text-ink"
            >
              <X size={14} strokeWidth={1.5} />
            </button>
          </li>
        ))}
      </ul>
      <NameForm
        label="File name, such as notepad.exe"
        action="Exclude"
        onSubmit={(name) => change(() => backend.excludeApplication(name))}
      />
    </div>
  );
}
