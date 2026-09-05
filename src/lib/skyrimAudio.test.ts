import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { skyrimAudioEngine, SKYRIM_PRESETS, type SkyrimSoundscapePreset } from "./skyrimAudio";

describe("skyrimAudio", () => {
  beforeEach(() => {
    skyrimAudioEngine.stop();
  });

  afterEach(() => {
    skyrimAudioEngine.stop();
  });

  it("exports all 4 Skyrim soundscape presets", () => {
    const ids = SKYRIM_PRESETS.map((p) => p.id);
    expect(ids).toEqual(["throat-of-the-world", "sovngarde", "tavern-hearth", "aurora"]);
    expect(SKYRIM_PRESETS[0].realm).toBe("High Hrothgar");
  });

  it("starts and stops soundscapes safely without throwing in test environment", () => {
    expect(() => {
      skyrimAudioEngine.start({ preset: "throat-of-the-world", volume: 0.3 });
      skyrimAudioEngine.setPreset("sovngarde");
      skyrimAudioEngine.setVolume(0.4);
      skyrimAudioEngine.playEnterChime();
      skyrimAudioEngine.playExitSwoosh();
      skyrimAudioEngine.stop();
    }).not.toThrow();
  });

  it("handles mock AudioContext with audio node graph creation and presets", () => {
    const mockAudioNodes: any[] = [];
    class MockGainNode {
      gain = {
        value: 1,
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        cancelScheduledValues: vi.fn(),
      };
      connect = vi.fn();
      disconnect = vi.fn();
      constructor() {
        mockAudioNodes.push(this);
      }
    }

    class MockBiquadFilter {
      frequency = {
        value: 1000,
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      };
      Q = { value: 1, setValueAtTime: vi.fn() };
      type = "lowpass";
      connect = vi.fn();
      disconnect = vi.fn();
      constructor() {
        mockAudioNodes.push(this);
      }
    }

    class MockOscillator {
      frequency = {
        value: 440,
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
      };
      type = "sine";
      connect = vi.fn();
      disconnect = vi.fn();
      start = vi.fn();
      stop = vi.fn();
      constructor() {
        mockAudioNodes.push(this);
      }
    }

    class MockBufferSource {
      buffer: any = null;
      loop = false;
      connect = vi.fn();
      disconnect = vi.fn();
      start = vi.fn();
      stop = vi.fn();
      constructor() {
        mockAudioNodes.push(this);
      }
    }

    class MockAudioContext {
      currentTime = 10;
      sampleRate = 44100;
      state = "running";
      destination = {};
      createGain() {
        return new MockGainNode();
      }
      createBiquadFilter() {
        return new MockBiquadFilter();
      }
      createOscillator() {
        return new MockOscillator();
      }
      createBuffer(channels: number, length: number, sampleRate: number) {
        return {
          numberOfChannels: channels,
          length,
          sampleRate,
          getChannelData: () => new Float32Array(length),
        };
      }
      createBufferSource() {
        return new MockBufferSource();
      }
      resume = vi.fn().mockResolvedValue(undefined);
    }

    // Temporarily attach window.AudioContext
    const origWindow = globalThis.window;
    (globalThis as any).window = {
      AudioContext: MockAudioContext,
    };

    try {
      // Test all presets
      const presets: SkyrimSoundscapePreset[] = [
        "throat-of-the-world",
        "sovngarde",
        "tavern-hearth",
        "aurora",
      ];

      for (const preset of presets) {
        skyrimAudioEngine.start({ preset, volume: 0.5 });
        skyrimAudioEngine.setVolume(0.8);
        skyrimAudioEngine.stop();
      }

      skyrimAudioEngine.playEnterChime(0.6);
      skyrimAudioEngine.playExitSwoosh(0.5);
    } finally {
      (globalThis as any).window = origWindow;
    }
  });
});
