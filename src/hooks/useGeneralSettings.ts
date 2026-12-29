import { useState, useEffect, useCallback } from "react";

const RECENT_FILES_KEY = "capyedit-recent-files-count";
const STATUS_BAR_KEY = "capyedit-show-status-bar";
const WORD_WRAP_KEY = "capyedit-word-wrap";
const HOME_FOLDER_KEY = "capyedit-home-folder";
const DEFAULT_COUNT = 5;
const MIN_COUNT = 1;
const MAX_COUNT = 20;

/**
 * General app settings persisted to localStorage.
 * - recentFilesCount: how many recent files to show in the sidebar panel.
 * - showStatusBar: whether to display the bottom status bar.
 * - wordWrap: whether source/code/LaTeX editors soft-wrap long lines.
 * - homeFolder: optional custom CapyEditHome workspace directory path.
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

  const [wordWrap, setWordWrapState] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const stored = localStorage.getItem(WORD_WRAP_KEY);
    return stored === null ? true : stored === "true";
  });

  const [homeFolder, setHomeFolderState] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(HOME_FOLDER_KEY)?.trim() || null;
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

  useEffect(() => {
    try {
      localStorage.setItem(WORD_WRAP_KEY, String(wordWrap));
    } catch {
      // Ignore quota / privacy-mode write failures.
    }
  }, [wordWrap]);

  useEffect(() => {
    try {
      if (homeFolder === null) {
        localStorage.removeItem(HOME_FOLDER_KEY);
      } else {
        localStorage.setItem(HOME_FOLDER_KEY, homeFolder.trim());
      }
    } catch {
      // Ignore quota / privacy-mode write failures.
    }
  }, [homeFolder]);

  const setRecentFilesCount = useCallback((n: number) => {
    setRecentFilesCountState(
      Math.max(MIN_COUNT, Math.min(MAX_COUNT, Math.round(n))),
    );
  }, []);

  const setShowStatusBar = useCallback((show: boolean) => {
    setShowStatusBarState(Boolean(show));
  }, []);

  const setWordWrap = useCallback((wrap: boolean) => {
    setWordWrapState(Boolean(wrap));
  }, []);

  const toggleWordWrap = useCallback(() => {
    setWordWrapState((prev) => !prev);
  }, []);

  const setHomeFolder = useCallback((path: string | null) => {
    setHomeFolderState(path?.trim() || null);
  }, []);

  return {
    recentFilesCount,
    setRecentFilesCount,
    showStatusBar,
    setShowStatusBar,
    wordWrap,
    setWordWrap,
    toggleWordWrap,
    homeFolder,
    setHomeFolder,
  };
}
