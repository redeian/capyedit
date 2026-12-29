import type { Theme } from "../hooks/useTheme";

export interface ProfileTint {
  hue: number;
  saturation: number;
  intensity: number;
}

export interface DiaMoodPreset {
  id: string;
  name: string;
  tint: ProfileTint;
}

export const DEFAULT_PROFILE_TINT: ProfileTint = {
  hue: 212,
  saturation: 82,
  intensity: 48,
};

export const DIA_MOOD_PRESETS: DiaMoodPreset[] = [
  { id: "neutral", name: "Neutral", tint: { hue: 212, saturation: 0, intensity: 0 } },
  { id: "skyline", name: "Skyline", tint: { hue: 212, saturation: 82, intensity: 48 } },
  { id: "peach", name: "Peach", tint: { hue: 22, saturation: 84, intensity: 50 } },
  { id: "matcha", name: "Matcha", tint: { hue: 146, saturation: 56, intensity: 46 } },
  { id: "lavender", name: "Lavender", tint: { hue: 264, saturation: 74, intensity: 48 } },
  { id: "rose", name: "Rose", tint: { hue: 342, saturation: 78, intensity: 48 } },
  { id: "sunbeam", name: "Sunbeam", tint: { hue: 42, saturation: 84, intensity: 48 } },
];

const DIA_CSS_VAR_KEYS = [
  "--accent",
  "--accent-soft",
  "--selection-bg",
  "--dia-ambient-bg",
  "--glass-bg",
  "--glass-bg-strong",
  "--glass-border",
] as const;

interface ThemeTokenConfig {
  accentLight: number;
  softAlpha: number;
  selectionAlpha: number;
  chromeBase: string;
  washLightTop: number;
  washLightSide: number;
  washLightBase: number;
  topAlphaBase: number;
  topAlphaRange: number;
  sideAlphaBase: number;
  sideAlphaRange: number;
  baseAlphaBase: number;
  baseAlphaRange: number;
  glassBase: string;
  glassStrongBase: string;
  glassBorderBase: string;
  glassTintLight: number;
  glassStrongTintLight: number;
  defaultSwatch: string;
}

