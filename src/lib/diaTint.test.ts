import { describe, it, expect, beforeEach } from "vitest";
import {
  DIA_MOOD_PRESETS,
  DEFAULT_PROFILE_TINT,
  normalizeTint,
  computeDiaThemeVars,
  applyProfileTint,
  clearProfileTint,
  tintSwatchColor,
} from "./diaTint";

describe("diaTint", () => {
  beforeEach(() => {
    document.documentElement.className = "theme-light";
    clearProfileTint(document.documentElement);
  });

  it("exposes 7 curated mood presets including Neutral and Skyline", () => {
    expect(DIA_MOOD_PRESETS).toHaveLength(7);
    expect(DIA_MOOD_PRESETS.map((p) => p.name)).toEqual([
      "Neutral",
      "Skyline",
      "Peach",
      "Matcha",
      "Lavender",
      "Rose",
      "Sunbeam",
    ]);
  });

  it("normalizes out-of-range hue, saturation, and intensity values", () => {
    expect(normalizeTint({ hue: 400, saturation: 150, intensity: -10 })).toEqual({
      hue: 40,
      saturation: 100,
      intensity: 0,
    });
    expect(normalizeTint({ hue: -30, saturation: 50, intensity: 60 })).toEqual({
      hue: 330,
      saturation: 50,
      intensity: 60,
    });
    expect(
      normalizeTint({ hue: Number.NaN, saturation: Infinity, intensity: -Infinity }),
    ).toEqual(DEFAULT_PROFILE_TINT);
    expect(normalizeTint({})).toEqual(DEFAULT_PROFILE_TINT);
    expect(normalizeTint({ hue: 100 })).toEqual({
      hue: 100,
      saturation: DEFAULT_PROFILE_TINT.saturation,
      intensity: DEFAULT_PROFILE_TINT.intensity,
    });
  });

  it("returns empty overrides when intensity is 0 (neutral monochrome)", () => {
    expect(computeDiaThemeVars({ hue: 212, saturation: 80, intensity: 0 }, "light")).toEqual({});
    expect(computeDiaThemeVars({ hue: 22, saturation: 80, intensity: 0 }, "dark")).toEqual({});
  });

  it("computes readable theme-specific accent and ambient backdrop vars when intensity > 0", () => {
    const lightVars = computeDiaThemeVars({ hue: 22, saturation: 84, intensity: 50 }, "light");
    const darkVars = computeDiaThemeVars({ hue: 22, saturation: 84, intensity: 50 }, "dark");
    const greenVars = computeDiaThemeVars({ hue: 22, saturation: 84, intensity: 50 }, "green");

    expect(lightVars["--accent"]).toMatch(/^hsl\(22,\s*\d+%,\s*46%\)$/);
    expect(darkVars["--accent"]).toMatch(/^hsl\(22,\s*\d+%,\s*64%\)$/);
    expect(greenVars["--accent"]).toMatch(/^hsl\(22,\s*\d+%,\s*40%\)$/);
    expect(lightVars["--dia-ambient-bg"]).toContain("radial-gradient");
    expect(darkVars["--dia-ambient-bg"]).toContain("radial-gradient");
    expect(lightVars["--glass-bg"]).toContain("color-mix");
    expect(lightVars["--bg-editor"]).toBeUndefined();
  });

  it("applyProfileTint sets inline CSS vars without modifying documentElement.className and clears at intensity 0", () => {
    applyProfileTint(DEFAULT_PROFILE_TINT, "light", document.documentElement);
    expect(document.documentElement.className).toBe("theme-light");
    expect(document.documentElement.style.getPropertyValue("--accent")).toContain("hsl(");
    expect(document.documentElement.style.getPropertyValue("--dia-ambient-bg")).toContain("radial-gradient");

    applyProfileTint({ hue: 212, saturation: 0, intensity: 0 }, "light", document.documentElement);
    expect(document.documentElement.className).toBe("theme-light");
    expect(document.documentElement.style.getPropertyValue("--accent")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--dia-ambient-bg")).toBe("");
  });

  it("returns crisp swatch preview colors", () => {
    expect(tintSwatchColor({ hue: 212, saturation: 0, intensity: 0 }, "light")).toBe("#007AFF");
    expect(tintSwatchColor({ hue: 212, saturation: 0, intensity: 0 }, "dark")).toBe("#0A84FF");
    expect(tintSwatchColor({ hue: 212, saturation: 0, intensity: 0 }, "green")).toBe("#2D8A4E");
    expect(tintSwatchColor({ hue: 264, saturation: 74, intensity: 48 }, "light")).toContain("hsl(264");
  });
});
