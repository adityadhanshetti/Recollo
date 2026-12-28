import { useEffect } from "react";
import type { CodeTheme } from "../types";

export function useCodeTheme(theme: CodeTheme | undefined) {
  useEffect(() => {
    if (theme) document.documentElement.dataset.codeTheme = theme;
  }, [theme]);
}
