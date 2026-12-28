import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { QuickAccess } from "./features/quick-access/QuickAccess";
import { useCodeTheme } from "./hooks/use-code-theme";
import { backend } from "./services/backend";
import type { CodeTheme } from "./types";
import "./styles.css";

function Popup() {
  const [theme, setTheme] = useState<CodeTheme>();
  useCodeTheme(theme);
  useEffect(() => {
    backend.getSettings().then((settings) => setTheme(settings.codeTheme), () => {});
    const updated = backend.onSettingsUpdated((settings) => setTheme(settings.codeTheme));
    return () => void updated.then((unlisten) => unlisten());
  }, []);
  return <QuickAccess />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Popup />
  </StrictMode>,
);
