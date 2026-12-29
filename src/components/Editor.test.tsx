import { describe, it, expect } from "vitest";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { slugify } from "../lib/slug";
import { headingSlugIndex } from "./Editor";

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

describe("slugify", () => {
  it("lowercases, replaces spaces with dashes and strips punctuation", () => {
    expect(slugify("Hello, World!")).toBe("hello-world");
    expect(slugify("Introduction to TypeScript")).toBe("introduction-to-typescript");
    expect(slugify("  Trimmed  Heading  ")).toBe("trimmed-heading");
  });

  it("keeps non-Latin letters (Thai) intact", () => {
    expect(slugify("บทนำ")).toBe("บทนำ");
    expect(slugify("วิธีใช้งาน")).toBe("วิธีใช้งาน");
  });
});

describe("headingSlugIndex", () => {
  it("maps each heading's slug to its document position", () => {
    const editor = makeEditor(
      "# Introduction\n\nSome text.\n\n## Getting Started\n\n## Deep Dive\n\n### Even Deeper",
    );
    const index = headingSlugIndex(editor);
    expect(index.get("introduction")).toBe(0);
    expect(index.get("getting-started")).toBeGreaterThan(index.get("introduction")!);
    expect(index.get("deep-dive")).toBeGreaterThan(index.get("getting-started")!);
    expect(index.get("even-deeper")).toBeGreaterThan(index.get("deep-dive")!);
    editor.destroy();
  });

  it("keeps the first occurrence for duplicate headings", () => {
    const editor = makeEditor("# Title\n\nText\n\n# Title\n\nMore");
    const index = headingSlugIndex(editor);
    const occurrences = [...index.values()];
    expect(occurrences.filter((p) => p === index.get("title")).length).toBe(1);
    expect(index.get("title")).toBe(0);
    editor.destroy();
  });
});

describe("WYSIWYG native ProseMirror undo/redo", () => {
  it("restores caret to the edited paragraph in paragraph 1 (never jumps to doc end)", () => {
    const editor = makeEditor("First paragraph.\n\nSecond paragraph.\n\nThird paragraph.");
    // Caret after "First" (pos 6: <p> is 0..1, "First" is 1..6)
    editor.commands.setTextSelection(6);
    editor.commands.insertContent(" edited");
    expect(editor.state.doc.textBetween(0, editor.state.doc.content.size, "\n")).toBe(
      "First edited paragraph.\nSecond paragraph.\nThird paragraph.",
    );
    expect(editor.state.selection.from).toBe(13);

    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.textBetween(0, editor.state.doc.content.size, "\n")).toBe(
      "First paragraph.\nSecond paragraph.\nThird paragraph.",
    );
    expect(editor.state.selection.from).toBe(6);
    expect(editor.state.selection.from).toBeLessThan(20);
    editor.destroy();
  });

  it("redoes an undone edit and places caret right after the re-inserted text", () => {
    const editor = makeEditor("Alpha\n\nBeta");
    editor.commands.setTextSelection(6); // end of "Alpha"
    editor.commands.insertContent("!");
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.selection.from).toBe(6);

    expect(editor.commands.redo()).toBe(true);
    expect(editor.state.doc.textBetween(0, editor.state.doc.content.size, "\n")).toBe("Alpha!\nBeta");
    expect(editor.state.selection.from).toBe(7);
    editor.destroy();
  });

  it("undoes a mid-paragraph selection deletion and restores text & selection in place", () => {
    const editor = makeEditor("Hello brave new world\n\nTrailing paragraph");
    // Delete "brave " (positions 7..13)
    editor.commands.setTextSelection({ from: 7, to: 13 });
    editor.commands.deleteSelection();
    expect(editor.state.doc.textBetween(0, editor.state.doc.content.size, "\n")).toBe(
      "Hello new world\nTrailing paragraph",
    );

    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.textBetween(0, editor.state.doc.content.size, "\n")).toBe(
      "Hello brave new world\nTrailing paragraph",
    );
    expect(editor.state.selection.from).toBe(7);
    expect(editor.state.selection.to).toBe(13);
    editor.destroy();
  });

  it("undoes and redoes formatting toggles cleanly", () => {
    const editor = makeEditor("Plain text\n\nFooter");
    editor.commands.setTextSelection({ from: 1, to: 6 }); // "Plain"
    editor.commands.toggleBold();
    expect(editor.getHTML()).toContain("<strong>Plain</strong>");

    expect(editor.commands.undo()).toBe(true);
    expect(editor.getHTML()).not.toContain("<strong>");
    expect(editor.state.selection.from).toBe(1);
    expect(editor.state.selection.to).toBe(6);

    expect(editor.commands.redo()).toBe(true);
    expect(editor.getHTML()).toContain("<strong>Plain</strong>");
    editor.destroy();
  });
});
