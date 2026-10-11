import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useEditorZoom, MIN_ZOOM, MAX_ZOOM, DEFAULT_ZOOM } from "./useEditorZoom";

describe("useEditorZoom", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("initializes with default zoom of 100", () => {
    const { result } = renderHook(() => useEditorZoom());
    expect(result.current.zoom).toBe(100);
  });

  it("loads stored zoom from localStorage", () => {
    localStorage.setItem("capyedit-editor-zoom", "130");
    const { result } = renderHook(() => useEditorZoom());
    expect(result.current.zoom).toBe(130);
  });

  it("clamps stored zoom between MIN_ZOOM and MAX_ZOOM", () => {
    localStorage.setItem("capyedit-editor-zoom", "300");
    const { result } = renderHook(() => useEditorZoom());
    expect(result.current.zoom).toBe(MAX_ZOOM);

    localStorage.setItem("capyedit-editor-zoom", "20");
    const { result: lowResult } = renderHook(() => useEditorZoom());
    expect(lowResult.current.zoom).toBe(MIN_ZOOM);
  });

  it("updates zoom and persists to localStorage", () => {
    const { result } = renderHook(() => useEditorZoom());
    act(() => {
      result.current.setZoom(150);
    });
    expect(result.current.zoom).toBe(150);
    expect(localStorage.getItem("capyedit-editor-zoom")).toBe("150");
  });

  it("increments zoom with zoomIn by 10% clamped at MAX_ZOOM", () => {
    const { result } = renderHook(() => useEditorZoom());
    act(() => {
      result.current.zoomIn();
    });
    expect(result.current.zoom).toBe(110);

    act(() => {
      result.current.setZoom(200);
      result.current.zoomIn();
    });
    expect(result.current.zoom).toBe(200);
  });

  it("decrements zoom with zoomOut by 10% clamped at MIN_ZOOM", () => {
    const { result } = renderHook(() => useEditorZoom());
    act(() => {
      result.current.zoomOut();
    });
    expect(result.current.zoom).toBe(90);

    act(() => {
      result.current.setZoom(50);
      result.current.zoomOut();
    });
    expect(result.current.zoom).toBe(50);
  });

  it("resets zoom to DEFAULT_ZOOM with resetZoom", () => {
    const { result } = renderHook(() => useEditorZoom());
    act(() => {
      result.current.setZoom(170);
    });
    expect(result.current.zoom).toBe(170);

    act(() => {
      result.current.resetZoom();
    });
    expect(result.current.zoom).toBe(DEFAULT_ZOOM);
    expect(localStorage.getItem("capyedit-editor-zoom")).toBe("100");
  });
});
