import { describe, it, expect } from "vitest";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { undoDepth } from "@tiptap/pm/history";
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

  it("editing paragraph 1 of a 3-paragraph doc leaves paragraphs 2 and 3 untouched and keeps selection in paragraph 3 anchored", () => {
    const editor = makeEditor("Para one\n\nPara two\n\nPara three");
    const posInPara3 = editor.state.doc.content.size - 3; // inside "Para three"
    editor.commands.setTextSelection(posInPara3);

    const p2Before = editor.state.doc.child(1);
    const p3Before = editor.state.doc.child(2);

    applySurgicalContent(editor, "Para one updated\n\nPara two\n\nPara three");
    expect(docText(editor)).toBe("Para one updated\nPara two\nPara three");

    // Paragraphs 2 and 3 keep the exact same node instances and selection shifts cleanly by +8.
    expect(editor.state.doc.child(1)).toBe(p2Before);
    expect(editor.state.doc.child(2)).toBe(p3Before);
    expect(editor.state.selection.from).toBe(posInPara3 + " updated".length);
    editor.destroy();
  });

  it("replaces only the divergent middle word inside a paragraph (caret before stays, caret after shifts)", () => {
    const editor = makeEditor("alpha beta gamma");
    // Caret after "alpha" (pos 6) -> before edit
    editor.commands.setTextSelection(6);
    applySurgicalContent(editor, "alpha BETA_LONG gamma");
    expect(docText(editor)).toBe("alpha BETA_LONG gamma");
    expect(editor.state.selection.from).toBe(6);

    // Caret in "gamma" (pos 19, after "alpha BETA_LONG gam") -> after edit
    editor.commands.setTextSelection(19);
    applySurgicalContent(editor, "alpha x gamma");
    expect(docText(editor)).toBe("alpha x gamma");
    expect(editor.state.selection.from).toBe(11);
    editor.destroy();
  });

  it("handles repeated-character overlap cases (insert and delete)", () => {
    const editor = makeEditor("aaa");
    applySurgicalContent(editor, "aaaa");
    expect(docText(editor)).toBe("aaaa");

    applySurgicalContent(editor, "aaa");
    expect(docText(editor)).toBe("aaa");
    editor.destroy();
  });

  it("handles nested structures (bullet list, bold mark toggle, heading level)", () => {
    const editor = makeEditor("# Heading\n\n- first item\n- second item\n\nplain words");
    applySurgicalContent(editor, "## Heading\n\n- first item edited\n- second item\n\n**plain** words");
    expect(editor.getHTML()).toContain("<h2>Heading</h2>");
    expect(editor.getHTML()).toContain("first item edited");
    expect(editor.getHTML()).toContain("<strong>plain</strong> words");
    editor.destroy();
  });

  it("respects addToHistory: false vs addToHistory: true + closeHistoryGroup: true", () => {
    const edNoHist = makeEditor("initial");
    applySurgicalContent(edNoHist, "synced", { addToHistory: false });
    expect(docText(edNoHist)).toBe("synced");
    expect(undoDepth(edNoHist.state)).toBe(0);
    edNoHist.destroy();

    const edWithHist = makeEditor("initial");
    // Record a base user edit first.
    edWithHist.commands.setTextSelection(8);
    edWithHist.commands.insertContent("!");
    expect(docText(edWithHist)).toBe("initial!");

    applySurgicalContent(edWithHist, "initial! from-source", {
      addToHistory: true,
      closeHistoryGroup: true,
    });
    expect(docText(edWithHist)).toBe("initial! from-source");
    expect(undoDepth(edWithHist.state)).toBe(2);

    // First undo reverts only the isolated surgical checkpoint; second reverts "!".
    expect(edWithHist.commands.undo()).toBe(true);
    expect(docText(edWithHist)).toBe("initial!");
    expect(edWithHist.commands.undo()).toBe(true);
    expect(docText(edWithHist)).toBe("initial");
    edWithHist.destroy();
  });
});
