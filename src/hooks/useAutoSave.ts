import { useCallback, useRef, useEffect } from "react";

const STORAGE_KEY = "capyedit-autosave";

export interface AutoSaveData {
  content: string;
  name: string;
  path: string | null;
  timestamp: number;
}

export function useAutoSave() {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback((): AutoSaveData | null => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as AutoSaveData;
    } catch {
      return null;
    }
  }, []);

  const save = useCallback((data: AutoSaveData) => {
    // Debounce: clear previous timer
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch (e) {
        console.error("Auto-save failed:", e);
      }
    }, 500);
  }, []);

  const flush = useCallback(() => {
    // Immediately write any pending save
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clear = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  return { load, save, flush, clear };
}
