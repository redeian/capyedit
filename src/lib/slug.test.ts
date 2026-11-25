import { describe, it, expect } from "vitest";
import { slugify } from "./slug";

describe("slugify", () => {
  it("lowercases English text and converts whitespace runs to single hyphens", () => {
    expect(slugify("Hello World")).toBe("hello-world");
    expect(slugify("  Multiple   Spaces\tHere  ")).toBe("multiple-spaces-here");
  });

  it("strips ASCII punctuation while preserving numbers and hyphens", () => {
    expect(slugify("Release v0.4.0: What's New? (Draft!)")).toBe(
      "release-v040-whats-new-draft",
    );
    expect(slugify("pre-existing-slug 2026")).toBe("pre-existing-slug-2026");
  });

  it("preserves Thai letters and combining vowel/tone marks", () => {
    expect(slugify("บทที่ 1: การติดตั้ง & ใช้งาน")).toBe(
      "บทที่-1-การติดตั้ง-ใช้งาน",
    );
    expect(slugify("คู่มือการใช้งาน CapyEdit")).toBe("คู่มือการใช้งาน-capyedit");
  });

  it("strips emojis/symbols and handles empty or punctuation-only inputs", () => {
    expect(slugify("Quick 🚀 Start")).toBe("quick-start");
    // .trim() runs before stripping non-letter/number characters, so a leading symbol
    // followed by a space retains the separator space as a leading hyphen.
    expect(slugify("🚀 Quick Start")).toBe("-quick-start");
    expect(slugify("")).toBe("");
    expect(slugify("   ")).toBe("");
    expect(slugify("!@#$%^&*()")).toBe("");
  });
});
