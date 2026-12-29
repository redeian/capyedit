import type { Editor } from "@tiptap/react";
import { closeHistory } from "@tiptap/pm/history";

export interface SurgicalApplyOptions {
  /** Record this change in ProseMirror's undo history. Defaults to false. */
  addToHistory?: boolean;
  /** When addToHistory is true, isolate this change as its own undo group. Defaults to false. */
  closeHistoryGroup?: boolean;
  /** Suppress TipTap's onUpdate callback echo. Defaults to true. */
  preventUpdate?: boolean;
}

/**
 * Parse `text` into a ProseMirror document using the editor's own content
 * parser. Markdown-backed editors (TipTap with the Markdown extension) parse
 * via the markdown manager; plain-text editors (raw/source) fall back to a
 * document of paragraphs, one per line.
 */
function parseTarget(editor: Editor, text: string) {
  const md = (editor as unknown as { markdown?: { parse(t: string): unknown } }).markdown;
  if (md && typeof md.parse === "function") {
    const json = md.parse(text || "");
    if (json) {
      const doc = editor.schema.nodeFromJSON(json);
      if (doc) return doc;
    }
  }
  const lines = (text || "").split("\n");
  return editor.schema.nodeFromJSON({
    type: "doc",
    content: lines.map((line) => ({
      type: "paragraph",
      content: line ? [{ type: "text", text: line }] : [],
    })),
  });
}

/**
 * Apply `targetText` to `editor`, replacing only the divergent region using
 * ProseMirror's structural `findDiffStart` / `findDiffEnd` instead of replacing
 * the rest of the document. Preserves unrelated nodes, React NodeViews, and
 * selections outside the changed span.
 *
 * @returns true when the document actually changed.
 */
export function applySurgicalContent(
  editor: Editor,
  targetText: string,
  options: SurgicalApplyOptions = {},
): boolean {
  if (!editor || editor.isDestroyed) return false;
  const target = parseTarget(editor, targetText);
  const a = editor.state.doc;
  if (a.eq(target)) return false;

  const {
    addToHistory = false,
    closeHistoryGroup = false,
    preventUpdate = true,
  } = options;

  const start = a.content.findDiffStart(target.content);
  if (start === null) return false;
  const diffEnd = a.content.findDiffEnd(target.content);
  if (!diffEnd) return false;

  let endA = diffEnd.a;
  let endB = diffEnd.b;
  // Adjust overlapping bounds for pure insertions/deletions in repeated content (e.g. "aaa" -> "aaaa").
  const overlap = start - Math.min(endA, endB);
  if (overlap > 0) {
    endA += overlap;
    endB += overlap;
  }

  let tr = editor.state.tr;
  try {
    tr.replace(start, endA, target.slice(start, endB));
  } catch {
    tr = editor.state.tr.replaceWith(0, a.content.size, target.content);
  }
  // Defensive guarantee: fall back to full replace only if an exotic schema boundary prevented exact match.
  if (!tr.doc.eq(target)) {
    tr = editor.state.tr.replaceWith(0, a.content.size, target.content);
  }

  if (!addToHistory) {
    tr.setMeta("addToHistory", false);
  } else if (closeHistoryGroup) {
    // Closes the previous history group BEFORE this transaction's steps.
    closeHistory(tr);
  }
  if (preventUpdate) {
    tr.setMeta("preventUpdate", true);
  }

  editor.view.dispatch(tr);
  // Close AFTER this transaction as well so subsequent typing won't merge into this checkpoint.
  if (addToHistory && closeHistoryGroup) {
    editor.view.dispatch(closeHistory(editor.state.tr));
  }
  return true;
}
