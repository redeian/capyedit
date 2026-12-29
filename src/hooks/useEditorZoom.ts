import { useState, useEffect, useCallback } from "react";

export const STORAGE_KEY_ZOOM = "capyedit-editor-zoom";
export const MIN_ZOOM = 50;
export const MAX_ZOOM = 200;
export const DEFAULT_ZOOM = 100;
export const ZOOM_STEP = 10;

function clampZoom(val: number): number {
  if (!Number.isFinite(val)) return DEFAULT_ZOOM;
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(val)));
}

export function useEditorZoom() {
  const [zoom, setZoomState] = useState<number>(() => {
    if (typeof window === "undefined") return DEFAULT_ZOOM;
    const stored = parseInt(localStorage.getItem(STORAGE_KEY_ZOOM) || "", 10);
    return Number.isFinite(stored) ? clampZoom(stored) : DEFAULT_ZOOM;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ZOOM, String(zoom));
    } catch {
      // Ignore quota / privacy-mode write failures.
    }
  }, [zoom]);

  const setZoom = useCallback((val: number) => {
    setZoomState(clampZoom(val));
  }, []);

  const zoomIn = useCallback(() => {
    setZoomState((prev) => clampZoom(prev + ZOOM_STEP));
  }, []);

  const zoomOut = useCallback(() => {
    setZoomState((prev) => clampZoom(prev - ZOOM_STEP));
  }, []);

  const resetZoom = useCallback(() => {
    setZoomState(DEFAULT_ZOOM);
  }, []);

  return { zoom, setZoom, zoomIn, zoomOut, resetZoom };
}
