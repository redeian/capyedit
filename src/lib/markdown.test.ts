import { describe, it, expect } from "vitest";
import { markdownToHtml, hasMermaidDiagram } from "./markdown";

describe("markdownToHtml", () => {
  it("returns empty string for empty input", () => {
    expect(markdownToHtml("")).toBe("");
    expect(markdownToHtml(null as unknown as string)).toBe("");
    expect(markdownToHtml(undefined as unknown as string)).toBe("");
  });

  it("returns empty string for whitespace-only input", () => {
    expect(markdownToHtml("   \n  ")).toBe("");
  });

  it("converts headings", () => {
    expect(markdownToHtml("# H1")).toBe("<h1>H1</h1>");
    expect(markdownToHtml("## H2")).toBe("<h2>H2</h2>");
    expect(markdownToHtml("### H3")).toBe("<h3>H3</h3>");
    expect(markdownToHtml("#### H4")).toBe("<h4>H4</h4>");
    expect(markdownToHtml("##### H5")).toBe("<h5>H5</h5>");
    expect(markdownToHtml("###### H6")).toBe("<h6>H6</h6>");
  });

  it("converts bold and italic", () => {
    expect(markdownToHtml("**bold**")).toBe("<p><strong>bold</strong></p>");
    expect(markdownToHtml("*italic*")).toBe("<p><em>italic</em></p>");
    expect(markdownToHtml("***bold italic***")).toBe("<p><strong><em>bold italic</em></strong></p>");
  });

  it("converts strikethrough", () => {
    expect(markdownToHtml("~~deleted~~")).toBe("<p><s>deleted</s></p>");
  });

  it("converts inline code", () => {
    expect(markdownToHtml("`code`")).toBe("<p><code>code</code></p>");
  });

  it("converts fenced code blocks with language class", () => {
    const result = markdownToHtml("```js\nconsole.log('hi')\n```");
    expect(result).toContain("<pre>");
    expect(result).toContain('class="language-js"');
    expect(result).toContain("console.log('hi')");
  });

  it("converts images", () => {
    const result = markdownToHtml("![alt](img.png)");
    expect(result).toContain('src="img.png"');
    expect(result).toContain('alt="alt"');
  });

  it("preserves HTML img tags with data-size", () => {
    const result = markdownToHtml('<img src="assets/photo.png" alt="x" data-size="large" />');
    expect(result).toContain('src="assets/photo.png"');
    expect(result).toContain('data-size="large"');
  });

  it("converts links", () => {
    const result = markdownToHtml("[text](url)");
    expect(result).toContain("<a");
    expect(result).toContain('href="url"');
    expect(result).toContain(">text</a>");
  });

  it("converts blockquotes", () => {
    const result = markdownToHtml("> quote");
    expect(result).toContain("<blockquote>");
    expect(result).toContain("<p>quote</p>");
    expect(result).toContain("</blockquote>");
  });

  it("converts unordered lists", () => {
    const input = "- item 1\n- item 2";
    const result = markdownToHtml(input);
    expect(result).toContain("<ul>");
    expect(result).toContain("item 1");
    expect(result).toContain("item 2");
    expect(result).toContain("</ul>");
  });

  it("converts ordered lists", () => {
    const input = "1. first\n2. second";
    const result = markdownToHtml(input);
    expect(result).toContain("<ol>");
    expect(result).toContain("first");
    expect(result).toContain("second");
    expect(result).toContain("</ol>");
  });

  it("converts nested lists", () => {
    const input = "- parent\n  - child";
    const result = markdownToHtml(input);
    expect(result).toContain("<ul>");
    expect(result).toContain("parent");
    expect(result).toContain("child");
    // The child list should be nested inside a list item.
    expect(result).toMatch(/<li[^>]*>[\s\S]*?<ul>[\s\S]*?<li[^>]*>[\s\S]*?child[\s\S]*?<\/li>[\s\S]*?<\/ul>[\s\S]*?<\/li>/);
  });

  it("converts hard line breaks", () => {
    const result = markdownToHtml("line one  \nline two");
    expect(result).toContain("<br>");
    expect(result).toContain("line one");
    expect(result).toContain("line two");
  });

  it("wraps paragraphs", () => {
    expect(markdownToHtml("Hello world")).toBe("<p>Hello world</p>");
  });

  it("converts horizontal rules", () => {
    expect(markdownToHtml("---")).toContain("<hr");
  });

  it("handles mixed content", () => {
    const input = `# Title

Some **bold** text with *italic*.

- list item
- another item`;

    const result = markdownToHtml(input);
    expect(result).toContain("<h1>Title</h1>");
    expect(result).toContain("<strong>bold</strong>");
    expect(result).toContain("<em>italic</em>");
    expect(result).toContain("<ul>");
  });

  it("strips dangerous HTML from markdown source", () => {
    const result = markdownToHtml("<script>alert('xss')</script>");
    expect(result).not.toContain("<script>");
  });

  it("handles list with asterisk syntax", () => {
    const result = markdownToHtml("* item");
    expect(result).toContain("<ul>");
    expect(result).toContain("item");
  });

  it("closes lists properly when transitioning to paragraph", () => {
    const input = "- item\n\nparagraph";
    const result = markdownToHtml(input);
    expect(result).toContain("</ul>");
    expect(result).toContain("<p>paragraph</p>");
  });

  it("converts mermaid code blocks to placeholder divs", () => {
    const input = "```mermaid\ngraph TD\n  A --> B\n```";
    const result = markdownToHtml(input);
    expect(result).toContain('data-language="mermaid"');
    expect(result).toContain("data-source=");
    expect(result).toContain("A --> B");
  });

  // ── Table support ──

  it("converts markdown tables to HTML", () => {
    const input = "| Header 1 | Header 2 |\n|----------|----------|\n| Cell 1   | Cell 2   |";
    const result = markdownToHtml(input);
    expect(result).toContain("<table");
    expect(result).toContain("Header 1");
    expect(result).toContain("Header 2");
    expect(result).toContain("Cell 1");
    expect(result).toContain("Cell 2");
  });

  it("handles tables with multiple body rows", () => {
    const input = "| H1 | H2 |\n|----|----|\n| A  | B  |\n| C  | D  |";
    const result = markdownToHtml(input);
    expect(result).toContain("A");
    expect(result).toContain("B");
    expect(result).toContain("C");
    expect(result).toContain("D");
  });

  it("renders inline formatting inside table cells", () => {
    const input = "| Header |\n|--------|\n| **bold** |";
    const result = markdownToHtml(input);
    expect(result).toContain("<strong>bold</strong>");
  });

  it("handles table with no body rows", () => {
    const input = "| Header 1 | Header 2 |\n|----------|----------|";
    const result = markdownToHtml(input);
    expect(result).toContain("<table");
    expect(result).toContain("Header 1");
    expect(result).toContain("Header 2");
  });

  it("preserves table when mixed with other content", () => {
    const input = "# Title\n\n| H1 | H2 |\n|----|----|\n| A  | B  |\n\nParagraph after table.";
    const result = markdownToHtml(input);
    expect(result).toContain("<h1>Title</h1>");
    expect(result).toContain("<table");
    expect(result).toContain("A");
    expect(result).toContain("<p>Paragraph after table.</p>");
  });

  it("does not treat non-table lines as tables", () => {
    const input = "Some text | with pipe\nNext line";
    const result = markdownToHtml(input);
    expect(result).not.toContain("<table");
    expect(result).toContain("Some text | with pipe");
  });

  // ── Task lists / checkboxes ──

  it("renders an unchecked task list item", () => {
    const result = markdownToHtml("- [ ] todo");
    expect(result).toContain('data-type="taskList"');
    expect(result).toContain('data-type="taskItem"');
    expect(result).toContain('type="checkbox"');
    expect(result).not.toContain('checked=""');
    expect(result).not.toContain('checked="checked"');
    expect(result).toContain("todo");
  });

  it("renders a checked task list item", () => {
    const result = markdownToHtml("- [x] done");
    expect(result).toContain('data-type="taskList"');
    expect(result).toContain('data-type="taskItem"');
    expect(result).toContain('type="checkbox"');
    expect(result).toContain('checked="checked"');
    expect(result).toContain("done");
  });

  it("renders compact checkbox syntax without space after marker", () => {
    const result = markdownToHtml("-[x] compact");
    expect(result).toContain('data-type="taskList"');
    expect(result).toContain('data-type="taskItem"');
    expect(result).toContain('type="checkbox"');
    expect(result).toContain('checked="checked"');
    expect(result).toContain("compact");
  });

  it("renders checked task list items with uppercase X", () => {
    const result = markdownToHtml("- [X] done");
    expect(result).toContain("checked");
    expect(result).toContain("done");
  });

  it("renders multiple task list items", () => {
    const input = "- [ ] first\n- [x] second";
    const result = markdownToHtml(input);
    expect(result).toContain('data-type="taskList"');
    const items = result.match(/data-type="taskItem"/g);
    expect(items?.length).toBe(2);
    expect(result).toContain("first");
    expect(result).toContain("second");
  });

  it("renders nested task lists", () => {
    const input = "- [x] parent\n  - [ ] child";
    const result = markdownToHtml(input);
    expect(result).toContain('data-type="taskList"');
    expect(result).toContain("parent");
    expect(result).toContain("child");
    // The child list should be nested inside a task item.
    expect(result).toMatch(/<li[^>]*data-type="taskItem"[^>]*>[\s\S]*?<ul[\s\S]*?data-type="taskList"[\s\S]*?<\/ul>[\s\S]*?<\/li>/);
  });

  it("preserves task lists when mixed with other content", () => {
    const input = `# Title

- [x] task one
- [ ] task two

Paragraph after.`;
    const result = markdownToHtml(input);
    expect(result).toContain("<h1>Title</h1>");
    expect(result).toContain('data-type="taskList"');
    expect(result).toContain("task one");
    expect(result).toContain("task two");
    expect(result).toContain("<p>Paragraph after.</p>");
  });
});

describe("hasMermaidDiagram", () => {
  it("returns true for mermaid code block", () => {
    expect(hasMermaidDiagram("```mermaid\ngraph TD\n```")).toBe(true);
  });

  it("returns false for regular code block", () => {
    expect(hasMermaidDiagram("```js\nconst x = 1;\n```")).toBe(false);
  });

  it("returns false for plain text", () => {
    expect(hasMermaidDiagram("# Hello")).toBe(false);
  });

  it("returns false for empty input", () => {
    expect(hasMermaidDiagram("")).toBe(false);
  });
});
