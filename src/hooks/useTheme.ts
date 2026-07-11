import { useState, useEffect, useCallback } from "react";

type Theme = "light" | "green";

const STORAGE_KEY = "capyedit-theme";

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof window !== "undefined") {
      return (localStorage.getItem(STORAGE_KEY) as Theme) || "light";
    }
    return "light";
  });

  useEffect(() => {
    document.documentElement.className = `theme-${theme}`;
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === "light" ? "green" : "light"));
  }, []);

  return { theme, toggleTheme };
}
