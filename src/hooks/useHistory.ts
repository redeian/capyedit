import { useCallback, useRef } from "react";

export interface HistoryState {
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
}

/**
 * Coalescing window (ms). Consecutive edits arriving within this window are
 * grouped into a single undo step — mirroring how TipTap/ProseMirror's native
 * history batches rapid typing. A pause longer than this starts a new step.
 */
const COALESCE_MS = 800;

/**
 * Document-level undo/redo history shared by every editor view (WYSIWYG
 * TipTap, raw source, etc.).
 *
 * The key idea behind Option A: undo history belongs to the *document* (its
 * text content), not to whichever editor widget is currently mounted. TipTap
 * and ProseMirror keep their history inside per-editor plugin state, which is
 * destroyed whenever the component unmounts (e.g. switching between editing
 * and source mode). By keeping a single stack of content snapshots here and
 * feeding every edit through it, undo/redo works seamlessly across mode
 * switches, file loads, and AI inserts.
 */
export function useHistory(initialContent = "") {
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const lastContentRef = useRef<string | null>(initialContent);
  const lastCommitAtRef = useRef(0);

  /** Record one document edit that produced `nextContent`. */
  const record = useCallback((nextContent: string) => {
    const prev = lastContentRef.current;
    lastContentRef.current = nextContent;
    if (prev === null || prev === nextContent) return;

    const now = Date.now();
    const coalescing =
      undoStackRef.current.length > 0 &&
      now - lastCommitAtRef.current <= COALESCE_MS;

    if (!coalescing) {
      undoStackRef.current.push(prev);
      redoStackRef.current = [];
    }
    lastCommitAtRef.current = now;
  }, []);

  /** Undo one step. Returns the restored content, or null if nothing to undo. */
  const undo = useCallback((): string | null => {
    if (undoStackRef.current.length === 0) return null;
    const prev = undoStackRef.current.pop()!;
    const current = lastContentRef.current ?? "";
    redoStackRef.current.push(current);
    lastContentRef.current = prev;
    // Break coalescing: the next edit after an undo is a fresh undo step.
    lastCommitAtRef.current = 0;
    return prev;
  }, []);

  /** Redo one step. Returns the restored content, or null if nothing to redo. */
  const redo = useCallback((): string | null => {
    if (redoStackRef.current.length === 0) return null;
    const next = redoStackRef.current.pop()!;
    const current = lastContentRef.current ?? "";
    undoStackRef.current.push(current);
    lastContentRef.current = next;
    lastCommitAtRef.current = 0;
    return next;
  }, []);

  /** Reset all history, e.g. when opening/loading/creating a new file. */
  const reset = useCallback((content: string) => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    lastContentRef.current = content;
    lastCommitAtRef.current = 0;
  }, []);

  const getState = useCallback(
    (): HistoryState => ({
      canUndo: undoStackRef.current.length > 0,
      canRedo: redoStackRef.current.length > 0,
      undoCount: undoStackRef.current.length,
      redoCount: redoStackRef.current.length,
    }),
    [],
  );

  return { record, undo, redo, reset, getState };
}
