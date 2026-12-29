import { describe, it, expect } from "vitest";
import { Schema } from "@tiptap/pm/model";
import {
  buildRawLatexDecorations,
  buildRawMarkdownDecorations,
  sharedLowlight,
} from "./syntaxHighlight";

const lineSchema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "text*" },
    text: {},
  },
});

function makeDoc(lines: string[]) {
  return lineSchema.node(
    "doc",
    null,
    lines.map((line) =>
      lineSchema.node("paragraph", null, line ? [lineSchema.text(line)] : []),
    ),
  );
}

describe("syntaxHighlight", () => {
  it("registers latex and tex alias on sharedLowlight", () => {
    expect(sharedLowlight.registered("latex")).toBe(true);
    expect(sharedLowlight.registered("tex")).toBe(true);
  });

  it("highlights Markdown headings, fenced code blocks, and unclosed fences", () => {
    const doc = makeDoc([
      "# Title",
      "```js",
      "const x = 1;",
      "```",
      "```python",
      "def greet(): pass",
    ]);
    const decoSet = buildRawMarkdownDecorations(doc);
    const all = decoSet.find();

    const specClasses = all.map((d) => String((d.spec as { class?: string }).class ?? ""));
    const attrsClasses = all.map((d) => {
      const attrs = (d as unknown as { type?: { attrs?: { class?: string } } }).type?.attrs;
      return attrs?.class ?? "";
    });
    const classes = [...specClasses, ...attrsClasses].join(" ");

    expect(classes).toContain("hljs-section");
    expect(classes).toContain("raw-md-code-line");
    expect(classes).toContain("hljs-meta");
    expect(classes).toContain("hljs-keyword");
  });

  it("ignores inline triple backticks containing another backtick on the same line", () => {
    const doc = makeDoc(["Use ```code``` inline here", "plain text"]);
    const decoSet = buildRawMarkdownDecorations(doc);
    const all = decoSet.find();
    const attrsClasses = all.map((d) => {
      const attrs = (d as unknown as { type?: { attrs?: { class?: string } } }).type?.attrs;
      return attrs?.class ?? "";
    });
    expect(attrsClasses.join(" ")).not.toContain("raw-md-code-line");
  });

  it("highlights LaTeX section commands and inline LaTeX commands", () => {
    const doc = makeDoc([
      "\\section{Introduction}",
      "This is \\textbf{bold} text.",
    ]);
    const decoSet = buildRawLatexDecorations(doc);
    const all = decoSet.find();
    const attrsClasses = all.map((d) => {
      const attrs = (d as unknown as { type?: { attrs?: { class?: string } } }).type?.attrs;
      return attrs?.class ?? "";
    });
    const classes = attrsClasses.join(" ");

    expect(classes).toContain("hljs-section");
    expect(classes).toContain("hljs-");
  });
});
