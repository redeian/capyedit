import { describe, it, expect, beforeEach } from "vitest";
import {
  getOtherWindowFilePaths,
  registerWindowFilePath,
  shouldSkipGarbageCollection,
  unregisterWindowFilePath,
  WINDOW_PATHS_STORAGE_KEY,
} from "./gcSafety";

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

describe("multi-window path registry", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("registers, reads other window paths, and unregisters cleanly", () => {
    const now = 1_700_000_000_000;
    registerWindowFilePath("win-1", "/docs/notes/a.md", now);
    registerWindowFilePath("win-2", "/docs/notes/b.md", now);
    registerWindowFilePath("win-3", null, now);

    const others = getOtherWindowFilePaths("win-1", now);
    expect(others).toEqual(["/docs/notes/b.md", null]);
    expect(shouldSkipGarbageCollection("/docs/notes/a.md", others)).toBe(true);

    unregisterWindowFilePath("win-2", now);
    const afterUnregister = getOtherWindowFilePaths("win-1", now);
    expect(afterUnregister).toEqual([null]);
    expect(shouldSkipGarbageCollection("/docs/notes/a.md", afterUnregister)).toBe(false);
  });

  it("prunes stale window entries older than 24 hours", () => {
    const oldTime = 1_700_000_000_000;
    const now = oldTime + 25 * 60 * 60 * 1000;
    localStorage.setItem(
      WINDOW_PATHS_STORAGE_KEY,
      JSON.stringify({
        "stale-win": { path: "/docs/notes/stale.md", updatedAt: oldTime },
        "fresh-win": { path: "/docs/notes/fresh.md", updatedAt: now - 1000 },
      }),
    );

    expect(getOtherWindowFilePaths("win-current", now)).toEqual(["/docs/notes/fresh.md"]);
  });
});