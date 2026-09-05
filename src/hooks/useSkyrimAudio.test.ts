import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { useSkyrimAudio } from "./useSkyrimAudio";
import { skyrimAudioEngine } from "../lib/skyrimAudio";

describe("useSkyrimAudio", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(skyrimAudioEngine, "start").mockImplementation(() => {});
    vi.spyOn(skyrimAudioEngine, "stop").mockImplementation(() => {});
    vi.spyOn(skyrimAudioEngine, "setVolume").mockImplementation(() => {});
    vi.spyOn(skyrimAudioEngine, "setPreset").mockImplementation(() => {});
  });

  it("initializes with default soundscape and audio enabled", () => {
    const { result } = renderHook(() => useSkyrimAudio(false));
    expect(result.current.skyrimAudioEnabled).toBe(true);
    expect(result.current.soundscape).toBe("throat-of-the-world");
    expect(result.current.volume).toBe(0.35);
  });

  it("persists and reads initial state from localStorage", () => {
    localStorage.setItem("capyedit_skyrim_audio_enabled", "false");
    localStorage.setItem("capyedit_skyrim_soundscape", "sovngarde");
    localStorage.setItem("capyedit_skyrim_volume", "0.5");

    const { result } = renderHook(() => useSkyrimAudio(false));
    expect(result.current.skyrimAudioEnabled).toBe(false);
    expect(result.current.soundscape).toBe("sovngarde");
    expect(result.current.volume).toBe(0.5);
  });

  it("toggles audio and updates localStorage", () => {
    const { result } = renderHook(() => useSkyrimAudio(true));
    expect(skyrimAudioEngine.start).toHaveBeenCalledWith({
      preset: "throat-of-the-world",
      volume: 0.35,
    });

    act(() => {
      result.current.toggleSkyrimAudio();
    });

    expect(result.current.skyrimAudioEnabled).toBe(false);
    expect(localStorage.getItem("capyedit_skyrim_audio_enabled")).toBe("false");
    expect(skyrimAudioEngine.stop).toHaveBeenCalled();

    act(() => {
      result.current.toggleSkyrimAudio();
    });

    expect(result.current.skyrimAudioEnabled).toBe(true);
    expect(localStorage.getItem("capyedit_skyrim_audio_enabled")).toBe("true");
  });

  it("cycles soundscapes through all 4 presets and persists", () => {
    const { result } = renderHook(() => useSkyrimAudio(true));
    expect(result.current.soundscape).toBe("throat-of-the-world");

    // Cycle 1: throat-of-the-world -> sovngarde
    act(() => {
      result.current.cycleSoundscape();
    });
    expect(result.current.soundscape).toBe("sovngarde");
    expect(localStorage.getItem("capyedit_skyrim_soundscape")).toBe("sovngarde");
    expect(skyrimAudioEngine.setPreset).toHaveBeenCalledWith("sovngarde");

    // Cycle 2: sovngarde -> tavern-hearth
    act(() => {
      result.current.cycleSoundscape();
    });
    expect(result.current.soundscape).toBe("tavern-hearth");
    expect(localStorage.getItem("capyedit_skyrim_soundscape")).toBe("tavern-hearth");

    // Cycle 3: tavern-hearth -> aurora
    act(() => {
      result.current.cycleSoundscape();
    });
    expect(result.current.soundscape).toBe("aurora");
    expect(localStorage.getItem("capyedit_skyrim_soundscape")).toBe("aurora");

    // Cycle 4: aurora -> throat-of-the-world
    act(() => {
      result.current.cycleSoundscape();
    });
    expect(result.current.soundscape).toBe("throat-of-the-world");
    expect(localStorage.getItem("capyedit_skyrim_soundscape")).toBe("throat-of-the-world");
  });

  it("updates soundscape explicitly via updateSoundscape", () => {
    const { result } = renderHook(() => useSkyrimAudio(true));
    act(() => {
      result.current.updateSoundscape("aurora");
    });
    expect(result.current.soundscape).toBe("aurora");
    expect(localStorage.getItem("capyedit_skyrim_soundscape")).toBe("aurora");
    expect(skyrimAudioEngine.setPreset).toHaveBeenCalledWith("aurora");
  });

  it("updates volume and persists to localStorage", () => {
    const { result } = renderHook(() => useSkyrimAudio(true));
    act(() => {
      result.current.updateVolume(0.65);
    });
    expect(result.current.volume).toBe(0.65);
    expect(localStorage.getItem("capyedit_skyrim_volume")).toBe("0.65");
    expect(skyrimAudioEngine.setVolume).toHaveBeenCalledWith(0.65);
  });

  it("stops audio engine when zenActive becomes false", () => {
    let zen = true;
    const { rerender } = renderHook(() => useSkyrimAudio(zen));
    expect(skyrimAudioEngine.start).toHaveBeenCalled();

    zen = false;
    rerender();
    expect(skyrimAudioEngine.stop).toHaveBeenCalled();
  });
});
