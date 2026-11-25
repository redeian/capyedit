import { describe, it, expect, afterEach } from "vitest";
import { Editor } from "@tiptap/core";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import {
  RawMarkdownHighlight,
  rawMarkdownHighlightKey,
} from "./RawMarkdownHighlight";

function makeRawEditor(lines: string[]) {
  return new Editor({
    extensions: [Document, Text, Paragraph, RawMarkdownHighlight],
    content: {
      type: "doc",
      content: lines.map((line) => ({
        type: "paragraph",
        content: line ? [{ type: "text", text: line }] : [],
      })),
    },
  });
}

describe("RawMarkdownHighlight", () => {
  const editors: Editor[] = [];

  afterEach(() => {
    while (editors.length > 0) {
      editors.pop()?.destroy();
    }
  });

  it("highlights fenced TypeScript code blocks including multi-line comments and keeps raw text intact", () => {
    const lines = [
      "```ts",
      "const count = 42;",
      "/* multi",
      "line comment */",
      "```",
    ];
    const editor = makeRawEditor(lines);
    editors.push(editor);

    const set = rawMarkdownHighlightKey.getState(editor.state);
    expect(set).toBeDefined();

    const allDecos = set!.find(0, editor.state.doc.content.size);
    const classes = allDecos
      .map((d) => (d.spec as Record<string, unknown> | undefined) && (d as unknown as { type?: { attrs?: { class?: string } } }).type?.attrs?.class)
      .filter(Boolean);

    expect(classes).toContain("raw-md-code-line");
    expect(classes).toContain("hljs-meta");
    expect(classes).toContain("hljs-keyword");
    expect(classes).toContain("hljs-number");
    expect(classes).toContain("hljs-comment");

    // Multi-line comment must split into per-paragraph inline decorations, never crossing boundaries.
    const commentLine3 = editor.view.dom.querySelectorAll("p")[2];
    const commentLine4 = editor.view.dom.querySelectorAll("p")[3];
    expect(commentLine3.querySelector(".hljs-comment")?.textContent).toBe("/* multi");
    expect(commentLine4.querySelector(".hljs-comment")?.textContent).toBe("line comment */");

    expect(editor.state.doc.textBetween(0, editor.state.doc.content.size, "\n")).toBe(
      lines.join("\n"),
    );
  });

  it("highlights markdown prose tokens (headings, bold, inline code, bullets)", () => {
    const editor = makeRawEditor([
      "# Heading Title",
      "Text with **bold** and `inline()`",
      "- bullet item",
    ]);
    editors.push(editor);

    const dom = editor.view.dom;
    expect(dom.querySelector(".hljs-section")?.textContent).toBe("# Heading Title");
    expect(dom.querySelector(".hljs-strong")?.textContent).toBe("**bold**");
    expect(dom.querySelector(".hljs-code")?.textContent).toBe("`inline()`");
    expect(dom.querySelector(".hljs-bullet")?.textContent).toBe("-");
  });

  it("handles unknown fence languages and unclosed fences safely", () => {
    const editor = makeRawEditor([
      "~~~unknownlang",
      "some custom syntax",
      "~~~",
      "```js",
      "let open = true;",
    ]);
    editors.push(editor);

    const dom = editor.view.dom;
    const paragraphs = dom.querySelectorAll("p");
    expect(paragraphs[0].classList.contains("raw-md-code-line")).toBe(true);
    expect(paragraphs[1].classList.contains("raw-md-code-line")).toBe(true);
    expect(paragraphs[4].querySelector(".hljs-keyword")?.textContent).toBe("let");
  });

  it("reuses the existing DecorationSet on selection-only transactions", () => {
    const editor = makeRawEditor(["# Title", "const x = 1;"]);
    editors.push(editor);

    const initialSet = rawMarkdownHighlightKey.getState(editor.state);
    editor.commands.setTextSelection(3);
    const afterSelectionSet = rawMarkdownHighlightKey.getState(editor.state);

    expect(afterSelectionSet).toBe(initialSet);
  });
});
