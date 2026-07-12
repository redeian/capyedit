import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useTheme } from "./useTheme";

describe("useTheme", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
  });

  it("defaults to light theme", () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe("light");
  });

  it("applies theme class to document element", () => {
    renderHook(() => useTheme());
    expect(document.documentElement.className).toBe("theme-light");
  });

  it("persists theme in localStorage", () => {
    renderHook(() => useTheme());
    expect(localStorage.getItem("capyedit-theme")).toBe("light");
  });

  it("toggles from light to green", () => {
    const { result } = renderHook(() => useTheme());

    act(() => {
      result.current.toggleTheme();
    });

    expect(result.current.theme).toBe("green");
    expect(document.documentElement.className).toBe("theme-green");
    expect(localStorage.getItem("capyedit-theme")).toBe("green");
  });

  it("toggles from green back to light", () => {
    localStorage.setItem("capyedit-theme", "green");
    const { result } = renderHook(() => useTheme());

    expect(result.current.theme).toBe("green");

    act(() => {
      result.current.toggleTheme();
    });

    expect(result.current.theme).toBe("light");
  });

  it("restores theme from localStorage on init", () => {
    localStorage.setItem("capyedit-theme", "green");
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe("green");
  });

  it("passes through unknown stored value (no validation)", () => {
    localStorage.setItem("capyedit-theme", "dark");
    const { result } = renderHook(() => useTheme());
    // The hook uses a TypeScript cast, not runtime validation
    expect(result.current.theme).toBe("dark");
  });
});
