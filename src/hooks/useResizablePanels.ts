import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export const STORAGE_KEY_LEFT_PANEL_WIDTH = "capyedit-left-sidebar-width";
export const STORAGE_KEY_RIGHT_PANEL_WIDTH = "capyedit-right-sidebar-width";

export const LEFT_PANEL_MIN_WIDTH = 190;
export const LEFT_PANEL_MAX_WIDTH = 480;
export const LEFT_PANEL_DEFAULT_WIDTH = 244;

export const RIGHT_PANEL_MIN_WIDTH = 280;
export const RIGHT_PANEL_MAX_WIDTH = 640;
export const RIGHT_PANEL_DEFAULT_WIDTH = 384;
export const RIGHT_PANEL_COMPACT_DEFAULT_WIDTH = 320;
export const RIGHT_PANEL_COMPACT_BREAKPOINT = 1024;

export const MIN_EDITOR_WIDTH = 320;
export const PANEL_OUTER_MARGIN = 10;
export const EDITOR_HORIZONTAL_MARGIN = 20;

export type ResizingSide = "left" | "right" | null;

export function getDefaultRightPanelWidth(viewportWidth?: number): number {
  if (
    typeof viewportWidth === "number" &&
    Number.isFinite(viewportWidth) &&
    viewportWidth > 0 &&
    viewportWidth < RIGHT_PANEL_COMPACT_BREAKPOINT
  ) {
    return RIGHT_PANEL_COMPACT_DEFAULT_WIDTH;
  }
  return RIGHT_PANEL_DEFAULT_WIDTH;
}

export function clampPanelWidth(
  value: number,
  min: number,
  max: number,
  fallback: number,
): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export interface ComputeEffectivePanelWidthsParams {
  leftWidth: number;
  rightWidth: number;
  leftOpen: boolean;
  rightOpen: boolean;
  viewportWidth: number;
}

export interface EffectivePanelWidths {
  leftWidth: number;
  rightWidth: number;
  leftMaxWidth: number;
  rightMaxWidth: number;
}

export function computeEffectivePanelWidths({
  leftWidth,
  rightWidth,
  leftOpen,
  rightOpen,
  viewportWidth,
}: ComputeEffectivePanelWidthsParams): EffectivePanelWidths {
  let l = clampPanelWidth(
    leftWidth,
    LEFT_PANEL_MIN_WIDTH,
    LEFT_PANEL_MAX_WIDTH,
    LEFT_PANEL_DEFAULT_WIDTH,
  );
  let r = clampPanelWidth(
    rightWidth,
    RIGHT_PANEL_MIN_WIDTH,
    RIGHT_PANEL_MAX_WIDTH,
    getDefaultRightPanelWidth(viewportWidth),
  );

  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    return {
      leftWidth: l,
      rightWidth: r,
      leftMaxWidth: LEFT_PANEL_MAX_WIDTH,
      rightMaxWidth: RIGHT_PANEL_MAX_WIDTH,
    };
  }

  const margins =
    EDITOR_HORIZONTAL_MARGIN +
    (leftOpen ? PANEL_OUTER_MARGIN : 0) +
    (rightOpen ? PANEL_OUTER_MARGIN : 0);
  const availableForPanels = viewportWidth - MIN_EDITOR_WIDTH - margins;

  if (leftOpen && !rightOpen) {
    const leftMaxWidth = Math.max(
      LEFT_PANEL_MIN_WIDTH,
      Math.min(LEFT_PANEL_MAX_WIDTH, availableForPanels),
    );
    l = Math.min(l, leftMaxWidth);
    return {
      leftWidth: l,
      rightWidth: r,
      leftMaxWidth,
      rightMaxWidth: RIGHT_PANEL_MAX_WIDTH,
    };
  }

  if (!leftOpen && rightOpen) {
    const rightMaxWidth = Math.max(
      RIGHT_PANEL_MIN_WIDTH,
      Math.min(RIGHT_PANEL_MAX_WIDTH, availableForPanels),
    );
    r = Math.min(r, rightMaxWidth);
    return {
      leftWidth: l,
      rightWidth: r,
      leftMaxWidth: LEFT_PANEL_MAX_WIDTH,
      rightMaxWidth,
    };
  }

  if (leftOpen && rightOpen) {
    if (l + r > availableForPanels) {
      const leftExcess = Math.max(0, l - LEFT_PANEL_MIN_WIDTH);
      const rightExcess = Math.max(0, r - RIGHT_PANEL_MIN_WIDTH);
      const totalExcess = leftExcess + rightExcess;
      if (totalExcess > 0) {
        const reduction = Math.min(l + r - availableForPanels, totalExcess);
        let leftDrop = Math.min(
          leftExcess,
          Math.round((reduction * leftExcess) / totalExcess),
        );
        const rightDrop = Math.min(rightExcess, reduction - leftDrop);
        if (leftDrop + rightDrop < reduction && leftExcess > leftDrop) {
          leftDrop = Math.min(leftExcess, reduction - rightDrop);
        }
        l -= leftDrop;
        r -= rightDrop;
      }
    }

    const leftMaxWidth = Math.max(
      LEFT_PANEL_MIN_WIDTH,
      Math.min(LEFT_PANEL_MAX_WIDTH, availableForPanels - r),
    );
    const rightMaxWidth = Math.max(
      RIGHT_PANEL_MIN_WIDTH,
      Math.min(RIGHT_PANEL_MAX_WIDTH, availableForPanels - l),
    );
    return {
      leftWidth: l,
      rightWidth: r,
      leftMaxWidth,
      rightMaxWidth,
    };
  }

  return {
    leftWidth: l,
    rightWidth: r,
    leftMaxWidth: LEFT_PANEL_MAX_WIDTH,
    rightMaxWidth: RIGHT_PANEL_MAX_WIDTH,
  };
}

