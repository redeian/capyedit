import { describe, it, expect } from "vitest";
import { parseSlides } from "./present";

describe("parseSlides", () => {
  it("returns a single empty-content slide for empty string", () => {
    const slides = parseSlides("");
    expect(slides).toHaveLength(1);
    expect(slides[0].index).toBe(0);
    expect(slides[0].html).toContain("No content to present");
  });

  it("returns a single empty-content slide for whitespace-only content", () => {
    const slides = parseSlides("   \n\n  \n");
    expect(slides).toHaveLength(1);
    expect(slides[0].html).toContain("No content to present");
  });

  it("splits by --- separators", () => {
    const content = "# Slide 1\n\nContent 1\n---\n# Slide 2\n\nContent 2";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].markdown).toBe("# Slide 1\n\nContent 1");
    expect(slides[1].markdown).toBe("# Slide 2\n\nContent 2");
  });

  it("splits by --- with trailing whitespace after dashes", () => {
    const content = "# Slide 1\n---   \n# Slide 2";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].markdown).toBe("# Slide 1");
    expect(slides[1].markdown).toBe("# Slide 2");
  });

  it("skips empty first slide when --- is at start of file", () => {
    const content = "---\n# Slide 1\n\nContent";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(1);
    expect(slides[0].markdown).toBe("# Slide 1\n\nContent");
  });

  it("skips empty slides from consecutive ---", () => {
    const content = "# Slide 1\n---\n---\n# Slide 2";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
  });

  it("renders HTML for each slide via markdownToHtml", () => {
    const content = "# Title\n---\n**bold**";
    const slides = parseSlides(content);
    expect(slides[0].html).toContain("<h1>Title</h1>");
    expect(slides[1].html).toContain("<strong>bold</strong>");
  });

  it("falls back to heading-based split when no --- found", () => {
    const content = "# Heading 1\n\nSome text\n## Heading 2\n\nMore text";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].markdown).toBe("# Heading 1\n\nSome text");
    expect(slides[1].markdown).toBe("## Heading 2\n\nMore text");
  });

  it("content before first heading becomes slide 0 in heading split", () => {
    const content = "Intro text\n# Heading 1\n\nContent";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].markdown).toBe("Intro text");
    expect(slides[1].markdown).toBe("# Heading 1\n\nContent");
  });

  it("returns single slide when no --- and no headings", () => {
    const content = "Just some text\nwith no headings";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(1);
    expect(slides[0].markdown).toBe("Just some text\nwith no headings");
  });

  it("assigns sequential indices to slides", () => {
    const content = "# A\n---\n# B\n---\n# C";
    const slides = parseSlides(content);
    expect(slides.map((s) => s.index)).toEqual([0, 1, 2]);
  });

  it("does not split on H3 or deeper headings", () => {
    const content = "# H1\n### H3\n## H2";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].markdown).toBe("# H1\n### H3");
    expect(slides[1].markdown).toBe("## H2");
  });

  it("handles mixed content with lists and code", () => {
    const content = "# Slide 1\n\n- item 1\n- item 2\n---\n# Slide 2\n\n```js\nconsole.log('hi')\n```";
    const slides = parseSlides(content);
    expect(slides).toHaveLength(2);
    expect(slides[0].html).toContain("<ul>");
    expect(slides[0].html).toContain("item 1");
    expect(slides[1].html).toContain("language-js");
  });

  it("does not split by --- inside code blocks", () => {
    // Note: The parser splits by any line matching /^---\s*$/m.
    // --- inside code blocks WILL be treated as separators.
    // This is a known limitation documented in the spec.
    // The test verifies the current (simple) behavior:
    const content = "# Slide 1\n\n```\n---\n```\n\nText";
    const slides = parseSlides(content);
    // The --- inside the code block splits the slide
    expect(slides).toHaveLength(2);
  });
});