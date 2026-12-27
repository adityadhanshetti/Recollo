import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { backend } from "../../services/backend";
import { attempt } from "../../stores/collection-store";
import type { BackupContents } from "../../types";
import { Row } from "./parts";

export function BackupSettings() {
  const [isBusy, setIsBusy] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [found, setFound] = useState<BackupContents | null>(null);

  const run = async (action: () => Promise<void>) => {
    setIsBusy(true);
    await attempt(action);
    setIsBusy(false);
  };

  return (
    <>
      <Row
        title="Back up"
        detail={isSaved ? "Backup saved" : "Saves history, images, collections and settings in one file. The file is not encrypted"}
      >
        {() => (
          <Button disabled={isBusy} onClick={() => void run(async () => setIsSaved(await backend.createBackup()))}>
            Save a backup
          </Button>
        )}
      </Row>
      {found ? (
        <Row
          title={`Replace your history with ${found.items.toLocaleString()} ${found.items === 1 ? "item" : "items"}?`}
          detail="Everything in Recollo now is deleted, including pinned items. Recollo then starts again"
        >
          {() => (
            <div className="flex gap-2">
              <Button disabled={isBusy} onClick={() => void run(backend.cancelRestore).then(() => setFound(null))}>
                Cancel
              </Button>
              <Button isPrimary disabled={isBusy} onClick={() => void run(backend.confirmRestore)}>
                Replace
              </Button>
            </div>
          )}
        </Row>
      ) : (
        <Row title="Restore" detail="Checks a backup first and asks before it replaces anything">
          {() => (
            <Button disabled={isBusy} onClick={() => void run(async () => setFound(await backend.prepareRestore()))}>
              Choose a backup
            </Button>
          )}
        </Row>
      )}
    </>
  );
}
