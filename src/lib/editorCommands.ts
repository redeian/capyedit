import { type Editor } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";

/**
 * Move the current line (paragraph) or selected lines up or down.
 *
 * Works in both the WYSIWYG editor (TipTapEditor) and the raw code view
 * (RawProseMirrorEditor), since both use ProseMirror under the hood.
 *
 * Handles:
 * - Cursor in a single paragraph → moves that paragraph
 * - Selection spanning multiple paragraphs → moves all selected paragraphs as a block
 * - Nested structures (blockquotes, list items) → moves within the parent container
 *
 * Returns `true` if the move was successful, `false` otherwise (e.g. at document boundary).
 */
export function moveLine(editor: Editor, direction: "up" | "down"): boolean {
  const { state, view } = editor;
  if (!view || editor.isDestroyed) return false;

  const { doc, tr, selection } = state;
  const { $from, $to } = selection;

  // Find the range of blocks covered by the selection.
  // $from.before(depth) gives the position before the node at that depth.
  // For a cursor inside a paragraph (depth=1), this is the paragraph start.
  const fromDepth = $from.depth;
  const toDepth = $to.depth;

  const firstBlockFrom = $from.before(fromDepth);
  const lastBlockTo = $to.after(toDepth);

  // Find the common parent that contains all selected blocks.
  // The textblock is at `fromDepth`; its parent is at `fromDepth - 1`.
  // For a cursor in a paragraph directly under the doc (depth=1),
  // the parent is the doc at depth 0.
  const commonDepth = Math.min(fromDepth, toDepth);
  const parentDepth = Math.max(0, commonDepth - 1);
  const parentFrom = $from.before(parentDepth);
  const parentTo = $from.after(parentDepth);
  const parentNode = doc.nodeAt(parentFrom);
  if (!parentNode) return false;

  // Find the indices of the first and last blocks in the parent.
  let firstIndex = -1;
  let lastIndex = -1;

  parentNode.forEach((child, offset, index) => {
    const childFrom = parentFrom + 1 + offset;
    const childTo = childFrom + child.nodeSize;

    if (childFrom === firstBlockFrom) firstIndex = index;
    // The last block ends at lastBlockTo, or contains it
    if (childTo === lastBlockTo || (childFrom < lastBlockTo && childTo >= lastBlockTo)) {
      lastIndex = index;
    }
  });

  if (firstIndex === -1 || lastIndex === -1) return false;

  // Determine the target position (the block to swap with).
  const targetIndex = direction === "up" ? firstIndex - 1 : lastIndex + 1;
  if (targetIndex < 0 || targetIndex >= parentNode.childCount) return false;

  // Build a new parent with reordered children.
  const children: ReturnType<typeof parentNode.child>[] = [];
  parentNode.forEach((child) => children.push(child));

  // Extract the selected block range.
  const selectedBlocks = children.slice(firstIndex, lastIndex + 1);

  // Remove selected blocks from their current position.
  children.splice(firstIndex, selectedBlocks.length);

  // Insert them at the target position.
  // When moving down, the insertion point shifts because we removed blocks
  // that were above the target.
  const insertAt =
    direction === "up"
      ? targetIndex
      : targetIndex - selectedBlocks.length + 1;
  children.splice(insertAt, 0, ...selectedBlocks);

  // Create a new parent node with the reordered children and replace in doc.
  const newParent = parentNode.type.create(parentNode.attrs, children);
  tr.replaceWith(parentFrom, parentTo, newParent);

  // Calculate the new cursor position — inside the first selected paragraph
  // at its new location.
  let newPos = parentFrom + 1;
  for (let i = 0; i < insertAt; i++) {
    newPos += children[i].nodeSize;
  }
  newPos += 1; // Move inside the paragraph

  tr.setSelection(TextSelection.create(tr.doc, newPos));
  view.dispatch(tr);

  return true;
}
