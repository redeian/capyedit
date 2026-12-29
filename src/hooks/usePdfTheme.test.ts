import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { usePdfTheme } from "./usePdfTheme";

describe("usePdfTheme", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults to the modern theme with empty custom settings", () => {
    const { result } = renderHook(() => usePdfTheme());
    expect(result.current.pdfTheme).toBe("modern");
    expect(result.current.pdfCustomSettings).toEqual({});
  });

  it("updates the selected theme", () => {
    const { result } = renderHook(() => usePdfTheme());
    act(() => result.current.setPdfTheme("classic"));
    expect(result.current.pdfTheme).toBe("classic");
    expect(localStorage.getItem("capyedit-pdf-theme")).toBe("classic");
  });

  it("updates and persists a custom setting", () => {
    const { result } = renderHook(() => usePdfTheme());
    act(() => result.current.updatePdfCustomSetting("fontFamily", "NotoSerifThai"));
    act(() => result.current.updatePdfCustomSetting("fontSize", 13));
    expect(result.current.pdfCustomSettings.fontFamily).toBe("NotoSerifThai");
    expect(result.current.pdfCustomSettings.fontSize).toBe(13);

    const stored = JSON.parse(
      localStorage.getItem("capyedit-pdf-theme-custom") || "{}",
    );
    expect(stored.fontFamily).toBe("NotoSerifThai");
    expect(stored.fontSize).toBe(13);
  });

  it("loads persisted custom settings on mount", () => {
    localStorage.setItem(
      "capyedit-pdf-theme-custom",
      JSON.stringify({ fontFamily: "NotoSansThai", lineHeight: 1.9 }),
    );
    const { result } = renderHook(() => usePdfTheme());
    expect(result.current.pdfCustomSettings.fontFamily).toBe("NotoSansThai");
    expect(result.current.pdfCustomSettings.lineHeight).toBe(1.9);
  });

  it("ignores invalid persisted fields", () => {
    localStorage.setItem(
      "capyedit-pdf-theme-custom",
      JSON.stringify({ fontFamily: "Bogus", fontSize: "not-a-number" }),
    );
    const { result } = renderHook(() => usePdfTheme());
    expect(result.current.pdfCustomSettings.fontFamily).toBeUndefined();
    expect(result.current.pdfCustomSettings.fontSize).toBeUndefined();
  });

  it("resets custom settings to the default values", () => {
    const { result } = renderHook(() => usePdfTheme());
    act(() => result.current.updatePdfCustomSetting("fontFamily", "NotoSerifThai"));
    act(() => result.current.resetPdfCustomSettings());
    expect(result.current.pdfCustomSettings.fontFamily).toBe("Sarabun");
    expect(result.current.pdfCustomSettings.fontSize).toBe(10.5);
    expect(result.current.pdfCustomSettings.lineHeight).toBe(1.4);
    expect(result.current.pdfCustomSettings.fontColor).toBe("#333333");
  });

  it("clears all custom overrides back to the pure preset", () => {
    const { result } = renderHook(() => usePdfTheme());
    act(() => result.current.updatePdfCustomSetting("fontFamily", "NotoSerifThai"));
    act(() => result.current.updatePdfCustomSetting("fontSize", 13));
    act(() => result.current.clearPdfCustomSettings());
    expect(result.current.pdfCustomSettings).toEqual({});
    expect(JSON.parse(localStorage.getItem("capyedit-pdf-theme-custom") || "{}")).toEqual({});
  });

  it("applies a preset theme and clears custom overrides", () => {
    const { result } = renderHook(() => usePdfTheme());
    act(() => result.current.updatePdfCustomSetting("fontColor", "#ff0000"));
    act(() => result.current.applyPdfTheme("academic"));
    expect(result.current.pdfTheme).toBe("academic");
    expect(result.current.pdfCustomSettings).toEqual({});
    expect(localStorage.getItem("capyedit-pdf-theme")).toBe("academic");
  });
});
