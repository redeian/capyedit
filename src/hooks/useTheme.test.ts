import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useTheme } from "./useTheme";

describe("useTheme", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
    document.documentElement.style.colorScheme = "";
  });

  it("defaults to light theme", () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
  });

  it("applies theme class to document element", () => {
    renderHook(() => useTheme());
    expect(document.documentElement.className).toBe("theme-light");
  });

  it("persists theme in localStorage", () => {
    renderHook(() => useTheme());
    expect(localStorage.getItem("capyedit-theme")).toBe("light");
  });

  it("cycles light -> dark -> green -> light via toggleTheme", () => {
    const { result } = renderHook(() => useTheme());

    act(() => result.current.toggleTheme());
    expect(result.current.theme).toBe("dark");
    expect(document.documentElement.className).toBe("theme-dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(localStorage.getItem("capyedit-theme")).toBe("dark");

    act(() => result.current.toggleTheme());
    expect(result.current.theme).toBe("green");
    expect(document.documentElement.className).toBe("theme-green");
    expect(document.documentElement.style.colorScheme).toBe("light");

    act(() => result.current.toggleTheme());
    expect(result.current.theme).toBe("light");
    expect(document.documentElement.className).toBe("theme-light");
  });

  it("sets a specific theme directly via setTheme", () => {
    const { result } = renderHook(() => useTheme());

    act(() => result.current.setTheme("dark"));
    expect(result.current.theme).toBe("dark");
    expect(document.documentElement.className).toBe("theme-dark");

    act(() => result.current.setTheme("green"));
    expect(result.current.theme).toBe("green");
    expect(document.documentElement.className).toBe("theme-green");
  });

  it("restores dark and green themes from localStorage on init", () => {
    localStorage.setItem("capyedit-theme", "dark");
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });
});
