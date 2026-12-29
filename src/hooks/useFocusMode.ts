import { useState, useEffect, useCallback, useRef } from "react";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

/**
 * Manages distraction-free Focus/Zen Mode state, fullscreen synchronization
 * with Tauri / browser Fullscreen API, and the auto-fading exit control.
 */
export function useFocusMode() {
  const [zenMode, setZenMode] = useState(false);
  const [showZenExit, setShowZenExit] = useState(false);
  const zenExitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleToggleZenMode = useCallback(() => {
    setZenMode((prev) => !prev);
  }, []);

  const handleExitZenMode = useCallback(() => {
    setZenMode(false);
  }, []);

  // Sync fullscreen state with Tauri window API and HTML5 fallback
  useEffect(() => {
    const applyFullscreen = async () => {
      try {
        const appWindow = getCurrentWebviewWindow();
        await appWindow.setFullscreen(zenMode);
      } catch {
        // Fallback for browser / non-Tauri test environments
        if (zenMode) {
          if (document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen().catch(() => {});
          }
        } else if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      }
    };
    void applyFullscreen();
  }, [zenMode]);

  // Listen for fullscreenchange to keep state in sync if exited via OS
  useEffect(() => {
    const handler = () => {
      if (!document.fullscreenElement && zenMode) {
        setZenMode(false);
      }
    };
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, [zenMode]);

  // Auto-fade timeout for Focus mode exit button
  const handleZenMouseMove = useCallback(() => {
    if (!zenMode) return;
    setShowZenExit(true);
    if (zenExitTimerRef.current) clearTimeout(zenExitTimerRef.current);
    zenExitTimerRef.current = setTimeout(() => setShowZenExit(false), 2500);
  }, [zenMode]);

  useEffect(() => {
    if (!zenMode) {
      setShowZenExit(false);
      if (zenExitTimerRef.current) {
        clearTimeout(zenExitTimerRef.current);
        zenExitTimerRef.current = null;
      }
    }
  }, [zenMode]);

  useEffect(() => {
    return () => {
      if (zenExitTimerRef.current) {
        clearTimeout(zenExitTimerRef.current);
      }
    };
  }, []);

  return {
    zenMode,
    showZenExit,
    handleToggleZenMode,
    handleExitZenMode,
    handleZenMouseMove,
  };
}
