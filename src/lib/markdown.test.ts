import { describe, it, expect } from "vitest";
import { markdownToHtml } from "./markdown";

describe("markdownToHtml", () => {
  it("returns empty string for empty input", () => {
    expect(markdownToHtml("")).toBe("");
    expect(markdownToHtml(null as unknown as string)).toBe("");
    expect(markdownToHtml(undefined as unknown as string)).toBe("");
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

  it("converts inline code", () => {
    expect(markdownToHtml("`code`")).toBe("<p><code>code</code></p>");
  });

  it("converts images", () => {
    expect(markdownToHtml("![alt](img.png)")).toBe('<p><img src="img.png" alt="alt" /></p>');
  });

  it("converts links", () => {
    expect(markdownToHtml("[text](url)")).toBe('<p><a href="url">text</a></p>');
  });

  it("converts unordered lists", () => {
    const input = "- item 1\n- item 2";
    const result = markdownToHtml(input);
    expect(result).toContain("<ul>");
    expect(result).toContain("<li>item 1</li>");
    expect(result).toContain("<li>item 2</li>");
    expect(result).toContain("</ul>");
  });

  it("converts ordered lists", () => {
    const input = "1. first\n2. second";
    const result = markdownToHtml(input);
    expect(result).toContain("<ol>");
    expect(result).toContain("<li>first</li>");
    expect(result).toContain("<li>second</li>");
    expect(result).toContain("</ol>");
  });

  it("wraps paragraphs", () => {
    expect(markdownToHtml("Hello world")).toBe("<p>Hello world</p>");
  });

  it("converts horizontal rules", () => {
    expect(markdownToHtml("---")).toBe("<hr />");
  });

  it("handles mixed content", () => {
    const input = `# Title\n\nSome **bold** text with *italic*.\n\n- list item\n- another item`;

    const result = markdownToHtml(input);
    expect(result).toContain("<h1>Title</h1>");
    expect(result).toContain("<strong>bold</strong>");
    expect(result).toContain("<em>italic</em>");
    expect(result).toContain("<ul>");
  });

  it("escapes HTML in markdown source", () => {
    const result = markdownToHtml("<script>alert('xss')</script>");
    expect(result).not.toContain("<script>");
    expect(result).toContain("&lt;script&gt;");
  });

  it("handles list with asterisk syntax", () => {
    const result = markdownToHtml("* item");
    expect(result).toContain("<ul>");
    expect(result).toContain("<li>item</li>");
  });

  it("closes lists properly when transitioning to paragraph", () => {
    const input = "- item\n\nparagraph";
    const result = markdownToHtml(input);
    expect(result).toContain("</ul>");
    expect(result).toContain("<p>paragraph</p>");
  });

  // ── Known parser limitations (documented behavior) ──

  it("blockquotes: > is HTML-escaped before parsing, so not converted", () => {
    // The parser escapes HTML entities BEFORE markdown parsing,
    // so > becomes &gt; and the blockquote regex never matches.
    expect(markdownToHtml("> quote")).toBe("<p>&gt; quote</p>");
  });

  it("code blocks: inline backtick regex fires before fenced block regex", () => {
    // The inline code regex `([^`]+)` matches the first pair of backticks
    // inside ```lang, so fenced code blocks are not handled correctly.
    const input = "```js\nconsole.log('hi')\n```";
    const result = markdownToHtml(input);
    // Inline code matches the opening backticks first
    expect(result).toContain("<code>");
    expect(result).not.toContain("<pre>");
  });

  // ── Table support ──

  it("converts markdown tables to HTML", () => {
    const input = "| Header 1 | Header 2 |\n|----------|----------|\n| Cell 1   | Cell 2   |";
    const result = markdownToHtml(input);
    expect(result).toContain("<table>");
    expect(result).toContain("<thead>");
    expect(result).toContain("<th>Header 1</th>");
    expect(result).toContain("<th>Header 2</th>");
    expect(result).toContain("<tbody>");
    expect(result).toContain("<td>Cell 1</td>");
    expect(result).toContain("<td>Cell 2</td>");
  });

  it("handles tables with multiple body rows", () => {
    const input = "| H1 | H2 |\n|----|----|\n| A  | B  |\n| C  | D  |";
    const result = markdownToHtml(input);
    expect(result).toContain("<td>A</td>");
    expect(result).toContain("<td>B</td>");
    expect(result).toContain("<td>C</td>");
    expect(result).toContain("<td>D</td>");
  });

  it("renders inline formatting inside table cells", () => {
    const input = "| Header |\n|--------|\n| **bold** |";
    const result = markdownToHtml(input);
    expect(result).toContain("<td><strong>bold</strong></td>");
  });

  it("handles table with no body rows", () => {
    const input = "| Header 1 | Header 2 |\n|----------|----------|";
    const result = markdownToHtml(input);
    expect(result).toContain("<table>");
    expect(result).toContain("<thead>");
    expect(result).toContain("<tbody></tbody>");
  });

  it("preserves table when mixed with other content", () => {
    const input = "# Title\n\n| H1 | H2 |\n|----|----|\n| A  | B  |\n\nParagraph after table.";
    const result = markdownToHtml(input);
    expect(result).toContain("<h1>Title</h1>");
    expect(result).toContain("<table>");
    expect(result).toContain("<td>A</td>");
    expect(result).toContain("<p>Paragraph after table.</p>");
  });

  it("does not treat non-table lines as tables", () => {
    const input = "Some text | with pipe\nNext line";
    const result = markdownToHtml(input);
    expect(result).not.toContain("<table>");
    expect(result).toContain("<p>Some text | with pipe</p>");
  });
});
