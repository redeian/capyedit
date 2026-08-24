import type { Editor } from "@tiptap/react";

/**
 * Surgical application of content to a ProseMirror/TipTap editor.
 *
 * Undo/redo and external content syncs used to rebuild the *entire* document
 * (a full `replaceWith(0, doc.size, ...)`), which visually flashes the whole
 * page and resets the caret to the end. Instead we diff the current document
 * against a freshly parsed target and replace only the region that actually
 * differs — the change is applied in place, the rest of the document and the
 * caret are left untouched.
 */

interface WalkItem {
  /** Canonical, order-stable serialization of the node (for equality). */
  key: string;
  /** Position of the node in its document. */
  pos: number;
  node: unknown & { nodeSize: number };
}

/** Canonical, order-stable key for comparing two nodes. */
function nodeKey(node: { toJSON(): unknown }): string {
  return JSON.stringify(node.toJSON());
}

/** Pre-order list of every descendant node (excluding the doc root). */
function walk(root: { descendants(cb: (node: unknown & { nodeSize: number }, pos: number) => boolean): void }): WalkItem[] {
  const out: WalkItem[] = [];
  root.descendants((node, pos) => {
    out.push({ key: nodeKey(node as unknown as { toJSON(): unknown }), pos, node });
    return true;
  });
  return out;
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
 * Apply `targetText` to `editor`, replacing only the divergent region instead
 * of the whole document. The transaction is marked `addToHistory: false` (so
 * it never re-enters the history stacks) and `preventUpdate: true` (so it
 * doesn't echo back through the editor's `onUpdate`).
 *
 * @returns true when the document actually changed.
 */
export function applySurgicalContent(editor: Editor, targetText: string): boolean {
  if (!editor || editor.isDestroyed) return false;
  const target = parseTarget(editor, targetText);
  const a = editor.state.doc;
  if (a.eq(target)) return false;

  const aWalk = walk(a);
  const bWalk = walk(target);
  const al = aWalk.length;
  const bl = bWalk.length;

  // Longest common prefix over pre-order node keys.
  let p = 0;
  while (p < al && p < bl && aWalk[p].key === bWalk[p].key) p++;
  // Longest common suffix (never overlapping the prefix).
  let s = 0;
  while (s < al - p && s < bl - p && aWalk[al - 1 - s].key === bWalk[bl - 1 - s].key) s++;

  const lastA = al > 0 ? aWalk[al - 1] : null;
  const lastB = bl > 0 ? bWalk[bl - 1] : null;

  const fromA = p < al ? aWalk[p].pos : (lastA ? lastA.pos + lastA.node.nodeSize : 0);
  const fromB = p < bl ? bWalk[p].pos : (lastB ? lastB.pos + lastB.node.nodeSize : 0);
  const toA = lastA ? lastA.pos + lastA.node.nodeSize : 0;
  const toB = lastB ? lastB.pos + lastB.node.nodeSize : 0;

  // No actual difference (defensive; a.eq already guards most cases).
  if (fromA === toA && fromB === toB) return false;

  const replacement = target.slice(fromB, toB).content;
  const tr = editor.state.tr;
  tr.replaceWith(fromA, toA, replacement);
  tr.setMeta("addToHistory", false);
  tr.setMeta("preventUpdate", true);
  // The selection is mapped through the transaction automatically, keeping the
  // caret anchored to its surrounding text instead of jumping to the end.
  editor.view.dispatch(tr);
  return true;
}
