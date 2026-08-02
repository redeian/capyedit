import { describe, it, expect } from "vitest";
import { shouldSkipGarbageCollection } from "./gcSafety";

describe("shouldSkipGarbageCollection", () => {
  it("returns false when no other windows have files", () => {
    expect(shouldSkipGarbageCollection("/docs/notes/file.md", [])).toBe(false);
  });

  it("returns false when other windows have files in different directories", () => {
    expect(
      shouldSkipGarbageCollection("/docs/notes/file.md", ["/docs/images/pic.md"]),
    ).toBe(false);
  });

  it("returns true when another window has a file in the same directory", () => {
    expect(
      shouldSkipGarbageCollection("/docs/notes/file.md", ["/docs/notes/other.md"]),
    ).toBe(true);
  });

  it("returns true when multiple other windows have files in the same directory", () => {
    expect(
      shouldSkipGarbageCollection("/docs/notes/file.md", [
        "/docs/notes/other.md",
        "/docs/notes/third.md",
      ]),
    ).toBe(true);
  });

  it("returns false when other paths are null (unsaved windows)", () => {
    expect(
      shouldSkipGarbageCollection("/docs/notes/file.md", [null, null]),
    ).toBe(false);
  });

  it("handles mixed null and same-directory paths", () => {
    expect(
      shouldSkipGarbageCollection("/docs/notes/file.md", [
        null,
        "/docs/notes/other.md",
      ]),
    ).toBe(true);
  });

  it("handles Windows-style paths", () => {
    expect(
      shouldSkipGarbageCollection("C:\\docs\\notes\\file.md", [
        "C:\\docs\\notes\\other.md",
      ]),
    ).toBe(true);
  });
});