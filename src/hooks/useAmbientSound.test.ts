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
    vi.spyOn(ambientEngine, "setPreset").mockImplementation(() => {});
  });

  it("initializes with ambient sound enabled and forest preset by default", () => {
    const { result } = renderHook(() => useAmbientSound(false));
    expect(result.current.ambientEnabled).toBe(true);
    expect(result.current.ambientPreset).toBe("forest");
  });

  it("cycles presets and persists to localStorage", () => {
    const { result } = renderHook(() => useAmbientSound(true));
    expect(ambientEngine.start).toHaveBeenCalledWith({ preset: "forest", volume: 0.22 });

    act(() => {
      result.current.cycleAmbientPreset();
    });
    expect(result.current.ambientPreset).toBe("wind");
    expect(localStorage.getItem("capyedit_zen_ambient_sound_preset")).toBe("wind");
    expect(ambientEngine.setPreset).toHaveBeenCalledWith("wind");

    act(() => {
      result.current.updateAmbientPreset("rain");
    });
    expect(result.current.ambientPreset).toBe("rain");
    expect(localStorage.getItem("capyedit_zen_ambient_sound_preset")).toBe("rain");
  });

  it("toggles ambient sound on and off", () => {
    const { result } = renderHook(() => useAmbientSound(true));
    act(() => {
      result.current.toggleAmbient();
    });
    expect(result.current.ambientEnabled).toBe(false);
    expect(localStorage.getItem("capyedit_zen_ambient_sound_enabled")).toBe("false");
    expect(ambientEngine.stop).toHaveBeenCalled();
  });
});
