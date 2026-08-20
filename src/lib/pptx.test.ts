import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { exportToPptx } from "./pptx";

const SAMPLE_MD = `
# Slide 1

A clean body paragraph with **bold** and *italic* text.

- First bullet
- Second bullet

1. Numbered one
2. Numbered two

---

# Slide 2

Second slide body content.
`;

describe("exportToPptx", () => {
  it("produces a non-empty pptx blob (zip magic PK)", async () => {
    const blob = await exportToPptx(SAMPLE_MD, { title: "Test" });
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.size).toBeGreaterThan(0);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe("PK");
  });

  it("splits the deck into one slide per --- section", async () => {
    const blob = await exportToPptx(SAMPLE_MD, { title: "Test" });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const slideFiles = Object.keys(zip.files).filter((f) =>
      /^ppt\/slides\/slide\d+\.xml$/.test(f),
    );
    // Two --- sections -> two slides.
    expect(slideFiles.length).toBe(2);
  });

  it("puts the first heading on the slide as the title", async () => {
    const blob = await exportToPptx(SAMPLE_MD, { title: "Test" });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const slide1 = await zip.file("ppt/slides/slide1.xml")?.async("string");
    expect(slide1).toBeTruthy();
    expect(slide1).toContain("Slide 1");
    expect(slide1).toContain("First bullet");
    expect(slide1).toContain("Numbered one");
  });

  it("renders tables, code and blockquotes", async () => {
    const md = `
# Table & Code

<blockquote>Quoted text</blockquote>

\`\`\`
const x = 1;
\`\`\`

| A | B |
|---|---|
| 1 | 2 |
`;
    const blob = await exportToPptx(md, { title: "Test" });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const slide = await zip.file("ppt/slides/slide1.xml")?.async("string");
    expect(slide).toBeTruthy();
    // Table serialises to a <a:tbl>
    expect(slide).toContain("<a:tbl");
    // Code + quote text present
    expect(slide).toContain("const x = 1");
    expect(slide).toContain("Quoted text");
  });

  it("rasterises a mermaid diagram or preserves its source", async () => {
    const md = `---
# Diagram

\`\`\`mermaid
graph TD
    A[Start] --> B{Is it working?}
    B -->|Yes| C[Great!]
\`\`\`
`;
    const blob = await exportToPptx(md, { title: "Test" });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const slide = await zip.file("ppt/slides/slide1.xml")?.async("string");
    const hasImage = slide.includes("<a:blip") || slide.includes("graph TD");
    expect(hasImage).toBe(true);
  });

  it("uses native title/body placeholders and theme-inheriting text", async () => {
    const blob = await exportToPptx(SAMPLE_MD, { title: "Test" });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const slide = await zip.file("ppt/slides/slide1.xml")?.async("string");
    expect(slide).toBeTruthy();
    // Title + body placeholders on the slide.
    expect(slide).toContain('type="title"');
    expect(slide).toContain('type="body"');
    // Text is stamped with the theme text colour (tx1) and has no hardcoded
    // font face or black fill, so re-theming in PowerPoint restyles it.
    expect(slide).toContain('<a:schemeClr val="tx1"/>');
    expect(slide).not.toContain('<a:srgbClr val="000000"/>');
    expect(slide).not.toContain('typeface="Arial"');
  });
});
