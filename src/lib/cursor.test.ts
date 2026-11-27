import { describe, it, expect, afterEach } from "vitest";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { captureCursorAnchor, applyCursorAnchor, scrollToCursor, findTextPosition, mapTextPosition, type CursorAnchor } from "./cursor";

const createdEditors: Editor[] = [];

afterEach(() => {
  while (createdEditors.length > 0) {
    createdEditors.pop()?.destroy();
  }
});

function makeEditor(content: string) {
  const editor = new Editor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3, 4, 5, 6] }, codeBlock: false }),
      Markdown,
    ],
    content,
    contentType: "markdown" as any,
  });
  createdEditors.push(editor);
  return editor;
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

  describe("scrollToCursor", () => {
    function mockContainer(height = 300) {
      const container = document.createElement("div");
      Object.defineProperty(container, "getBoundingClientRect", {
        configurable: true,
        value: () => ({ top: 0, bottom: height, left: 0, right: 0, width: 400, height }),
      });
      return { current: container };
    }

    it("scrolls down when the caret is below the viewport", () => {
      const editor = makeEditor(DOC);
      const ref = mockContainer();
      (editor.view as any).coordsAtPos = () => ({ top: 1000, bottom: 1016, left: 0, right: 0 });

      scrollToCursor(editor, ref);

      // caret at top 1000, container top 0, margin 24 → scrollTop = 976
      expect(ref.current.scrollTop).toBe(1000 - 24);
    });

    it("does not scroll when the caret is already visible", () => {
      const editor = makeEditor(DOC);
      const ref = mockContainer();
      (editor.view as any).coordsAtPos = () => ({ top: 100, bottom: 116, left: 0, right: 0 });

      scrollToCursor(editor, ref);

      expect(ref.current.scrollTop).toBe(0);
    });
  });
});

describe("mapTextPosition", () => {
  it("keeps positions before the edit unchanged", () => {
    expect(mapTextPosition("abcXYZdef", "abcdef", 2)).toBe(2);
  });

  it("shifts positions after the edit by the length delta", () => {
    // Removing "XYZ" (3 chars) at index 3 → positions after shift left by 3.
    expect(mapTextPosition("abcXYZdef", "abcdef", 6)).toBe(3);
    expect(mapTextPosition("abcXYZdef", "abcdef", 9)).toBe(6);
  });

  it("clamps positions inside the changed region to its start", () => {
    expect(mapTextPosition("abcXYZdef", "abcdef", 4)).toBe(3);
  });

  it("maps an insertion at the end to the new end", () => {
    expect(mapTextPosition("abc", "abcXYZ", 3)).toBe(6);
  });

  it("keeps a position before a mid-document insertion unchanged", () => {
    expect(mapTextPosition("abc", "aXbc", 1)).toBe(1);
  });

  it("handles an empty after (full deletion)", () => {
    expect(mapTextPosition("hello", "", 0)).toBe(0);
    expect(mapTextPosition("hello", "", 5)).toBe(0);
  });
});
