import { useEffect, useRef } from "react";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

export interface TauriMenuHandlers {
  onNew: () => void;
  onNewWindow: () => void;
  onOpen: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onExportPdf: () => void;
  onExportWord: () => void;
  onExportPptx: () => void;
  onCloseWindow: () => void;
  onCloseAllWindows: () => void;
  onToggleSidebar: () => void;
  onToggleRawMode: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
  onOpenAbout: () => void;
  onCheckUpdates: () => void;
  onOpenPresent: () => void;
  onCleanupImages: () => void;
  onUndo: () => void;
  onRedo: () => void;
}

/**
 * Subscribe to native macOS / Tauri menu bar events.
 * Per-window events use `getCurrentWebviewWindow().listen()` for defense in depth;
 * only `menu-quit` listens globally so all open windows can close together.
 */
export function useTauriMenuEvents(handlers: TauriMenuHandlers): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    let active = true;
    const unlisteners: UnlistenFn[] = [];

    const setup = async () => {
      const win = getCurrentWebviewWindow();
      const windowEvents: Array<[string, (h: TauriMenuHandlers) => void]> = [
        ["menu-new", (h) => h.onNew()],
        ["menu-new-window", (h) => h.onNewWindow()],
        ["menu-open", (h) => h.onOpen()],
        ["menu-save", (h) => h.onSave()],
        ["menu-save-as", (h) => h.onSaveAs()],
        ["menu-export-pdf", (h) => h.onExportPdf()],
        ["menu-export-word", (h) => h.onExportWord()],
        ["menu-export-pptx", (h) => h.onExportPptx()],
        ["menu-close-window", (h) => h.onCloseWindow()],
        ["menu-toggle-sidebar", (h) => h.onToggleSidebar()],
        ["menu-toggle-source", (h) => h.onToggleRawMode()],
        ["menu-ai-settings", (h) => h.onOpenSettings()],
        ["menu-shortcuts", (h) => h.onOpenShortcuts()],
        ["menu-about", (h) => h.onOpenAbout()],
        ["menu-check-updates", (h) => h.onCheckUpdates()],
        ["menu-present", (h) => h.onOpenPresent()],
        ["menu-cleanup-images", (h) => h.onCleanupImages()],
        ["menu-undo", (h) => h.onUndo()],
        ["menu-redo", (h) => h.onRedo()],
      ];

      for (const [event, dispatch] of windowEvents) {
        const unlisten = await win.listen(event, () => dispatch(handlersRef.current));
        if (!active) {
          unlisten();
          return;
        }
        unlisteners.push(unlisten);
      }

      const unlistenQuit = await listen("menu-quit", () => {
        handlersRef.current.onCloseAllWindows();
      });
      if (!active) {
        unlistenQuit();
        return;
      }
      unlisteners.push(unlistenQuit);
    };

    void setup();

    return () => {
      active = false;
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, []);
}
