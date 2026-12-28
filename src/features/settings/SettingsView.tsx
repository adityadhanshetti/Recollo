import { HoldButton } from "../../components/ui/HoldButton";
import { NumberField } from "../../components/ui/NumberField";
import { Segmented } from "../../components/ui/Segmented";
import { ShortcutField } from "../../components/ui/ShortcutField";
import { backend } from "../../services/backend";
import { useAppStore } from "../../stores/app-store";
import { attempt } from "../../stores/collection-store";
import type { AppInfo, CodeTheme, Settings, Theme } from "../../types";
import { BackupSettings } from "./BackupSettings";
import { ExcludedLinks } from "./ExcludedLinks";
import { ExcludedPrograms } from "./ExcludedPrograms";
import { Group, Row, SwitchRow } from "./parts";

const themes: { value: Theme; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const codeThemes: { value: CodeTheme; label: string }[] = [
  { value: "moss", label: "Moss" },
  { value: "harbor", label: "Harbor" },
  { value: "ember", label: "Ember" },
  { value: "plain", label: "Plain" },
];

interface GroupProps {
  settings: Settings;
  info: AppInfo;
  update: (patch: Partial<Settings>) => Promise<void>;
}

export function SettingsView() {
  const settings = useAppStore((state) => state.settings);
  const info = useAppStore((state) => state.info);
  const update = useAppStore((state) => state.updateSettings);

  return (
    <div className="mx-auto max-w-2xl p-8">
      <h1 className="text-2xl font-medium">Settings</h1>
      {settings && info && (
        <>
          <GeneralSettings settings={settings} info={info} update={update} />
          <PrivacySettings settings={settings} info={info} update={update} />
          <HistorySettings settings={settings} info={info} update={update} />
          <Group title="Your data">
            <BackupSettings />
            <div className="p-4">
              <h3 className="font-medium">Stored on this computer</h3>
              <p className="text-soft">
                Recollo keeps its data in this folder. Your history can contain private things you copied, and the
                database is not encrypted.
              </p>
              <p className="mt-3 rounded-lg bg-raised px-3 py-2 font-mono text-xs break-all text-soft select-text">
                {info.dataDirectory}
              </p>
            </div>
          </Group>
          <p className="mt-6 text-xs text-faint">
            Recollo {info.version}, {info.features.edition === "pro" ? "Pro" : "Free"} edition
          </p>
        </>
      )}
    </div>
  );
}

function GeneralSettings({ settings, info, update }: GroupProps) {
  const refreshInfo = useAppStore((state) => state.refreshInfo);
  return (
    <Group title="General">
      <Row title="Theme" detail="System follows your Windows setting">
        {(titleId) => (
          <Segmented value={settings.theme} options={themes} labelledBy={titleId} onChange={(theme) => void update({ theme })} />
        )}
      </Row>
      <Row title="Code colors" detail="Used wherever Recollo shows code">
        {(titleId) => (
          <Segmented value={settings.codeTheme} options={codeThemes} labelledBy={titleId} onChange={(codeTheme) => void update({ codeTheme })} />
        )}
      </Row>
      <Row
        title="Quick access shortcut"
        detail={
          info.isShortcutActive
            ? "Opens the popup from any program. Click to change it"
            : "Another program uses this shortcut, so it does not work. Choose a different one"
        }
      >
        {(titleId) => (
          <ShortcutField
            value={settings.shortcut}
            labelledBy={titleId}
            onChange={(shortcut) => void update({ shortcut }).then(refreshInfo)}
          />
        )}
      </Row>
      <SwitchRow
        title="Clean links"
        detail="Leaves out tracking parts such as utm_source when you copy or paste a link from Recollo"
        checked={settings.cleanLinks}
        onChange={(cleanLinks) => void update({ cleanLinks })}
      />
      <SwitchRow
        title="Start with Windows"
        detail="Recollo starts in the system tray when you sign in"
        checked={info.startsOnLogin}
        onChange={(enabled) => void attempt(() => backend.setStartOnLogin(enabled)).then(refreshInfo)}
      />
      <SwitchRow
        title="Keep running when closed"
        detail="Closing the window hides Recollo in the system tray"
        checked={settings.closeToTray}
        onChange={(closeToTray) => void update({ closeToTray })}
      />
    </Group>
  );
}

function PrivacySettings({ settings, update }: GroupProps) {
  return (
    <Group title="Privacy">
      <SwitchRow
        title="Save what I copy"
        detail="Turn this off to pause monitoring"
        checked={settings.monitoring}
        onChange={(monitoring) => void update({ monitoring })}
      />
      <SwitchRow
        title="Skip API keys and private keys"
        detail="Recognizes common formats, but not passwords or every secret"
        checked={settings.skipKnownKeys}
        onChange={(skipKnownKeys) => void update({ skipKnownKeys })}
      />
      <SwitchRow
        title="Clear skipped keys from the clipboard"
        detail="Empties the clipboard 90 seconds after a key was skipped, unless you copied something else"
        checked={settings.clearKnownKeys}
        onChange={(clearKnownKeys) => void update({ clearKnownKeys })}
      />
      <ExcludedPrograms />
      <ExcludedLinks links={settings.excludedLinks} onChange={(excludedLinks) => update({ excludedLinks })} />
    </Group>
  );
}

function HistorySettings({ settings, info, update }: GroupProps) {
  const removable = useAppStore((state) => state.overview?.removable ?? 0);
  return (
    <Group title="History">
      <Row title="Keep at most" detail="The oldest items make room for new ones. Pinned items and collections do not count">
        {(titleId, detailId) => (
          <NumberField
            value={settings.historyLimit}
            min={10}
            max={info.features.historyItems}
            unit="items"
            labelledBy={titleId}
            describedBy={detailId}
            onCommit={(historyLimit) => void update({ historyLimit })}
          />
        )}
      </Row>
      <Row title="Delete after" detail="Set 0 to keep items regardless of age">
        {(titleId, detailId) => (
          <NumberField
            value={settings.retentionDays}
            min={0}
            max={3650}
            unit="days"
            labelledBy={titleId}
            describedBy={detailId}
            onCommit={(retentionDays) => void update({ retentionDays })}
          />
        )}
      </Row>
      <Row title="Space for media" detail="The oldest saved pictures make room for new ones">
        {(titleId, detailId) => (
          <NumberField
            value={settings.imageStorage}
            min={50}
            max={50000}
            unit="MB"
            labelledBy={titleId}
            describedBy={detailId}
            onCommit={(imageStorage) => void update({ imageStorage })}
          />
        )}
      </Row>
      <Row title="Clear history" detail="Deletes everything that is neither pinned nor in a collection. This cannot be undone">
        {() => (
          <HoldButton disabled={removable === 0} onConfirm={() => void attempt(backend.clearHistory)}>
            Hold to clear
          </HoldButton>
        )}
      </Row>
    </Group>
  );
}
