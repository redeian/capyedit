import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { usePanelPresence } from "./usePanelPresence";

describe("usePanelPresence", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("initializes opened without a cold-boot entrance animation when open starts true", () => {
    const { result } = renderHook(() => usePanelPresence(true));
    expect(result.current).toEqual({ mounted: true, phase: "open" });
  });

  it("initializes unmounted when open starts false", () => {
    const { result } = renderHook(() => usePanelPresence(false));
    expect(result.current).toEqual({ mounted: false, phase: "closed" });
  });

  it("transitions false -> opening -> open and true -> closing -> closed across durationMs", () => {
    const { result, rerender } = renderHook(
      ({ open }) => usePanelPresence(open, { durationMs: 260 }),
      { initialProps: { open: false } },
    );

    rerender({ open: true });
    expect(result.current).toEqual({ mounted: true, phase: "opening" });

    act(() => {
      vi.advanceTimersByTime(259);
    });
    expect(result.current).toEqual({ mounted: true, phase: "opening" });

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toEqual({ mounted: true, phase: "open" });

    rerender({ open: false });
    expect(result.current).toEqual({ mounted: true, phase: "closing" });

    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(result.current).toEqual({ mounted: false, phase: "closed" });
  });

  it("cancels pending closing timer cleanly if toggled back open rapidly", () => {
    const { result, rerender } = renderHook(
      ({ open }) => usePanelPresence(open, { durationMs: 260 }),
      { initialProps: { open: true } },
    );

    rerender({ open: false });
    expect(result.current).toEqual({ mounted: true, phase: "closing" });

    act(() => {
      vi.advanceTimersByTime(100);
    });
    rerender({ open: true });
    expect(result.current).toEqual({ mounted: true, phase: "opening" });

    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(result.current).toEqual({ mounted: true, phase: "open" });
  });

  it("snaps immediately without lingering animation when immediate is true", () => {
    const { result, rerender } = renderHook(
      ({ open, immediate }) => usePanelPresence(open, { durationMs: 260, immediate }),
      { initialProps: { open: true, immediate: false } },
    );

    rerender({ open: false, immediate: true });
    expect(result.current).toEqual({ mounted: false, phase: "closed" });

    rerender({ open: true, immediate: true });
    expect(result.current).toEqual({ mounted: true, phase: "open" });
  });
});
