import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useGeneralSettings } from "./useGeneralSettings";

const STORAGE_KEY = "capyedit-recent-files-count";

describe("useGeneralSettings", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults to 5 recent files", () => {
    const { result } = renderHook(() => useGeneralSettings());
    expect(result.current.recentFilesCount).toBe(5);
  });

  it("persists the count to localStorage", () => {
    const { result } = renderHook(() => useGeneralSettings());
    act(() => result.current.setRecentFilesCount(8));
    expect(result.current.recentFilesCount).toBe(8);
    expect(localStorage.getItem(STORAGE_KEY)).toBe("8");
  });

  it("clamps the count to the allowed range", () => {
    const { result } = renderHook(() => useGeneralSettings());
    act(() => result.current.setRecentFilesCount(0));
    expect(result.current.recentFilesCount).toBe(1);
    act(() => result.current.setRecentFilesCount(999));
    expect(result.current.recentFilesCount).toBe(20);
  });

  it("loads a stored value on init", () => {
    localStorage.setItem(STORAGE_KEY, "12");
    const { result } = renderHook(() => useGeneralSettings());
    expect(result.current.recentFilesCount).toBe(12);
  });
});
