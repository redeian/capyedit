import { describe, expect, it } from "vitest";
import {
  DEFAULT_MAX_TITLE_LENGTH,
  extractDocumentTitle,
  hasSettledTitleLine,
  isUntitledFileName,
  suggestSaveFileName,
} from "./documentTitle";

describe("isUntitledFileName", () => {
  it("matches default Untitled variants with or without extensions", () => {
    expect(isUntitledFileName("Untitled")).toBe(true);
    expect(isUntitledFileName("Untitled.md")).toBe(true);
    expect(isUntitledFileName("Untitled 2.md")).toBe(true);
    expect(isUntitledFileName("Untitled (3).md")).toBe(true);
    expect(isUntitledFileName("untitled.txt")).toBe(true);
    expect(isUntitledFileName("  Untitled.markdown  ")).toBe(true);
  });

  it("does not match custom or already-renamed filenames", () => {
    expect(isUntitledFileName("Welcome.md")).toBe(false);
    expect(isUntitledFileName("Untitled Notes.md")).toBe(false);
    expect(isUntitledFileName("My Untitled.md")).toBe(false);
    expect(isUntitledFileName("Q3 Roadmap.md")).toBe(false);
  });
});

describe("extractDocumentTitle", () => {
  it("extracts ATX headings (H1-H6) and trims closing hashes", () => {
    expect(extractDocumentTitle("# Q3 Product Roadmap\n\nBody")).toBe("Q3 Product Roadmap");
    expect(extractDocumentTitle("### Weekly Sync ###\nNotes")).toBe("Weekly Sync");
    expect(extractDocumentTitle("###### Deep Note")).toBe("Deep Note");
  });

  it("extracts Setext H1 and H2 headings", () => {
    expect(extractDocumentTitle("Architecture Overview\n=====================\n\nBody")).toBe(
      "Architecture Overview",
    );
    expect(extractDocumentTitle("Sprint Retro\n------------\n")).toBe("Sprint Retro");
  });

  it("cleans inline markdown while preserving snake_case identifiers", () => {
    expect(
      extractDocumentTitle("# **Launch** `v2` [Checklist](https://example.com) ![logo](a.png)"),
    ).toBe("Launch v2 Checklist");
    expect(extractDocumentTitle("# Fix `my_helper_fn` in _italic_ mode")).toBe(
      "Fix my_helper_fn in italic mode",
    );
    expect(extractDocumentTitle("# Keep snake_case_name intact")).toBe("Keep snake_case_name intact");
  });

  it("skips YAML frontmatter and fenced code blocks before finding headings or text", () => {
    const md = [
      "---",
      "title: Ignored Frontmatter",
      "date: 2026-11-27",
      "---",
      "",
      "```bash",
      "# Not a heading comment",
      "```",
      "",
      "# Actual Document Title",
      "",
      "Body text",
    ].join("\n");
    expect(extractDocumentTitle(md)).toBe("Actual Document Title");
  });

  it("falls back to first meaningful text line when there is no heading", () => {
    const md = [
      "---",
      "",
      "![hero](assets/hero.png)",
      "https://example.com/bare-link",
      "- [ ] Draft quarterly OKRs for engineering",
      "Second line",
    ].join("\n");
    expect(extractDocumentTitle(md)).toBe("Draft quarterly OKRs for engineering");
  });

  it("strips forbidden filename chars and rejects punctuation-only or Untitled headings", () => {
    expect(extractDocumentTitle('# API: v1/v2 *Draft* "Plan"? a<2 >3|yes <span>ok</span>')).toBe(
      "API v1 v2 Draft Plan a 2 3 yes ok",
    );
    expect(extractDocumentTitle("---\n***\n![]()\n   ")).toBeNull();
    expect(extractDocumentTitle("# Untitled")).toBeNull();
    expect(extractDocumentTitle("# Untitled\n\nMeeting notes")).toBe("Meeting notes");
    expect(extractDocumentTitle("# ...")).toBeNull();
  });

  it("truncates long English titles cleanly at a word boundary", () => {
    const longHeading =
      "# Quarterly Engineering Architecture Review and Reliability Roadmap for Next Year";
    const result = extractDocumentTitle(longHeading);
    expect(result).not.toBeNull();
    expect(Array.from(result!).length).toBeLessThanOrEqual(DEFAULT_MAX_TITLE_LENGTH);
    expect(result).toBe("Quarterly Engineering Architecture Review and");
  });

  it("supports Thai and CJK titles and truncates without splitting surrogate pairs", () => {
    expect(extractDocumentTitle("# สรุปแผนงานไตรมาสที่ 3")).toBe("สรุปแผนงานไตรมาสที่ 3");

    const longThai = `# ${"ก".repeat(65)}`;
    const truncatedThai = extractDocumentTitle(longThai, 50);
    expect(truncatedThai).toBe("ก".repeat(50));

    const emojiTitle = "# 🚀 Launch Notes for 2026";
    const truncatedEmoji = extractDocumentTitle(emojiTitle, 15);
    expect(truncatedEmoji).toBe("🚀 Launch Notes");
  });
});

describe("hasSettledTitleLine", () => {
  it("returns false while still on the title line (even with trailing blank lines) and true once body content follows", () => {
    expect(hasSettledTitleLine("")).toBe(false);
    expect(hasSettledTitleLine("# Hello")).toBe(false);
    expect(hasSettledTitleLine("# Hello\n\n")).toBe(false);
    expect(hasSettledTitleLine("# Hello\n\nBody")).toBe(true);
  });

  it("accounts for leading YAML frontmatter", () => {
    expect(hasSettledTitleLine("---\ntags: [a]\n---\n# Hello")).toBe(false);
    expect(hasSettledTitleLine("---\ntags: [a]\n---\n# Hello\nBody")).toBe(true);
  });
});

describe("suggestSaveFileName", () => {
  it("pre-fills Untitled filenames from document content while keeping extensions", () => {
    expect(suggestSaveFileName("Untitled", "# Q3 Product Roadmap\n\nDetails")).toBe(
      "Q3 Product Roadmap.md",
    );
    expect(suggestSaveFileName("Untitled.txt", "# Plain Text Note\nLine 2")).toBe(
      "Plain Text Note.txt",
    );
    expect(suggestSaveFileName("Untitled", "")).toBe("Untitled.md");
  });

  it("keeps custom filenames unchanged", () => {
    expect(suggestSaveFileName("notes.md", "# Different Heading")).toBe("notes.md");
    expect(suggestSaveFileName("config.yml", "# yaml comment")).toBe("config.yml");
    expect(suggestSaveFileName("scratch", "# Heading")).toBe("scratch.md");
  });
});