const THEME_CONFIG: Record<Theme, ThemeTokenConfig> = {
  light: {
    accentLight: 46,
    softAlpha: 0.13,
    selectionAlpha: 0.22,
    chromeBase: "#ECEEF1",
    washLightTop: 72,
    washLightSide: 76,
    washLightBase: 88,
    topAlphaBase: 0.08,
    topAlphaRange: 0.22,
    sideAlphaBase: 0.05,
    sideAlphaRange: 0.16,
    baseAlphaBase: 0.03,
    baseAlphaRange: 0.10,
    glassBase: "rgba(255, 255, 255, 0.78)",
    glassStrongBase: "rgba(255, 255, 255, 0.88)",
    glassBorderBase: "rgba(15, 23, 42, 0.10)",
    glassTintLight: 76,
    glassStrongTintLight: 80,
    defaultSwatch: "#007AFF",
  },
  dark: {
    accentLight: 64,
    softAlpha: 0.22,
    selectionAlpha: 0.32,
    chromeBase: "#141416",
    washLightTop: 46,
    washLightSide: 38,
    washLightBase: 16,
    topAlphaBase: 0.10,
    topAlphaRange: 0.24,
    sideAlphaBase: 0.06,
    sideAlphaRange: 0.16,
    baseAlphaBase: 0.04,
    baseAlphaRange: 0.12,
    glassBase: "rgba(36, 36, 40, 0.76)",
    glassStrongBase: "rgba(34, 34, 38, 0.90)",
    glassBorderBase: "rgba(255, 255, 255, 0.11)",
    glassTintLight: 42,
    glassStrongTintLight: 40,
    defaultSwatch: "#0A84FF",
  },
  green: {
    accentLight: 40,
    softAlpha: 0.13,
    selectionAlpha: 0.22,
    chromeBase: "#E4EDE5",
    washLightTop: 70,
    washLightSide: 74,
    washLightBase: 86,
    topAlphaBase: 0.08,
    topAlphaRange: 0.20,
    sideAlphaBase: 0.05,
    sideAlphaRange: 0.14,
    baseAlphaBase: 0.03,
    baseAlphaRange: 0.09,
    glassBase: "rgba(247, 252, 247, 0.80)",
    glassStrongBase: "rgba(247, 252, 247, 0.90)",
    glassBorderBase: "rgba(27, 42, 30, 0.11)",
    glassTintLight: 76,
    glassStrongTintLight: 80,
    defaultSwatch: "#2D8A4E",
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function wrapHue(hue: number): number {
  return ((Math.round(hue) % 360) + 360) % 360;
}

/** Normalize partial tint inputs into bounded hue [0, 359], saturation [0, 100], and intensity [0, 100]. */
export function normalizeTint(tint: Partial<ProfileTint>): ProfileTint {
  const rawHue = typeof tint.hue === "number" && Number.isFinite(tint.hue) ? tint.hue : DEFAULT_PROFILE_TINT.hue;
  const rawSaturation =
    typeof tint.saturation === "number" && Number.isFinite(tint.saturation)
      ? tint.saturation
      : DEFAULT_PROFILE_TINT.saturation;
  const rawIntensity =
    typeof tint.intensity === "number" && Number.isFinite(tint.intensity)
      ? tint.intensity
      : DEFAULT_PROFILE_TINT.intensity;

  return {
    hue: wrapHue(rawHue),
    saturation: clamp(Math.round(rawSaturation), 0, 100),
    intensity: clamp(Math.round(rawIntensity), 0, 100),
  };
}

/** Return a crisp CSS color string for rendering profile tint swatches and orbs. */
export function tintSwatchColor(tint: ProfileTint, baseTheme: Theme = "light"): string {
  const normalized = normalizeTint(tint);
  const cfg = THEME_CONFIG[baseTheme];
  if (normalized.intensity <= 0) {
    return cfg.defaultSwatch;
  }

  const sat = clamp(normalized.saturation, 48, 92);
  const lightness = baseTheme === "dark" ? 64 : baseTheme === "green" ? 44 : 52;
  return `hsl(${normalized.hue}, ${sat}%, ${lightness}%)`;
}

/** Compute inline CSS variable overrides for the active profile tint without touching `--bg-editor`. */
export function computeDiaThemeVars(tint: ProfileTint, baseTheme: Theme): Record<string, string> {
  const normalized = normalizeTint(tint);
  if (normalized.intensity <= 0) {
    return {};
  }

  const cfg = THEME_CONFIG[baseTheme];
  const { hue, saturation, intensity } = normalized;
  const ratio = intensity / 100;
  const accentSat = clamp(saturation, 42, 90);
  const washSat = clamp(saturation, 36, 86);
  const secondaryHue = (hue + 24) % 360;

  const topAlpha = (cfg.topAlphaBase + ratio * cfg.topAlphaRange).toFixed(3);
  const sideAlpha = (cfg.sideAlphaBase + ratio * cfg.sideAlphaRange).toFixed(3);
  const baseAlpha = (cfg.baseAlphaBase + ratio * cfg.baseAlphaRange).toFixed(3);

  const glassMixPct = Math.round(4 + ratio * 10);
  const strongMixPct = Math.round(3 + ratio * 7);
  const borderMixPct = Math.round(10 + ratio * 18);

  return {
    "--accent": `hsl(${hue}, ${accentSat}%, ${cfg.accentLight}%)`,
    "--accent-soft": `hsla(${hue}, ${accentSat}%, ${cfg.accentLight}%, ${cfg.softAlpha})`,
    "--selection-bg": `hsla(${hue}, ${accentSat}%, ${cfg.accentLight}%, ${cfg.selectionAlpha})`,
    "--dia-ambient-bg": [
      `radial-gradient(circle at 14% 12%, hsla(${hue}, ${washSat}%, ${cfg.washLightTop}%, ${topAlpha}) 0%, transparent 52%)`,
      `radial-gradient(circle at 86% 84%, hsla(${secondaryHue}, ${washSat}%, ${cfg.washLightSide}%, ${sideAlpha}) 0%, transparent 56%)`,
      `linear-gradient(160deg, hsla(${hue}, ${washSat}%, ${cfg.washLightBase}%, ${baseAlpha}) 0%, ${cfg.chromeBase} 100%)`,
    ].join(", "),
    "--glass-bg": `color-mix(in srgb, ${cfg.glassBase} ${100 - glassMixPct}%, hsl(${hue}, ${washSat}%, ${cfg.glassTintLight}%))`,
    "--glass-bg-strong": `color-mix(in srgb, ${cfg.glassStrongBase} ${100 - strongMixPct}%, hsl(${hue}, ${washSat}%, ${cfg.glassStrongTintLight}%))`,
    "--glass-border": `color-mix(in srgb, ${cfg.glassBorderBase} ${100 - borderMixPct}%, hsl(${hue}, ${accentSat}%, ${cfg.accentLight}%))`,
  };
}

/** Remove all Dia tint CSS custom properties from the target element (defaults to `document.documentElement`). */
export function clearProfileTint(target?: HTMLElement): void {
  const el = target ?? (typeof document !== "undefined" ? document.documentElement : undefined);
  if (!el) return;

  for (const key of DIA_CSS_VAR_KEYS) {
    el.style.removeProperty(key);
  }
}

/** Apply per-profile Dia tint via inline CSS custom properties without mutating `className`. */
export function applyProfileTint(tint: ProfileTint, baseTheme: Theme, target?: HTMLElement): void {
  const el = target ?? (typeof document !== "undefined" ? document.documentElement : undefined);
  if (!el) return;

  const vars = computeDiaThemeVars(tint, baseTheme);
  if (Object.keys(vars).length === 0) {
    clearProfileTint(el);
    return;
  }

  for (const key of DIA_CSS_VAR_KEYS) {
    const value = vars[key];
    if (value) {
      el.style.setProperty(key, value);
    } else {
      el.style.removeProperty(key);
    }
  }
}
