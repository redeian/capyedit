import { describe, it, expect, vi, beforeEach } from "vitest";
import { playKeystrokeSound } from "./typingSound";

describe("typingSound", () => {
  beforeEach(() => {
    const mockAudioContext = {
      currentTime: 0,
      state: "running",
      sampleRate: 44100,
      destination: {},
      createGain: vi.fn().mockReturnValue({
        connect: vi.fn(),
        gain: {
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
      }),
      createOscillator: vi.fn().mockReturnValue({
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        frequency: {
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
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
        frequency: {
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        Q: { setValueAtTime: vi.fn() },
      }),
      resume: vi.fn().mockResolvedValue(undefined),
    };

    (window as any).AudioContext = function () {
      return mockAudioContext;
    };
  });

  it("plays a regular keystroke without error", () => {
    expect(() => playKeystrokeSound("a", { style: "typewriter", volume: 0.5 })).not.toThrow();
  });

  it("plays spacebar with deeper thud without error", () => {
    expect(() => playKeystrokeSound(" ", { style: "mechanical", volume: 0.5 })).not.toThrow();
  });

  it("plays enter with chime without error", () => {
    expect(() => playKeystrokeSound("Enter", { style: "typewriter", volume: 0.5 })).not.toThrow();
  });

  it("plays backspace without error", () => {
    expect(() => playKeystrokeSound("Backspace", { style: "soft", volume: 0.5 })).not.toThrow();
  });

  it("does nothing if volume is 0", () => {
    expect(() => playKeystrokeSound("a", { volume: 0 })).not.toThrow();
  });

  describe("quill style", () => {
    it("plays quill regular key scratch sound without error", () => {
      expect(() => playKeystrokeSound("e", { style: "quill", volume: 0.4 })).not.toThrow();
    });

    it("plays quill spacebar ink/nib drag sound without error", () => {
      expect(() => playKeystrokeSound(" ", { style: "quill", volume: 0.4 })).not.toThrow();
    });

    it("plays quill enter line flourish sound without error", () => {
      expect(() => playKeystrokeSound("Enter", { style: "quill", volume: 0.4 })).not.toThrow();
    });

    it("plays quill backspace scratch without error", () => {
      expect(() => playKeystrokeSound("Backspace", { style: "quill", volume: 0.4 })).not.toThrow();
    });
  });
});
