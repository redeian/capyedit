import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useFocusMode } from "./useFocusMode";

describe("useFocusMode", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("toggles and exits focus mode", () => {
    const { result } = renderHook(() => useFocusMode());
    expect(result.current.zenMode).toBe(false);

    act(() => {
      result.current.handleToggleZenMode();
    });
    expect(result.current.zenMode).toBe(true);

    act(() => {
      result.current.handleExitZenMode();
    });
    expect(result.current.zenMode).toBe(false);
  });

  it("shows exit control on mouse move and auto-fades after 2500ms", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useFocusMode());

    act(() => {
      result.current.handleToggleZenMode();
    });
    expect(result.current.showZenExit).toBe(false);

    act(() => {
      result.current.handleZenMouseMove();
    });
    expect(result.current.showZenExit).toBe(true);

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(result.current.showZenExit).toBe(false);
  });

  it("exits focus mode when OS exits fullscreen", () => {
    const { result } = renderHook(() => useFocusMode());
    act(() => {
      result.current.handleToggleZenMode();
    });
    expect(result.current.zenMode).toBe(true);

    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      value: null,
    });
    act(() => {
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    expect(result.current.zenMode).toBe(false);
  });
});
