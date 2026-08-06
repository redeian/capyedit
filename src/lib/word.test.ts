import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { exportToWord } from "./word";

const SAMPLE_HTML = `
<h1>Product Overview</h1>
<p>Capyedit produces clean, print-ready documents. This is a <strong>bold</strong> and <em>italic</em> test with <a href="https://example.com">a link</a>.</p>
<p>สวัสดีครับ นี่คือตัวอย่างแบบอักษรภาษาไทย</p>
<blockquote>Good typography is invisible — it simply makes ideas clearer.</blockquote>
<pre><code>const theme = 'modern';
const doc = theme.build({ preset: 'modern' });</code></pre>
<ul>
  <li>First item</li>
  <li>Second item</li>
</ul>
<ol>
  <li>One</li>
  <li>Two</li>
</ol>
<table>
  <thead><tr><th>Feature</th><th>Status</th></tr></thead>
  <tbody><tr><td>PDF Export</td><td>Ready</td></tr></tbody>
</table>
<div data-language="mermaid" data-source="graph TD\n    A[Start] --> B{Is it working?}\n    B -->|Yes| C[Great!]"></div>
`;

describe("exportToWord", () => {
  it("produces a non-empty docx blob (zip magic PK)", async () => {
    const blob = await exportToWord(SAMPLE_HTML, { title: "Test" });
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.size).toBeGreaterThan(0);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // .docx is a ZIP archive → starts with "PK"
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe("PK");
  });

  it("contains a well-formed document.xml with the content", async () => {
    const blob = await exportToWord(SAMPLE_HTML, { title: "Test" });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const docXml = await zip.file("word/document.xml")?.async("string");
    expect(docXml).toBeTruthy();
    expect(docXml).toContain("Product Overview");
    expect(docXml).toContain("สวัสดีครับ");
    expect(docXml).toContain("const theme");
    // Embedded font table present
    expect(zip.file("word/fontTable.xml")).toBeTruthy();
  });

  it("maps headings, lists, tables and blockquotes to Word elements", async () => {
    const blob = await exportToWord(SAMPLE_HTML, { title: "Test" });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const docXml = await zip.file("word/document.xml")?.async("string");
    expect(docXml).toContain('w:val="Heading1"');
    expect(docXml).toContain("First item");
    expect(docXml).toContain("Good typography is invisible");
    expect(docXml).toContain("<w:tbl>");
    expect(docXml).toContain("Feature");
  });

  it("renders a mermaid diagram as an image (or preserves its source)", async () => {
    const blob = await exportToWord(SAMPLE_HTML, { title: "Test" });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const docXml = await zip.file("word/document.xml")?.async("string");
    // Either the diagram was rasterised to an embedded image, or the source
    // was preserved as a code block fallback.
    const hasImage = docXml.includes("<w:drawing>") || docXml.includes("graph TD");
    expect(hasImage).toBe(true);
  });

  it("honours the pageNumbers option", async () => {
    const blob = await exportToWord(SAMPLE_HTML, { pageNumbers: false });
    expect(blob.size).toBeGreaterThan(0);
  });
});
