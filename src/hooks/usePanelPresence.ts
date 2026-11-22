import { useEffect, useRef, useState } from "react";

export type PanelPhase = "closed" | "opening" | "open" | "closing";

export interface UsePanelPresenceOptions {
  /** Animation duration in milliseconds before transitioning to settled open/closed. */
  durationMs?: number;
  /** Snap immediately without animating (e.g. when entering Zen Mode). */
  immediate?: boolean;
}

export interface UsePanelPresenceResult {
  mounted: boolean;
  phase: PanelPhase;
}

const DEFAULT_DURATION_MS = 260;

/**
 * Coordinates Dia-style spring open/close transitions while allowing panels to
 * cleanly animate out before unmounting and avoid a cold-boot flash.
 */
export function usePanelPresence(
  open: boolean,
  options: UsePanelPresenceOptions = {},
): UsePanelPresenceResult {
  const { durationMs = DEFAULT_DURATION_MS, immediate = false } = options;

  const [state, setState] = useState<UsePanelPresenceResult>(() => ({
    mounted: open,
    phase: open ? "open" : "closed",
  }));

  const prevOpenRef = useRef(open);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const clearTimer = () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const prevOpen = prevOpenRef.current;
    prevOpenRef.current = open;

    if (immediate) {
      clearTimer();
      setState((curr) => {
        const nextPhase: PanelPhase = open ? "open" : "closed";
        if (curr.mounted === open && curr.phase === nextPhase) return curr;
        return { mounted: open, phase: nextPhase };
      });
      return clearTimer;
    }

    if (open === prevOpen) {
      return clearTimer;
    }

    clearTimer();

    if (open) {
      setState({ mounted: true, phase: "opening" });
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setState({ mounted: true, phase: "open" });
      }, durationMs);
    } else {
      setState((curr) => (curr.mounted ? { mounted: true, phase: "closing" } : { mounted: false, phase: "closed" }));
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setState({ mounted: false, phase: "closed" });
      }, durationMs);
    }

    return clearTimer;
  }, [open, durationMs, immediate]);

  return state;
}
