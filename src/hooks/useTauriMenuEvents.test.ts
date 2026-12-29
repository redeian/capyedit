import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { useTauriMenuEvents, type TauriMenuHandlers } from "./useTauriMenuEvents";

function createHandlers(): TauriMenuHandlers {
  return {
    onNew: vi.fn(),
    onNewWindow: vi.fn(),
    onOpen: vi.fn(),
    onSave: vi.fn(),
    onSaveAs: vi.fn(),
    onExportPdf: vi.fn(),
    onExportWord: vi.fn(),
    onExportPptx: vi.fn(),
    onCloseWindow: vi.fn(),
    onCloseAllWindows: vi.fn(),
    onToggleSidebar: vi.fn(),
    onToggleRawMode: vi.fn(),
    onOpenSettings: vi.fn(),
    onOpenShortcuts: vi.fn(),
    onOpenAbout: vi.fn(),
    onCheckUpdates: vi.fn(),
    onOpenPresent: vi.fn(),
    onCleanupImages: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
  };
}

describe("useTauriMenuEvents", () => {
  const callbacks = new Map<string, () => void>();
  const unlistenSpy = vi.fn();

  beforeEach(() => {
    callbacks.clear();
    unlistenSpy.mockClear();
    vi.mocked(getCurrentWebviewWindow).mockReturnValue({
      listen: vi.fn(async (event: string, cb: () => void) => {
        callbacks.set(event, cb);
        return unlistenSpy;
      }),
      onCloseRequested: vi.fn().mockResolvedValue(() => {}),
      setTitle: vi.fn().mockResolvedValue(undefined),
      setTheme: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReturnType<typeof getCurrentWebviewWindow>);
    vi.mocked(listen).mockImplementation(async (event: string, cb: () => void) => {
      callbacks.set(event, cb);
      return unlistenSpy;
    });
  });

  it("registers per-window and global quit listeners, dispatches latest handlers, and cleans up", async () => {
    const first = createHandlers();
    const updated = createHandlers();

    const { rerender, unmount } = renderHook(
      ({ handlers }) => useTauriMenuEvents(handlers),
      { initialProps: { handlers: first } },
    );

    await waitFor(() => {
      expect(callbacks.has("menu-save")).toBe(true);
      expect(callbacks.has("menu-quit")).toBe(true);
    });

    rerender({ handlers: updated });
    callbacks.get("menu-save")?.();
    callbacks.get("menu-quit")?.();

    expect(first.onSave).not.toHaveBeenCalled();
    expect(updated.onSave).toHaveBeenCalledTimes(1);
    expect(updated.onCloseAllWindows).toHaveBeenCalledTimes(1);

    unmount();
    expect(unlistenSpy).toHaveBeenCalledTimes(20);
  });
});
