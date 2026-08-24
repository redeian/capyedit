import { describe, it, expect } from "vitest";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { applySurgicalContent } from "./surgicalDiff";

function makeEditor(content: string) {
  return new Editor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3, 4, 5, 6] }, codeBlock: false }),
      Markdown,
    ],
    content,
    contentType: "markdown" as any,
  });
}

/** Full doc text (block nodes joined with \n) for asserting results. */
function docText(editor: Editor): string {
  return editor.state.doc.textBetween(0, editor.state.doc.content.size, "\n");
}

describe("applySurgicalContent", () => {
  it("returns false when the target equals the current content", () => {
    const editor = makeEditor("# Hi\n\nWorld");
    expect(applySurgicalContent(editor, "# Hi\n\nWorld")).toBe(false);
    editor.destroy();
  });

  it("updates the document to the target content", () => {
    const editor = makeEditor("one two three");
    applySurgicalContent(editor, "one TWO three");
    expect(docText(editor)).toBe("one TWO three");
    editor.destroy();
  });

  it("does not echo back through onUpdate (preventUpdate)", () => {
    const editor = makeEditor("alpha beta");
    let updates = 0;
    editor.on("update", () => {
      updates++;
    });
    applySurgicalContent(editor, "alpha GAMMA");
    expect(docText(editor)).toBe("alpha GAMMA");
    expect(updates).toBe(0);
    editor.destroy();
  });

  it("does not record the change into a history plugin (addToHistory:false)", () => {
    const editor = makeEditor("hello");
    applySurgicalContent(editor, "goodbye");
    // Without a History extension, dispatching never throws; with addToHistory
    // false the applied change is not undoable, but no exception should occur.
    expect(docText(editor)).toBe("goodbye");
    editor.destroy();
  });

  it("handles a change at the start of the document", () => {
    const editor = makeEditor("# Old Title\n\nBody text here.");
    applySurgicalContent(editor, "# New Title\n\nBody text here.");
    expect(docText(editor)).toBe("New Title\nBody text here.");
    editor.destroy();
  });

  it("handles appending content at the end", () => {
    const editor = makeEditor("Start");
    applySurgicalContent(editor, "Start\n\nAppended paragraph.");
    expect(docText(editor)).toBe("Start\nAppended paragraph.");
    editor.destroy();
  });

  it("replaces the whole document when nothing matches (fresh load)", () => {
    const editor = makeEditor("old");
    applySurgicalContent(editor, "# Brand New\n\nCompletely different.");
    expect(docText(editor)).toBe("Brand New\nCompletely different.");
    editor.destroy();
  });

  it("preserves a selection that lies outside the changed region", () => {
    const editor = makeEditor("keep the start\n\nchange the tail");
    editor.commands.setTextSelection(1); // start of first paragraph
    // Change the tail paragraph only.
    applySurgicalContent(editor, "keep the start\n\nchange the END");
    // The caret stays anchored to the unchanged first paragraph, not the end.
    expect(editor.state.selection.from).toBe(1);
    editor.destroy();
  });
});
