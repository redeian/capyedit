import { describe, it, expect } from "vitest";
import { parseSlides } from "./present";

describe("parseSlides", () => {
  it("splits content by --- separators", () => {
    const content = `# Slide 1\n\nContent one\n\n---\n\n# Slide 2\n\nContent two`;
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].markdown).toContain("# Slide 1");
    expect(slides[1].markdown).toContain("# Slide 2");
  });

  it("trims whitespace from slides", () => {
    const content = `# Slide 1\n\n---\n\n  \n# Slide 2  \n`;
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[1].markdown.trim()).toBe("# Slide 2");
  });

  it("filters out empty slides", () => {
    const content = `# Slide 1\n\n---\n\n\n\n---\n\n# Slide 3`;
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].markdown).toContain("# Slide 1");
    expect(slides[1].markdown).toContain("# Slide 3");
  });

  it("skips empty first slide when content starts with ---", () => {
    const content = `---\n\n# Slide 1`;
    const slides = parseSlides(content);
    expect(slides).toHaveLength(1);
    expect(slides[0].markdown).toContain("# Slide 1");
  });

  it("falls back to heading split when no --- found", () => {
    const content = `# Intro\n\nSome text\n\n## Details\n\nMore text\n\n# Outro\n\nFinal words`;
    const slides = parseSlides(content);
    expect(slides.length).toBeGreaterThanOrEqual(3);
    expect(slides[0].markdown).toContain("# Intro");
    expect(slides[1].markdown).toContain("## Details");
    expect(slides[2].markdown).toContain("# Outro");
  });

  it("returns single slide for content with no --- and no headings", () => {
    const content = "Just a paragraph.\n\nAnother paragraph.";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(1);
    expect(slides[0].markdown).toBe(content);
  });

  it("returns empty array for empty content", () => {
    expect(parseSlides("")).toHaveLength(0);
    expect(parseSlides("  \n\n  ")).toHaveLength(0);
  });

  it("handles --- with surrounding whitespace", () => {
    const content = `# A\n\n  ---  \n\n# B`;
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
  });

  it("handles --- with no surrounding blank lines", () => {
    const content = `# A\n---\n# B`;
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
  });
});
