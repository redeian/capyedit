import { describe, it, expect, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { fireEvent } from "@testing-library/react";
import { useAppShortcuts, type UseAppShortcutsOptions } from "./useAppShortcuts";

function makeOptions(overrides: Partial<UseAppShortcutsOptions> = {}): UseAppShortcutsOptions {
  return {
    editor: null,
    editorRef: { current: null },
    isMarkdownRef: { current: true },
    isLatexRef: { current: false },
    rawModeRef: { current: false },
    rawMode: false,
    zenMode: false,
    onExitZenMode: vi.fn(),
    onZoomIn: vi.fn(),
    onZoomOut: vi.fn(),
    onResetZoom: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    onNewWindow: vi.fn(),
    onNewFile: vi.fn(),
    onOpenFile: vi.fn(),
    onSaveFile: vi.fn(),
    onSaveFileAs: vi.fn(),
    onCloseWindow: vi.fn(),
    onCloseAllWindows: vi.fn(),
    onToggleSidebar: vi.fn(),
    onToggleFindReplace: vi.fn(),
    onToggleUniversalSearch: vi.fn(),
    onToggleGrammarPanel: vi.fn(),
    onToggleLatexPreview: vi.fn(),
    onCompileLatex: vi.fn(),
    onToggleRawMode: vi.fn(),
    onToggleAiPanel: vi.fn(),
    onToggleShortcutsHelp: vi.fn(),
    onOpenSlashMenu: vi.fn(),
    onToggleWordWrap: vi.fn(),
    onTogglePresentMode: vi.fn(),
    ...overrides,
  };
}

describe("useAppShortcuts", () => {
  it("routes Cmd+?, Cmd+Shift+/, Cmd+/, Cmd+J, and Cmd+S without collision", () => {
    const opts = makeOptions();
    renderHook(() => useAppShortcuts(opts));

    fireEvent.keyDown(window, { key: "?", metaKey: true, shiftKey: true });
    expect(opts.onToggleShortcutsHelp).toHaveBeenCalledTimes(1);
    expect(opts.onToggleAiPanel).not.toHaveBeenCalled();

    fireEvent.keyDown(window, { key: "/", metaKey: true, shiftKey: true });
    expect(opts.onToggleAiPanel).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "/", metaKey: true });
    expect(opts.onOpenSlashMenu).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "j", metaKey: true });
    expect(opts.onToggleAiPanel).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(window, { key: "s", metaKey: true });
    expect(opts.onSaveFile).toHaveBeenCalledTimes(1);
  });

  it("exits focus mode on Escape and toggles word wrap on Alt+Z in source/LaTeX mode", () => {
    const opts = makeOptions({
      zenMode: true,
      isLatexRef: { current: true },
    });
    renderHook(() => useAppShortcuts(opts));

    fireEvent.keyDown(window, { key: "Escape" });
    expect(opts.onExitZenMode).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "z", code: "KeyZ", altKey: true });
    expect(opts.onToggleWordWrap).toHaveBeenCalledTimes(1);
  });
});
