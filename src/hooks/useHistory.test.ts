import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useHistory } from "./useHistory";

describe("useHistory", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("undoes and redoes a single edit", () => {
    const { result } = renderHook(() => useHistory("base"));
    act(() => result.current.record("base+edit"));
    expect(result.current.undo()).toBe("base");
    expect(result.current.undo()).toBeNull();
    expect(result.current.redo()).toBe("base+edit");
    expect(result.current.redo()).toBeNull();
  });

  it("groups rapid consecutive edits into a single undo step (coalescing)", () => {
    const { result } = renderHook(() => useHistory(""));
    act(() => result.current.record("a"));
    // No time advance — still inside the coalescing window.
    act(() => result.current.record("ab"));
    act(() => result.current.record("abc"));

    // One undo should jump straight back to before the typing burst.
    expect(result.current.undo()).toBe("");
    expect(result.current.redo()).toBe("abc");
  });

  it("starts a new undo step after a pause longer than the coalescing window", () => {
    const { result } = renderHook(() => useHistory(""));
    act(() => result.current.record("a"));
    act(() => vi.advanceTimersByTime(1000));
    act(() => result.current.record("ab"));
    act(() => vi.advanceTimersByTime(1000));
    act(() => result.current.record("abc"));

    expect(result.current.undo()).toBe("ab");
    expect(result.current.undo()).toBe("a");
    expect(result.current.undo()).toBe("");
  });

  it("clears the redo stack when new edits are recorded", () => {
    const { result } = renderHook(() => useHistory(""));
    act(() => result.current.record("a"));
    act(() => result.current.undo());
    expect(result.current.redo()).toBe("a");
    // New edit after undo wipes the redo history.
    act(() => result.current.record("b"));
    expect(result.current.redo()).toBeNull();
  });

  it("ignores unchanged content (no-op records)", () => {
    const { result } = renderHook(() => useHistory("same"));
    act(() => result.current.record("same"));
    expect(result.current.undo()).toBeNull();
  });

  it("reset clears history and rebases the current content", () => {
    const { result } = renderHook(() => useHistory(""));
    act(() => result.current.record("old"));
    act(() => result.current.reset("fresh-start"));
    expect(result.current.undo()).toBeNull();
    act(() => result.current.record("edited"));
    // New baseline is "fresh-start", not the pre-reset history.
    expect(result.current.undo()).toBe("fresh-start");
  });

  it("reports canUndo/canRedo state", () => {
    const { result } = renderHook(() => useHistory(""));
    expect(result.current.getState()).toMatchObject({ canUndo: false, canRedo: false });

    act(() => result.current.record("a"));
    expect(result.current.getState()).toMatchObject({ canUndo: true, canRedo: false });

    act(() => result.current.undo());
    expect(result.current.getState()).toMatchObject({ canUndo: false, canRedo: true });
  });

  it("does NOT coalesce rapid edits at different locations (position-aware)", () => {
    const { result } = renderHook(() => useHistory("abcdef"));
    // Edit the start, then (still within the time window) edit the end.
    act(() => result.current.record("Xbcdef"));
    act(() => result.current.record("Xbcdef"));
    act(() => result.current.record("Xbcdef!"));
    // The end edit starts a new step, so undo should revert just the last edit.
    expect(result.current.undo()).toBe("Xbcdef");
    expect(result.current.undo()).toBe("abcdef");
  });

  it("coalesces contiguous typing at a fixed caret into one step", () => {
    const { result } = renderHook(() => useHistory(""));
    act(() => result.current.record("h"));
    act(() => result.current.record("he"));
    act(() => result.current.record("hel"));
    act(() => result.current.record("hell"));
    act(() => result.current.record("hello"));
    // One undo reverts the whole typing burst.
    expect(result.current.undo()).toBe("");
    expect(result.current.undo()).toBeNull();
  });

  it("starts a new step when a replacement (paste/AI edit) occurs", () => {
    const { result } = renderHook(() => useHistory(""));
    act(() => result.current.record("base text"));
    // A replacement (delete + insert) should never coalesce.
    act(() => result.current.record("NEW CONTENT"));
    expect(result.current.undo()).toBe("base text");
    expect(result.current.undo()).toBe("");
  });

  it("coalesces consecutive Backspaces into a single undo step", () => {
    const { result } = renderHook(() => useHistory("hello"));
    act(() => result.current.record("hell"));
    act(() => result.current.record("hel"));
    act(() => result.current.record("he"));

    expect(result.current.undo()).toBe("hello");
    expect(result.current.undo()).toBeNull();
  });

  it("coalesces consecutive Forward-Deletes into a single undo step", () => {
    const { result } = renderHook(() => useHistory("abcd"));
    act(() => result.current.record("bcd"));
    act(() => result.current.record("cd"));
    act(() => result.current.record("d"));

    expect(result.current.undo()).toBe("abcd");
    expect(result.current.undo()).toBeNull();
  });

  it("caps undo stack size at MAX_HISTORY (200)", () => {
    const { result } = renderHook(() => useHistory("0"));
    for (let i = 1; i <= 250; i++) {
      act(() => vi.advanceTimersByTime(1000));
      act(() => result.current.record(String(i)));
    }
    expect(result.current.getState().undoCount).toBe(200);
    // Oldest retained baseline should be "50" (250 - 200).
    let last: string | null = null;
    let next: string | null;
    while ((next = result.current.undo()) !== null) {
      last = next;
    }
    expect(last).toBe("50");
  });
});
