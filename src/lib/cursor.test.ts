import { describe, it, expect } from "vitest";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { captureCursorAnchor, applyCursorAnchor, findTextPosition, type CursorAnchor } from "./cursor";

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

function posOf(editor: Editor, substr: string): number {
  return findTextPosition(editor, substr);
}

const DOC = "# Title\n\nSome text here\n\nAnother more words";

describe("cursor anchor across mode switch", () => {
  it("captures and restores the cursor at the same location (WYSIWYG → source)", () => {
    const wys = makeEditor(DOC);
    const pos = posOf(wys, "Some text");
    wys.commands.setTextSelection(pos);
    const anchor = captureCursorAnchor(wys, false)!;
    expect(anchor.text).toContain("Some text");

    const source = makeEditor(DOC);
    const applied = applyCursorAnchor(source, anchor);
    expect(applied).toBe(true);
    expect(source.state.selection.from).toBe(posOf(source, "Some text"));
  });

  it("strips leading markdown markers when leaving source mode", () => {
    const source = makeEditor("# Title\n\n## Some section\n\nBody");
    const pos = posOf(source, "Some section");
    source.commands.setTextSelection(pos);
    const anchor = captureCursorAnchor(source, true)!;
    // leading "## " is stripped
    expect(anchor.text).toBe("Some section");
    expect(anchor.column).toBe(0);

    const wys = makeEditor("# Title\n\n## Some section\n\nBody");
    const applied = applyCursorAnchor(wys, anchor);
    expect(applied).toBe(true);
    expect(wys.state.selection.from).toBe(posOf(wys, "Some section"));
  });

  it("falls back to a shorter suffix when inline markdown breaks the full match", () => {
    const wysAnchor: CursorAnchor = { text: "**bold** tail", column: 5 };
    const target = makeEditor("# Title\n\nplain bold tail here");
    const applied = applyCursorAnchor(target, wysAnchor);
    // "bold tail" isn't present, but a suffix ("tail") matches and is selected.
    expect(applied).toBe(true);
    expect(target.state.selection.from).toBeGreaterThanOrEqual(posOf(target, "tail"));
  });

  it("returns false when the anchor is not found", () => {
    const target = makeEditor("# A\n\nB\n\nC");
    const applied = applyCursorAnchor(target, { text: "does-not-exist-xyz", column: 0 });
    expect(applied).toBe(false);
  });
});
