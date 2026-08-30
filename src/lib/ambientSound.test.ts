import { describe, it, expect, vi, beforeEach } from "vitest";
import { ambientEngine } from "./ambientSound";

describe("ambientSound", () => {
  beforeEach(() => {
    const mockAudioContext = {
      currentTime: 0,
      state: "running",
      sampleRate: 44100,
      destination: {},
      createGain: vi.fn().mockReturnValue({
        connect: vi.fn(),
        disconnect: vi.fn(),
        gain: {
          value: 0.35,
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
          cancelScheduledValues: vi.fn(),
        },
      }),
      createOscillator: vi.fn().mockReturnValue({
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
      }),
      createBuffer: vi.fn().mockReturnValue({
        getChannelData: vi.fn().mockReturnValue(new Float32Array(100)),
      }),
      createBufferSource: vi.fn().mockReturnValue({
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }),
      createBiquadFilter: vi.fn().mockReturnValue({
        connect: vi.fn(),
        disconnect: vi.fn(),
        frequency: { setValueAtTime: vi.fn() },
        Q: { setValueAtTime: vi.fn() },
      }),
      resume: vi.fn().mockResolvedValue(undefined),
    };

    (window as any).AudioContext = function () {
      return mockAudioContext;
    };
  });

  it("starts and stops ambient engine without error", () => {
    expect(() => ambientEngine.start({ preset: "forest", volume: 0.4 })).not.toThrow();
    expect(() => ambientEngine.setVolume(0.5)).not.toThrow();
    expect(() => ambientEngine.setPreset("river")).not.toThrow();
    expect(() => ambientEngine.stop()).not.toThrow();
  });
});
