import { useState, useCallback, useEffect } from "react";
import type { PdfThemeId, PdfCustomSettings } from "../lib/pdfThemes";
import { DEFAULT_PDF_THEME, DEFAULT_PDF_CUSTOM_SETTINGS } from "../lib/pdfThemes";

const THEME_STORAGE_KEY = "capyedit-pdf-theme";
const CUSTOM_STORAGE_KEY = "capyedit-pdf-theme-custom";

const VALID_THEMES: PdfThemeId[] = [
  "modern",
  "classic",
  "academic",
  "minimal",
  "editorial",
];

/** Load the stored custom settings, validating each field's type. */
function loadCustomSettings(): PdfCustomSettings {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: PdfCustomSettings = {};

    if (
      parsed.fontFamily === "Sarabun" ||
      parsed.fontFamily === "NotoSansThai" ||
      parsed.fontFamily === "NotoSerifThai"
    ) {
      out.fontFamily = parsed.fontFamily;
    }
    if (typeof parsed.fontSize === "number" && parsed.fontSize > 0) {
      out.fontSize = parsed.fontSize;
    }
    if (typeof parsed.lineHeight === "number" && parsed.lineHeight > 0) {
      out.lineHeight = parsed.lineHeight;
    }
    for (const key of [
      "fontColor",
      "headingColor",
      "blockquoteColor",
      "blockquoteFill",
      "codeColor",
      "preFill",
      "linkColor",
      "footerColor",
      "tableBorder",
    ] as const) {
      if (typeof parsed[key] === "string") {
        (out as Record<string, unknown>)[key] = parsed[key];
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function usePdfTheme() {
  const [pdfTheme, setPdfThemeState] = useState<PdfThemeId>(() => {
    if (typeof window === "undefined") return DEFAULT_PDF_THEME;
    const stored = localStorage.getItem(THEME_STORAGE_KEY) as PdfThemeId | null;
    if (stored && VALID_THEMES.includes(stored)) {
      return stored;
    }
    return DEFAULT_PDF_THEME;
  });

  const [custom, setCustomState] = useState<PdfCustomSettings>(() =>
    loadCustomSettings(),
  );

  useEffect(() => {
    localStorage.setItem(THEME_STORAGE_KEY, pdfTheme);
  }, [pdfTheme]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(custom));
    } catch {
      // Ignore quota / privacy-mode write failures.
    }
  }, [custom]);

  const setPdfTheme = useCallback((theme: PdfThemeId) => {
    setPdfThemeState(theme);
  }, []);

  /** Update a single custom setting field. */
  const updateCustomSetting = useCallback(
    <K extends keyof PdfCustomSettings>(key: K, value: PdfCustomSettings[K]) => {
      setCustomState((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  /** Reset all custom overrides to the preset theme defaults. */
  const resetCustomSettings = useCallback(() => {
    setCustomState({ ...DEFAULT_PDF_CUSTOM_SETTINGS });
  }, []);

  /** Clear all custom overrides so the preset theme is used as-is. */
  const clearCustomSettings = useCallback(() => {
    setCustomState({});
  }, []);

  /** Select a preset theme and clear any custom overrides layered on top. */
  const applyPresetTheme = useCallback((theme: PdfThemeId) => {
    setPdfThemeState(theme);
    setCustomState({});
  }, []);

  return {
    pdfTheme,
    setPdfTheme,
    applyPdfTheme: applyPresetTheme,
    pdfCustomSettings: custom,
    updatePdfCustomSetting: updateCustomSetting,
    resetPdfCustomSettings: resetCustomSettings,
    clearPdfCustomSettings: clearCustomSettings,
  };
}
