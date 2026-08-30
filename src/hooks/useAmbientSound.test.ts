import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { useAmbientSound } from "./useAmbientSound";
import { ambientEngine } from "../lib/ambientSound";

describe("useAmbientSound", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(ambientEngine, "start").mockImplementation(() => {});
    vi.spyOn(ambientEngine, "stop").mockImplementation(() => {});
    vi.spyOn(ambientEngine, "setVolume").mockImplementation(() => {});
  });

  it("initializes with ambient sound enabled by default", () => {
    const { result } = renderHook(() => useAmbientSound(false, "canopy"));
    expect(result.current.ambientEnabled).toBe(true);
  });

  it("toggles ambient sound on and off and persists to localStorage", () => {
    const { result } = renderHook(() => useAmbientSound(true, "canopy"));
    expect(ambientEngine.start).toHaveBeenCalled();

    act(() => {
      result.current.toggleAmbient();
    });
    expect(result.current.ambientEnabled).toBe(false);
    expect(localStorage.getItem("capyedit_zen_ambient_sound_enabled")).toBe("false");
    expect(ambientEngine.stop).toHaveBeenCalled();
  });
});
