import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useGeneralSettings } from "./useGeneralSettings";

describe("useGeneralSettings", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults recentFilesCount to 5", () => {
    const { result } = renderHook(() => useGeneralSettings());
    expect(result.current.recentFilesCount).toBe(5);
  });

  it("defaults showStatusBar to true", () => {
    const { result } = renderHook(() => useGeneralSettings());
    expect(result.current.showStatusBar).toBe(true);
  });

  it("loads showStatusBar from localStorage", () => {
    localStorage.setItem("capyedit-show-status-bar", "false");
    const { result } = renderHook(() => useGeneralSettings());
    expect(result.current.showStatusBar).toBe(false);
  });

  it("updates showStatusBar and persists to localStorage", () => {
    const { result } = renderHook(() => useGeneralSettings());
    act(() => {
      result.current.setShowStatusBar(false);
    });
    expect(result.current.showStatusBar).toBe(false);
    expect(localStorage.getItem("capyedit-show-status-bar")).toBe("false");

    act(() => {
      result.current.setShowStatusBar(true);
    });
    expect(result.current.showStatusBar).toBe(true);
    expect(localStorage.getItem("capyedit-show-status-bar")).toBe("true");
  });

  it("persists count changes to localStorage", () => {
    const { result } = renderHook(() => useGeneralSettings());
    act(() => {
      result.current.setRecentFilesCount(10);
    });
    expect(result.current.recentFilesCount).toBe(10);
    expect(localStorage.getItem("capyedit-recent-files-count")).toBe("10");
  });

  it("clamps count between 1 and 20", () => {
    const { result } = renderHook(() => useGeneralSettings());
    act(() => {
      result.current.setRecentFilesCount(99);
    });
    expect(result.current.recentFilesCount).toBe(20);

    act(() => {
      result.current.setRecentFilesCount(-5);
    });
    expect(result.current.recentFilesCount).toBe(1);
  });

  it("defaults homeFolder to null and persists custom homeFolder changes", () => {
    const { result } = renderHook(() => useGeneralSettings());
    expect(result.current.homeFolder).toBeNull();

    act(() => result.current.setHomeFolder("/Users/me/NotesHome"));
    expect(result.current.homeFolder).toBe("/Users/me/NotesHome");
    expect(localStorage.getItem("capyedit-home-folder")).toBe("/Users/me/NotesHome");

    act(() => result.current.setHomeFolder(null));
    expect(result.current.homeFolder).toBeNull();
    expect(localStorage.getItem("capyedit-home-folder")).toBeNull();
  });

  it("defaults wordWrap to true, loads from localStorage, and toggles with persistence", () => {
    const { result } = renderHook(() => useGeneralSettings());
    expect(result.current.wordWrap).toBe(true);

    act(() => {
      result.current.toggleWordWrap();
    });
    expect(result.current.wordWrap).toBe(false);
    expect(localStorage.getItem("capyedit-word-wrap")).toBe("false");

    const { result: reloaded } = renderHook(() => useGeneralSettings());
    expect(reloaded.current.wordWrap).toBe(false);

    act(() => {
      reloaded.current.setWordWrap(true);
    });
    expect(reloaded.current.wordWrap).toBe(true);
    expect(localStorage.getItem("capyedit-word-wrap")).toBe("true");
  });
});
