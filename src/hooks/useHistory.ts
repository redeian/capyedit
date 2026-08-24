import { useCallback, useRef } from "react";

export interface HistoryState {
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
}

/**
 * Coalescing window (ms). Consecutive edits arriving within this window AND at
 * the same location are grouped into a single undo step — mirroring how
 * TipTap/ProseMirror's native history batches contiguous typing. A pause
 * longer than this, or an edit that moves to a different location, starts a
 * new step.
 */
const COALESCE_MS = 800;

/** A compact description of one recorded edit, used to decide coalescing. */
interface EditOp {
  /** Document position (common-prefix length) where the change begins. */
  pos: number;
  /** "insert" | "delete" | "replace". */
  kind: "insert" | "delete" | "replace";
  /** Length of the inserted or deleted run. */
  len: number;
}

/**
 * Describe the change between `prev` and `next` as a single edit operation.
 * A pure insertion or deletion (typed text / backspace) can coalesce with an
 * adjacent edit of the same kind; a replacement (e.g. a paste or an AI edit)
 * always starts a fresh undo step.
 */
function describeEdit(prev: string, next: string): EditOp | null {
  if (prev === next) return null;
  const pl = prev.length;
  const nl = next.length;
  // Longest common prefix.
  let p = 0;
  while (p < pl && p < nl && prev[p] === next[p]) p++;
  // Longest common suffix, not overlapping the prefix.
  let s = 0;
  while (s < pl - p && s < nl - p && prev[pl - 1 - s] === next[nl - 1 - s]) s++;

  const deleted = prev.slice(p, pl - s);
  const inserted = next.slice(p, nl - s);

  if (deleted === "" && inserted !== "") return { pos: p, kind: "insert", len: inserted.length };
  if (inserted === "" && deleted !== "") return { pos: p, kind: "delete", len: deleted.length };
  return { pos: p, kind: "replace", len: 0 };
}

/**
 * Whether a new edit `b` should join the previous step `a`. Only pure
 * insertions/deletions at the same (or immediately-advanced) position
 * coalesce — i.e. contiguous typing or backspacing. Edits that jump to a
 * different location start a new undo step.
 */
function sameEdit(a: EditOp, b: EditOp): boolean {
  if (a.kind === "replace" || b.kind === "replace") return false;
  if (a.kind !== b.kind) return false;
  if (a.kind === "insert") {
    // Same position, or the cursor advanced by exactly what was inserted
    // (the common case for continuous typing at a fixed caret).
    return b.pos === a.pos || b.pos === a.pos + a.len;
  }
  // delete: consecutive backspaces share a position.
  return b.pos === a.pos;
}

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
 *
 * Applying a step is done surgically (see `applySurgicalContent`) so only the
 * changed region is rewritten — undo/redo no longer replaces the whole
 * document or resets the caret to the end.
 */
export function useHistory(initialContent = "") {
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const lastContentRef = useRef<string | null>(initialContent);
  const lastCommitAtRef = useRef(0);
  const lastEditRef = useRef<EditOp | null>(null);

  /** Record one document edit that produced `nextContent`. */
  const record = useCallback((nextContent: string) => {
    const prev = lastContentRef.current;
    lastContentRef.current = nextContent;
    if (prev === null || prev === nextContent) return;

    const now = Date.now();
    const withinWindow =
      undoStackRef.current.length > 0 &&
      now - lastCommitAtRef.current <= COALESCE_MS;

    const edit = describeEdit(prev, nextContent);
    const coalescing =
      withinWindow && edit !== null && lastEditRef.current !== null &&
      sameEdit(lastEditRef.current, edit);

    if (!coalescing) {
      undoStackRef.current.push(prev);
      redoStackRef.current = [];
    }
    lastEditRef.current = edit;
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
    lastEditRef.current = null;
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
    lastEditRef.current = null;
    return next;
  }, []);

  /** Reset all history, e.g. when opening/loading/creating a new file. */
  const reset = useCallback((content: string) => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    lastContentRef.current = content;
    lastCommitAtRef.current = 0;
    lastEditRef.current = null;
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
