import { describe, it, expect } from "vitest";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { slugify } from "../lib/slug";
import { headingSlugIndex } from "./Editor";

function makeEditor(content: string) {
  return new Editor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3, 4, 5, 6] }, codeBlock: false }),
      Markdown,
    ],
    content,
    contentType: "markdown" as any,
  });
}

describe("slugify", () => {
  it("lowercases, replaces spaces with dashes and strips punctuation", () => {
    expect(slugify("Hello, World!")).toBe("hello-world");
    expect(slugify("Introduction to TypeScript")).toBe("introduction-to-typescript");
    expect(slugify("  Trimmed  Heading  ")).toBe("trimmed-heading");
  });

  it("keeps non-Latin letters (Thai) intact", () => {
    expect(slugify("บทนำ")).toBe("บทนำ");
    expect(slugify("วิธีใช้งาน")).toBe("วิธีใช้งาน");
  });
});

describe("headingSlugIndex", () => {
  it("maps each heading's slug to its document position", () => {
    const editor = makeEditor(
      "# Introduction\n\nSome text.\n\n## Getting Started\n\n## Deep Dive\n\n### Even Deeper",
    );
    const index = headingSlugIndex(editor);
    expect(index.get("introduction")).toBe(0);
    expect(index.get("getting-started")).toBeGreaterThan(index.get("introduction")!);
    expect(index.get("deep-dive")).toBeGreaterThan(index.get("getting-started")!);
    expect(index.get("even-deeper")).toBeGreaterThan(index.get("deep-dive")!);
    editor.destroy();
  });

  it("keeps the first occurrence for duplicate headings", () => {
    const editor = makeEditor("# Title\n\nText\n\n# Title\n\nMore");
    const index = headingSlugIndex(editor);
    const occurrences = [...index.values()];
    expect(occurrences.filter((p) => p === index.get("title")).length).toBe(1);
    expect(index.get("title")).toBe(0);
    editor.destroy();
  });
});
