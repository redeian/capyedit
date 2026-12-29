import { useState, useEffect, useCallback } from "react";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

export type Theme = "light" | "dark" | "green";

const STORAGE_KEY = "capyedit-theme";
const THEME_CYCLE: Theme[] = ["light", "dark", "green"];

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(STORAGE_KEY) as Theme | null;
      if (saved === "light" || saved === "dark" || saved === "green") {
        return saved;
      }
    }
    return "light";
  });

  useEffect(() => {
    document.documentElement.className = `theme-${theme}`;
    document.documentElement.style.colorScheme = theme === "dark" ? "dark" : "light";
    localStorage.setItem(STORAGE_KEY, theme);

    try {
      const win = getCurrentWebviewWindow();
      win?.setTheme?.(theme === "dark" ? "dark" : "light")?.catch?.(() => {});
    } catch {
      // Ignore outside Tauri runtime
    }
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const idx = THEME_CYCLE.indexOf(prev);
      return THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    });
  }, []);

  return { theme, setTheme, toggleTheme };
}
