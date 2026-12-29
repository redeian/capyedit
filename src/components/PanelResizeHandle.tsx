import { memo, useCallback, useEffect, useRef } from "react";

export interface PanelResizeHandleProps {
  side: "left" | "right";
  width: number;
  minWidth: number;
  maxWidth: number;
  isResizing: boolean;
  onResizeStart: () => void;
  onResize: (nextWidth: number) => void;
  onResizeEnd: () => void;
  onReset: () => void;
  testId?: string;
}

const KEYBOARD_STEP = 16;
const KEYBOARD_LARGE_STEP = 48;

export const PanelResizeHandle = memo(function PanelResizeHandle({
  side,
  width,
  minWidth,
  maxWidth,
  isResizing,
  onResizeStart,
  onResize,
  onResizeEnd,
  onReset,
  testId,
}: PanelResizeHandleProps) {
  const widthRef = useRef(width);
  widthRef.current = width;
  const minWidthRef = useRef(minWidth);
  minWidthRef.current = minWidth;
  const maxWidthRef = useRef(maxWidth);
  maxWidthRef.current = maxWidth;

  const onResizeRef = useRef(onResize);
  onResizeRef.current = onResize;
  const onResizeEndRef = useRef(onResizeEnd);
  onResizeEndRef.current = onResizeEnd;

  const dragStateRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const cleanupListenersRef = useRef<(() => void) | null>(null);

  const clampWidth = useCallback((value: number) => {
    const min = minWidthRef.current;
    const max = Math.max(min, maxWidthRef.current);
    return Math.max(min, Math.min(max, Math.round(value)));
  }, []);

  const stopDragging = useCallback(() => {
    if (cleanupListenersRef.current) {
      cleanupListenersRef.current();
      cleanupListenersRef.current = null;
    }
    if (dragStateRef.current !== null) {
      dragStateRef.current = null;
      onResizeEndRef.current();
    }
  }, []);

  useEffect(() => {
    return () => {
      stopDragging();
    };
  }, [stopDragging]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();

      if (cleanupListenersRef.current) {
        cleanupListenersRef.current();
        cleanupListenersRef.current = null;
      }

      dragStateRef.current = {
        startX: e.clientX,
        startWidth: widthRef.current,
      };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      onResizeStart();

      const handlePointerMove = (moveEvent: PointerEvent) => {
        const drag = dragStateRef.current;
        if (!drag) return;
        const delta = moveEvent.clientX - drag.startX;
        const rawNext =
          side === "left" ? drag.startWidth + delta : drag.startWidth - delta;
        onResizeRef.current(clampWidth(rawNext));
      };

      const handlePointerFinish = () => {
        stopDragging();
      };

      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerFinish);
      window.addEventListener("pointercancel", handlePointerFinish);

      cleanupListenersRef.current = () => {
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerFinish);
        window.removeEventListener("pointercancel", handlePointerFinish);
      };
    },
    [clampWidth, onResizeStart, side, stopDragging],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const step = e.shiftKey ? KEYBOARD_LARGE_STEP : KEYBOARD_STEP;

      if (e.key === "ArrowRight") {
        e.preventDefault();
        const delta = side === "left" ? step : -step;
        onResize(clampWidth(width + delta));
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        const delta = side === "left" ? -step : step;
        onResize(clampWidth(width + delta));
        return;
      }
      if (e.key === "Home") {
        e.preventDefault();
        onResize(minWidth);
        return;
      }
      if (e.key === "End") {
        e.preventDefault();
        onResize(Math.max(minWidth, maxWidth));
        return;
      }
      if (e.key === "Enter" || e.key === "0") {
        e.preventDefault();
        onReset();
      }
    },
    [clampWidth, maxWidth, minWidth, onReset, onResize, side, width],
  );

  return (
    <div className="relative w-0 shrink-0 z-30">
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={side === "left" ? "Resize left sidebar" : "Resize right sidebar"}
        aria-valuenow={width}
        aria-valuemin={minWidth}
        aria-valuemax={maxWidth}
        tabIndex={0}
        data-testid={testId}
        data-resizing={isResizing ? "true" : undefined}
        title="Drag to resize · Double-click to reset"
        onPointerDown={handlePointerDown}
        onDoubleClick={onReset}
        onKeyDown={handleKeyDown}
        className={`panel-resize-handle group absolute top-0 bottom-2 w-3 cursor-col-resize touch-none select-none flex items-center justify-center outline-none ${
          side === "left" ? "-left-px" : "-right-px"
        }`}
      >
        <span
          aria-hidden="true"
          className={`w-[3px] rounded-full panel-resize-pill transition-all duration-150 ${
            isResizing
              ? "h-16 opacity-100 bg-accent shadow-[0_0_8px_var(--accent-soft)]"
              : "h-8 opacity-0 group-hover:h-12 group-hover:opacity-100 group-hover:bg-border-strong group-focus-visible:h-12 group-focus-visible:opacity-100 group-focus-visible:bg-accent"
          }`}
        />
      </div>
    </div>
  );
});
