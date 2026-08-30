import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { useTypingSound } from "./useTypingSound";

describe("useTypingSound", () => {
  beforeEach(() => {
    localStorage.clear();
    const mockAudioContext = {
      currentTime: 0,
      state: "running",
      sampleRate: 44100,
      destination: {},
      createGain: vi.fn().mockReturnValue({
        connect: vi.fn(),
        gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      }),
      createOscillator: vi.fn().mockReturnValue({
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      }),
      createBuffer: vi.fn().mockReturnValue({
        getChannelData: vi.fn().mockReturnValue(new Float32Array(100)),
      }),
      createBufferSource: vi.fn().mockReturnValue({
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }),
      createBiquadFilter: vi.fn().mockReturnValue({
        connect: vi.fn(),
        frequency: { setValueAtTime: vi.fn() },
        Q: { setValueAtTime: vi.fn() },
      }),
      resume: vi.fn().mockResolvedValue(undefined),
    };
    (window as any).AudioContext = function () {
      return mockAudioContext;
    };
  });

  it("initializes with sound enabled by default", () => {
    const { result } = renderHook(() => useTypingSound());
    expect(result.current.soundEnabled).toBe(true);
    expect(result.current.soundStyle).toBe("typewriter");
  });

  it("toggles sound on and off and persists to localStorage", () => {
    const { result } = renderHook(() => useTypingSound());
    act(() => {
      result.current.toggleSound();
    });
    expect(result.current.soundEnabled).toBe(false);
    expect(localStorage.getItem("capyedit_typing_sound_enabled")).toBe("false");

    act(() => {
      result.current.toggleSound();
    });
    expect(result.current.soundEnabled).toBe(true);
    expect(localStorage.getItem("capyedit_typing_sound_enabled")).toBe("true");
  });

  it("updates sound style and persists", () => {
    const { result } = renderHook(() => useTypingSound());
    act(() => {
      result.current.updateSoundStyle("mechanical");
    });
    expect(result.current.soundStyle).toBe("mechanical");
    expect(localStorage.getItem("capyedit_typing_sound_style")).toBe("mechanical");
  });
});
