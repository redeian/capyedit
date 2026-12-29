import { describe, it, expect, afterEach, vi } from "vitest";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { MermaidBlock } from "./MermaidBlock";

describe("MermaidBlock extension", () => {
  let editor: Editor | null = null;

  afterEach(() => {
    editor?.destroy();
    editor = null;
  });

  it("parseMarkdown creates mermaidBlock only for mermaid language tokens", () => {
    const createNode = vi.fn((type, attrs, content) => ({ type, attrs, content }));
    const parseMarkdown = MermaidBlock.config.parseMarkdown as (
      token: { lang?: string; text?: string },
      helpers: { createNode: typeof createNode },
    ) => unknown;

    expect(parseMarkdown({ lang: "javascript", text: "const x = 1;" }, { createNode })).toBeUndefined();
    expect(createNode).not.toHaveBeenCalled();

    const node = parseMarkdown(
      { lang: "mermaid", text: "graph TD\nA-->B" },
      { createNode },
    );
    expect(createNode).toHaveBeenCalledWith(
      "mermaidBlock",
      { language: "mermaid", source: "graph TD\nA-->B" },
      [],
    );
    expect(node).toEqual({
      type: "mermaidBlock",
      attrs: { language: "mermaid", source: "graph TD\nA-->B" },
      content: [],
    });
  });

  it("renderMarkdown serializes back to a mermaid fenced code block", () => {
    const renderMarkdown = MermaidBlock.config.renderMarkdown as (
      node: { attrs?: { source?: string } },
      helpers: unknown,
    ) => string;

    expect(renderMarkdown({ attrs: { source: "flowchart LR\nA-->B" } }, {})).toBe(
      "```mermaid\nflowchart LR\nA-->B\n```",
    );
  });

  it("preserves data-language and data-source across parseHTML and renderHTML", () => {
    editor = new Editor({
      extensions: [StarterKit, MermaidBlock],
      content: '<div data-language="mermaid" data-source="graph TD\n  A--&gt;B"></div>',
    });

    const node = editor.getJSON().content?.[0];
    expect(node?.type).toBe("mermaidBlock");
    expect(node?.attrs?.language).toBe("mermaid");
    expect(node?.attrs?.source).toContain("graph TD");

    const html = editor.getHTML();
    expect(html).toContain('data-language="mermaid"');
    expect(html).toContain("data-source=");
  });
});
