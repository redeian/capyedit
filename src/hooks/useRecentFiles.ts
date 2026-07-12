import { useState, useCallback } from "react";

export interface RecentFile {
  path: string;
  name: string;
  openedAt: number; // timestamp
}

const STORAGE_KEY = "capyedit-recent-files";
const MAX_RECENT_FILES = 10;

function loadRecentFiles(): RecentFile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as RecentFile[];
  } catch {
    return [];
  }
}

function saveRecentFiles(files: RecentFile[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(files));
}

export function useRecentFiles() {
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>(loadRecentFiles);

  const addRecentFile = useCallback((path: string, name: string) => {
    setRecentFiles((prev) => {
      // Remove duplicate if exists
      const filtered = prev.filter((f) => f.path !== path);
      // Add to front
      const updated = [{ path, name, openedAt: Date.now() }, ...filtered].slice(
        0,
        MAX_RECENT_FILES,
      );
      saveRecentFiles(updated);
      return updated;
    });
  }, []);

  const removeRecentFile = useCallback((path: string) => {
    setRecentFiles((prev) => {
      const updated = prev.filter((f) => f.path !== path);
      saveRecentFiles(updated);
      return updated;
    });
  }, []);

  const clearRecentFiles = useCallback(() => {
    setRecentFiles([]);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  return {
    recentFiles,
    addRecentFile,
    removeRecentFile,
    clearRecentFiles,
  };
}
