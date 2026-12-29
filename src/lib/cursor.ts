import type { Editor } from "@tiptap/react";

/**
 * Map a character position in `before` to the corresponding position in
 * `after`, treating the change as a single contiguous edit (longest common
 * prefix + suffix). Positions before the edit stay put; positions after the
 * edit shift by the length delta; positions inside the edit clamp to its
 * start. Used to keep the caret anchored across undo/redo in plain-text views.
 */
export function mapTextPosition(before: string, after: string, pos: number): number {
  const bl = before.length;
  const al = after.length;
  let p = 0;
  while (p < bl && p < al && before[p] === after[p]) p++;
  let s = 0;
  while (s < bl - p && s < al - p && before[bl - 1 - s] === after[al - 1 - s]) s++;
  const beforeEnd = bl - s;
  const afterEnd = al - s;
  if (pos < p) return pos;
  // A caret at the very end of the old text, where text is being appended,
  // follows the appended text (the user was typing at the end of the doc).
  if (pos === p && pos === bl) return afterEnd;
  // A caret exactly at the edit start stays put (before any inserted text).
  if (pos === p) return p;
  if (pos >= beforeEnd) return pos + (al - bl);
  return p; // inside the changed region → clamp to its start
}

/**
 * Preserving the cursor across a WYSIWYG ↔ source mode switch.
 *
 * The two editors use different document models (rich vs. plain text), so a
 * ProseMirror position in one is not meaningful in the other. We instead
 * capture a short "anchor" — the text of the block (paragraph/line) under the
 * cursor plus the column within it — and, after the other editor mounts, find
 * that anchor's text node and place the cursor back at the same column.
 */

export interface CursorAnchor {
  /** The plain text of the block under the cursor. */
  text: string;
  /** Character offset within `text`. */
  column: number;
}

/** Strip leading Markdown block markers (headings, lists, quotes, tasks). */
function stripBlockMarkers(line: string): { text: string; prefix: number } {
  const m = line.match(/^\s*(?:#{1,6}|[-*+]|\d+[.)]|>|-\s*\[[ xX]\])\s*/);
  if (!m) return { text: line, prefix: 0 };
  return { text: line.slice(m[0].length), prefix: m[0].length };
}

/**
 * Find the ProseMirror document position of `needle` by walking text nodes.
 * Returns the position of the first occurrence, or -1 when not found.
 */
export function findTextPosition(editor: Editor, needle: string): number {
  if (!needle) return -1;
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found !== -1) return false;
    if (node.isText && node.text) {
      const local = node.text.indexOf(needle);
      if (local !== -1) found = pos + local;
    }
    return true;
  });
  return found;
}

/**
 * Capture the cursor anchor from a ProseMirror editor.
 * @param strip Markdown block markers when true (used when leaving source mode).
 */
export function captureCursorAnchor(
  editor: Editor,
  strip: boolean,
): CursorAnchor | null {
  if (!editor || editor.isDestroyed) return null;
  const { from } = editor.state.selection;
  const $from = editor.state.doc.resolve(from);
  if (!$from.parent) return null;
  let text = $from.parent.textContent;
  let column = $from.parentOffset;
  if (strip) {
    const { text: t, prefix } = stripBlockMarkers(text);
    text = t;
    column = Math.max(0, column - prefix);
  }
  if (!text.trim()) return null;
  return { text, column };
}

function candidatesFor(text: string): string[] {
  const out: string[] = [];
  const clean = text.trim();
  if (clean) out.push(clean);
  // Shorter suffixes help when the source anchor contains inline Markdown
  // that the rich doc strips (e.g. **bold** → bold).
  for (const n of [24, 16, 10]) {
    if (clean.length > n) out.push(clean.slice(-n));
  }
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length > 1) out.push(words[words.length - 1]);
  return out;
}

/**
 * Try to restore the cursor to the captured anchor. Returns true when the
 * anchor was found and the selection placed.
 */
export function applyCursorAnchor(
  editor: Editor,
  anchor: CursorAnchor,
): boolean {
  if (!editor || editor.isDestroyed || !anchor?.text) return false;
  const full = anchor.text;
  for (const cand of candidatesFor(full)) {
    const start = findTextPosition(editor, cand);
    if (start === -1) continue;
    // Map the column (relative to the full anchor) into the found candidate.
    const anchorStart = full.length - cand.length;
    const rel = Math.max(0, anchor.column - Math.max(0, anchorStart));
    const pos = Math.min(start + rel, start + cand.length);
    editor.commands.setTextSelection(pos);
    editor.commands.focus();
    return true;
  }
  return false;
}

/**
 * Scroll the editor's outer scroll container so the caret is in view. No-op
 * when the caret is already visible.
 */
export function scrollToCursor(
  editor: Editor,
  scrollRef?: { current: HTMLDivElement | null },
): void {
  if (!editor || editor.isDestroyed) return;
  const container = scrollRef?.current;
  if (!container) return;
  const pos = editor.state.selection.from;
  const coords = editor.view.coordsAtPos(pos);
  if (!coords) return;
  const rect = container.getBoundingClientRect();
  if (coords.top >= rect.top && coords.bottom <= rect.bottom) return;
  container.scrollTop += coords.top - rect.top - 24;
}
