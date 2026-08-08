import { useState, useEffect, useCallback } from "react";

const STORAGE_KEY = "capyedit-recent-files-count";
const DEFAULT_COUNT = 5;
const MIN_COUNT = 1;
const MAX_COUNT = 20;

/**
 * General app settings persisted to localStorage.
 * Currently: how many recent files to show in the sidebar panel.
 */
export function useGeneralSettings() {
  const [recentFilesCount, setRecentFilesCountState] = useState<number>(() => {
    if (typeof window === "undefined") return DEFAULT_COUNT;
    const stored = parseInt(localStorage.getItem(STORAGE_KEY) || "", 10);
    return Number.isFinite(stored) && stored >= MIN_COUNT && stored <= MAX_COUNT
      ? stored
      : DEFAULT_COUNT;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, String(recentFilesCount));
    } catch {
      // Ignore quota / privacy-mode write failures.
    }
  }, [recentFilesCount]);

  const setRecentFilesCount = useCallback((n: number) => {
    setRecentFilesCountState(
      Math.max(MIN_COUNT, Math.min(MAX_COUNT, Math.round(n))),
    );
  }, []);

  return { recentFilesCount, setRecentFilesCount };
}
