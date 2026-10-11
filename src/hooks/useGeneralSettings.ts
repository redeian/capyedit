import { useState, useEffect, useCallback } from "react";

const RECENT_FILES_KEY = "capyedit-recent-files-count";
const STATUS_BAR_KEY = "capyedit-show-status-bar";
const DEFAULT_COUNT = 5;
const MIN_COUNT = 1;
const MAX_COUNT = 20;

/**
 * General app settings persisted to localStorage.
 * - recentFilesCount: how many recent files to show in the sidebar panel.
 * - showStatusBar: whether to display the bottom status bar.
 */
export function useGeneralSettings() {
  const [recentFilesCount, setRecentFilesCountState] = useState<number>(() => {
    if (typeof window === "undefined") return DEFAULT_COUNT;
    const stored = parseInt(localStorage.getItem(RECENT_FILES_KEY) || "", 10);
    return Number.isFinite(stored) && stored >= MIN_COUNT && stored <= MAX_COUNT
      ? stored
      : DEFAULT_COUNT;
  });

  const [showStatusBar, setShowStatusBarState] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const stored = localStorage.getItem(STATUS_BAR_KEY);
    return stored === null ? true : stored === "true";
  });

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_FILES_KEY, String(recentFilesCount));
    } catch {
      // Ignore quota / privacy-mode write failures.
    }
  }, [recentFilesCount]);

  useEffect(() => {
    try {
      localStorage.setItem(STATUS_BAR_KEY, String(showStatusBar));
    } catch {
      // Ignore quota / privacy-mode write failures.
    }
  }, [showStatusBar]);

  const setRecentFilesCount = useCallback((n: number) => {
    setRecentFilesCountState(
      Math.max(MIN_COUNT, Math.min(MAX_COUNT, Math.round(n))),
    );
  }, []);

  const setShowStatusBar = useCallback((show: boolean) => {
    setShowStatusBarState(Boolean(show));
  }, []);

  return { recentFilesCount, setRecentFilesCount, showStatusBar, setShowStatusBar };
}