function safeReadStoredInt(key: string): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    const parsed = parseInt(raw, 10);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function safeWriteStorage(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore quota / privacy-mode write failures.
  }
}

function safeRemoveStorage(key: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore privacy-mode write failures.
  }
}

export interface UseResizablePanelsOptions {
  leftOpen: boolean;
  rightOpen: boolean;
}

export function useResizablePanels({ leftOpen, rightOpen }: UseResizablePanelsOptions) {
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window === "undefined" ? 1280 : window.innerWidth,
  );
  const viewportWidthRef = useRef(viewportWidth);
  viewportWidthRef.current = viewportWidth;

  const hasCustomLeftRef = useRef<boolean>(
    safeReadStoredInt(STORAGE_KEY_LEFT_PANEL_WIDTH) !== null,
  );
  const hasCustomRightRef = useRef<boolean>(
    safeReadStoredInt(STORAGE_KEY_RIGHT_PANEL_WIDTH) !== null,
  );

  const [rawLeftWidth, setRawLeftWidth] = useState<number>(() => {
    const stored = safeReadStoredInt(STORAGE_KEY_LEFT_PANEL_WIDTH);
    return stored !== null
      ? clampPanelWidth(
          stored,
          LEFT_PANEL_MIN_WIDTH,
          LEFT_PANEL_MAX_WIDTH,
          LEFT_PANEL_DEFAULT_WIDTH,
        )
      : LEFT_PANEL_DEFAULT_WIDTH;
  });

  const [rawRightWidth, setRawRightWidth] = useState<number>(() => {
    const initialViewport =
      typeof window === "undefined" ? 1280 : window.innerWidth;
    const defaultRight = getDefaultRightPanelWidth(initialViewport);
    const stored = safeReadStoredInt(STORAGE_KEY_RIGHT_PANEL_WIDTH);
    return stored !== null
      ? clampPanelWidth(
          stored,
          RIGHT_PANEL_MIN_WIDTH,
          RIGHT_PANEL_MAX_WIDTH,
          defaultRight,
        )
      : defaultRight;
  });

  const [resizingSide, setResizingSide] = useState<ResizingSide>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleWindowResize = () => {
      const nextViewport = window.innerWidth;
      setViewportWidth(nextViewport);
      if (!hasCustomRightRef.current) {
        setRawRightWidth(getDefaultRightPanelWidth(nextViewport));
      }
    };
    window.addEventListener("resize", handleWindowResize);
    return () => window.removeEventListener("resize", handleWindowResize);
  }, []);

  useEffect(() => {
    if (
      (resizingSide === "left" && !leftOpen) ||
      (resizingSide === "right" && !rightOpen)
    ) {
      setResizingSide(null);
    }
  }, [resizingSide, leftOpen, rightOpen]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.classList.toggle("is-resizing-panels", resizingSide !== null);
    return () => {
      document.body.classList.remove("is-resizing-panels");
    };
  }, [resizingSide]);

  const effective = useMemo(
    () =>
      computeEffectivePanelWidths({
        leftWidth: rawLeftWidth,
        rightWidth: rawRightWidth,
        leftOpen,
        rightOpen,
        viewportWidth,
      }),
    [rawLeftWidth, rawRightWidth, leftOpen, rightOpen, viewportWidth],
  );

  const leftMaxWidthRef = useRef(effective.leftMaxWidth);
  leftMaxWidthRef.current = effective.leftMaxWidth;
  const rightMaxWidthRef = useRef(effective.rightMaxWidth);
  rightMaxWidthRef.current = effective.rightMaxWidth;

  useEffect(() => {
    if (resizingSide !== null) return;
    if (hasCustomLeftRef.current) {
      safeWriteStorage(STORAGE_KEY_LEFT_PANEL_WIDTH, String(rawLeftWidth));
    }
    if (hasCustomRightRef.current) {
      safeWriteStorage(STORAGE_KEY_RIGHT_PANEL_WIDTH, String(rawRightWidth));
    }
  }, [rawLeftWidth, rawRightWidth, resizingSide]);

  const startLeftResize = useCallback(() => {
    setResizingSide("left");
  }, []);

  const startRightResize = useCallback(() => {
    setResizingSide("right");
  }, []);

  const endResize = useCallback(() => {
    setResizingSide(null);
  }, []);

  const setLeftWidth = useCallback((nextWidth: number) => {
    hasCustomLeftRef.current = true;
    setRawLeftWidth(
      clampPanelWidth(
        nextWidth,
        LEFT_PANEL_MIN_WIDTH,
        leftMaxWidthRef.current,
        LEFT_PANEL_DEFAULT_WIDTH,
      ),
    );
  }, []);

  const setRightWidth = useCallback((nextWidth: number) => {
    hasCustomRightRef.current = true;
    const defaultRight = getDefaultRightPanelWidth(viewportWidthRef.current);
    setRawRightWidth(
      clampPanelWidth(
        nextWidth,
        RIGHT_PANEL_MIN_WIDTH,
        rightMaxWidthRef.current,
        defaultRight,
      ),
    );
  }, []);

  const resetLeftWidth = useCallback(() => {
    hasCustomLeftRef.current = false;
    setRawLeftWidth(LEFT_PANEL_DEFAULT_WIDTH);
    safeRemoveStorage(STORAGE_KEY_LEFT_PANEL_WIDTH);
  }, []);

  const resetRightWidth = useCallback(() => {
    hasCustomRightRef.current = false;
    setRawRightWidth(getDefaultRightPanelWidth(viewportWidthRef.current));
    safeRemoveStorage(STORAGE_KEY_RIGHT_PANEL_WIDTH);
  }, []);

  return {
    leftWidth: effective.leftWidth,
    rightWidth: effective.rightWidth,
    leftMaxWidth: effective.leftMaxWidth,
    rightMaxWidth: effective.rightMaxWidth,
    resizingSide,
    startLeftResize,
    startRightResize,
    endResize,
    setLeftWidth,
    setRightWidth,
    resetLeftWidth,
    resetRightWidth,
  };
}
