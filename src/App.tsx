import { useEffect } from "react";
import { Sidebar } from "./components/sidebar/Sidebar";
import { ErrorNotice } from "./components/ui/ErrorNotice";
import { CollectionsView } from "./features/collections/CollectionsView";
import { BoardView } from "./features/dashboard/BoardView";
import { LibraryView } from "./features/dashboard/LibraryView";
import { SettingsView } from "./features/settings/SettingsView";
import { useCodeTheme } from "./hooks/use-code-theme";
import { isSection } from "./sections";
import { backend } from "./services/backend";
import { useAppStore } from "./stores/app-store";
import { useCollectionStore } from "./stores/collection-store";
import { useHistoryStore } from "./stores/history-store";

export function App() {
  const section = useAppStore((state) => state.section);
  const appError = useAppStore((state) => state.error);
  const historyError = useHistoryStore((state) => state.error);
  useCodeTheme(useAppStore((state) => state.settings?.codeTheme));
  const error = appError ?? historyError;

  useEffect(() => {
    const { load, navigate, receiveSettings, refreshOverview } = useAppStore.getState();
    const { refresh, remove } = useHistoryStore.getState();
    // Several copies in a row cause one reload.
    let pending: ReturnType<typeof setTimeout> | undefined;
    const changed = () => {
      clearTimeout(pending);
      pending = setTimeout(() => {
        void refresh();
        void refreshOverview();
      }, 60);
    };
    const subscriptions = [
      backend.onSettingsUpdated(receiveSettings),
      backend.onItemAdded(changed),
      backend.onItemUpdated(changed),
      backend.onItemDeleted((id) => {
        void remove(id);
        void refreshOverview();
      }),
      backend.onCollectionsUpdated(() => {
        void useCollectionStore.getState().load();
        void refreshOverview();
      }),
      backend.onNavigate((target) => {
        if (isSection(target)) navigate(target);
      }),
    ];
    void load();
    return () => {
      clearTimeout(pending);
      for (const subscription of subscriptions) void subscription.then((unlisten) => unlisten());
    };
  }, []);

  return (
    <div className="flex h-full">
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col">
        <LimitNotice />
        {error && <ErrorNotice message={error} onDismiss={dismissErrors} />}
        <div key={section} className="section-enter min-h-0 flex-1 overflow-y-auto">
          {section === "settings" ? <SettingsView /> : section === "collections" ? <CollectionsView /> : section === "all" ? <BoardView /> : <LibraryView section={section} />}
        </div>
      </main>
    </div>
  );
}

/** Appears after a change to a smaller edition, when nothing new is saved so that nothing old is lost. */
function LimitNotice() {
  const features = useAppStore((state) => state.info?.features);
  const overview = useAppStore((state) => state.overview);
  if (!features || !overview) return null;
  const isOver = (count: number, limit: number | null) => limit !== null && count > limit;
  const what = isOver(overview.removable, features.historyItems)
    ? `more than the ${features.historyItems.toLocaleString()} items`
    : isOver(overview.removableImages, features.images)
      ? `more than the ${features.images} media items`
      : null;
  if (!what) return null;
  return (
    <p role="status" className="mx-8 mt-6 rounded-[10px] pane border border-line bg-card px-4 py-3">
      Your history holds {what} this edition includes. Nothing was deleted, but new copies are not saved until you
      delete items or lower the limit in Settings.
    </p>
  );
}

function dismissErrors() {
  useAppStore.getState().dismissError();
  useHistoryStore.getState().dismissError();
}
