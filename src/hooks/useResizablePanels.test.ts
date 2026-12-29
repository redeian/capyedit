import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  useResizablePanels,
  computeEffectivePanelWidths,
  getDefaultRightPanelWidth,
  clampPanelWidth,
  STORAGE_KEY_LEFT_PANEL_WIDTH,
  STORAGE_KEY_RIGHT_PANEL_WIDTH,
  LEFT_PANEL_DEFAULT_WIDTH,
  LEFT_PANEL_MIN_WIDTH,
  RIGHT_PANEL_DEFAULT_WIDTH,
  RIGHT_PANEL_COMPACT_DEFAULT_WIDTH,
  RIGHT_PANEL_MIN_WIDTH,
  RIGHT_PANEL_MAX_WIDTH,
} from "./useResizablePanels";

describe("useResizablePanels", () => {
  const originalInnerWidth = window.innerWidth;

  beforeEach(() => {
    localStorage.clear();
    document.body.classList.remove("is-resizing-panels");
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 1440,
    });
  });

  afterEach(() => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: originalInnerWidth,
    });
    document.body.classList.remove("is-resizing-panels");
  });

  it("uses wide default right width >= 1024px and compact default below 1024px", () => {
    expect(getDefaultRightPanelWidth(1440)).toBe(RIGHT_PANEL_DEFAULT_WIDTH);
    expect(getDefaultRightPanelWidth(1024)).toBe(RIGHT_PANEL_DEFAULT_WIDTH);
    expect(getDefaultRightPanelWidth(960)).toBe(RIGHT_PANEL_COMPACT_DEFAULT_WIDTH);

    const { result: wideResult } = renderHook(() =>
      useResizablePanels({ leftOpen: true, rightOpen: true }),
    );
    expect(wideResult.current.leftWidth).toBe(LEFT_PANEL_DEFAULT_WIDTH);
    expect(wideResult.current.rightWidth).toBe(RIGHT_PANEL_DEFAULT_WIDTH);

    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 980,
    });
    const { result: compactResult } = renderHook(() =>
      useResizablePanels({ leftOpen: false, rightOpen: true }),
    );
    expect(compactResult.current.rightWidth).toBe(RIGHT_PANEL_COMPACT_DEFAULT_WIDTH);
  });

  it("loads valid widths from localStorage and clamps invalid or out-of-bounds values", () => {
    localStorage.setItem(STORAGE_KEY_LEFT_PANEL_WIDTH, "320");
    localStorage.setItem(STORAGE_KEY_RIGHT_PANEL_WIDTH, "9999");

    const { result } = renderHook(() =>
      useResizablePanels({ leftOpen: true, rightOpen: true }),
    );

    expect(result.current.leftWidth).toBe(320);
    expect(result.current.rightWidth).toBe(RIGHT_PANEL_MAX_WIDTH);

    expect(clampPanelWidth(Number.NaN, 190, 480, 244)).toBe(244);
    expect(clampPanelWidth(100, 190, 480, 244)).toBe(190);
  });

  it("computes effective clamped widths when one or both panels are open on narrow viewports", () => {
    const singleLeft = computeEffectivePanelWidths({
      leftWidth: 460,
      rightWidth: 384,
      leftOpen: true,
      rightOpen: false,
      viewportWidth: 700,
    });
    // 700 - 320 (min editor) - 30 (20 + 10) = 350 available
    expect(singleLeft.leftMaxWidth).toBe(350);
    expect(singleLeft.leftWidth).toBe(350);

    const singleRight = computeEffectivePanelWidths({
      leftWidth: 244,
      rightWidth: 500,
      leftOpen: false,
      rightOpen: true,
      viewportWidth: 700,
    });
    expect(singleRight.rightMaxWidth).toBe(350);
    expect(singleRight.rightWidth).toBe(350);

    const both = computeEffectivePanelWidths({
      leftWidth: 400,
      rightWidth: 500,
      leftOpen: true,
      rightOpen: true,
      viewportWidth: 1000,
    });
    // 1000 - 320 - 40 = 640 available for panels
    expect(both.leftWidth + both.rightWidth).toBeLessThanOrEqual(640);
    expect(both.leftWidth).toBeGreaterThanOrEqual(LEFT_PANEL_MIN_WIDTH);
    expect(both.rightWidth).toBeGreaterThanOrEqual(RIGHT_PANEL_MIN_WIDTH);
  });

  it("clamps setLeftWidth/setRightWidth, defers persistence while resizing, and persists on endResize", () => {
    const { result } = renderHook(() =>
      useResizablePanels({ leftOpen: true, rightOpen: true }),
    );

    act(() => {
      result.current.startLeftResize();
    });
    expect(document.body.classList.contains("is-resizing-panels")).toBe(true);

    act(() => {
      result.current.setLeftWidth(360);
    });
    expect(result.current.leftWidth).toBe(360);
    expect(localStorage.getItem(STORAGE_KEY_LEFT_PANEL_WIDTH)).toBeNull();

    act(() => {
      result.current.endResize();
    });
    expect(document.body.classList.contains("is-resizing-panels")).toBe(false);
    expect(localStorage.getItem(STORAGE_KEY_LEFT_PANEL_WIDTH)).toBe("360");

    act(() => {
      result.current.setRightWidth(50);
    });
    expect(result.current.rightWidth).toBe(RIGHT_PANEL_MIN_WIDTH);
    expect(localStorage.getItem(STORAGE_KEY_RIGHT_PANEL_WIDTH)).toBe(
      String(RIGHT_PANEL_MIN_WIDTH),
    );
  });

  it("resets widths to defaults and clears custom localStorage keys", () => {
    localStorage.setItem(STORAGE_KEY_LEFT_PANEL_WIDTH, "350");
    localStorage.setItem(STORAGE_KEY_RIGHT_PANEL_WIDTH, "450");

    const { result } = renderHook(() =>
      useResizablePanels({ leftOpen: true, rightOpen: true }),
    );

    expect(result.current.leftWidth).toBe(350);
    expect(result.current.rightWidth).toBe(450);

    act(() => {
      result.current.resetLeftWidth();
      result.current.resetRightWidth();
    });

    expect(result.current.leftWidth).toBe(LEFT_PANEL_DEFAULT_WIDTH);
    expect(result.current.rightWidth).toBe(RIGHT_PANEL_DEFAULT_WIDTH);
    expect(localStorage.getItem(STORAGE_KEY_LEFT_PANEL_WIDTH)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY_RIGHT_PANEL_WIDTH)).toBeNull();
  });

  it("clears resizing state automatically if the active panel closes mid-drag", () => {
    const { result, rerender } = renderHook(
      ({ leftOpen, rightOpen }: { leftOpen: boolean; rightOpen: boolean }) =>
        useResizablePanels({ leftOpen, rightOpen }),
      { initialProps: { leftOpen: true, rightOpen: true } },
    );

    act(() => {
      result.current.startLeftResize();
    });
    expect(result.current.resizingSide).toBe("left");
    expect(document.body.classList.contains("is-resizing-panels")).toBe(true);

    rerender({ leftOpen: false, rightOpen: true });

    expect(result.current.resizingSide).toBeNull();
    expect(document.body.classList.contains("is-resizing-panels")).toBe(false);
  });
});
