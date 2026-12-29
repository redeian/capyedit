import { describe, it, expect, vi, beforeEach } from "vitest";

// Use vi.hoisted so mock variables are available inside hoisted vi.mock factories
const mocks = vi.hoisted(() => ({
  readFile: vi.fn().mockResolvedValue(new Uint8Array([0x89, 0x50, 0x4e, 0x47])),
  createObjectURL: vi.fn(),
  revokeObjectURL: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-fs", () => ({
  readFile: mocks.readFile,
}));

// Mock URL.createObjectURL and URL.revokeObjectURL
let blobUrlCounter = 0;
vi.stubGlobal("URL", {
  ...URL,
  createObjectURL: mocks.createObjectURL.mockImplementation(() => `blob:mock-${blobUrlCounter++}`),
  revokeObjectURL: mocks.revokeObjectURL,
});

import {
  resolveImageToBlobUrl,
  resolveMarkdownImages,
  relativizeMarkdownImages,
  registerBlobUrl,
  clearBlobUrlCache,
} from "./imageManager";

describe("imageManager", () => {
  beforeEach(() => {
    clearBlobUrlCache();
    mocks.readFile.mockClear();
    mocks.createObjectURL.mockClear();
    mocks.revokeObjectURL.mockClear();
    blobUrlCounter = 0;
  });

  // ─────────────────────────────────────────────────────────────────────────
  // resolveImageToBlobUrl
  // ───────────────────────────────────────────────────────────────────────

  describe("resolveImageToBlobUrl", () => {
    it("reads file and creates a blob URL", async () => {
      const url = await resolveImageToBlobUrl(
        "assets/hash.png",
        "/docs/mydoc",
      );
      expect(mocks.readFile).toHaveBeenCalledWith("/docs/mydoc/assets/hash.png");
      expect(url).toMatch(/^blob:mock-/);
      expect(mocks.createObjectURL).toHaveBeenCalledTimes(1);
    });

    it("caches blob URLs — second call does not re-read the file", async () => {
      const url1 = await resolveImageToBlobUrl(
        "assets/hash.png",
        "/docs/mydoc",
      );
      const url2 = await resolveImageToBlobUrl(
        "assets/hash.png",
        "/docs/mydoc",
      );

      expect(url1).toBe(url2);
      expect(mocks.readFile).toHaveBeenCalledTimes(1);
      expect(mocks.createObjectURL).toHaveBeenCalledTimes(1);
    });

    it("creates separate blob URLs for different files", async () => {
      const url1 = await resolveImageToBlobUrl(
        "assets/hash1.png",
        "/docs",
      );
      const url2 = await resolveImageToBlobUrl(
        "assets/hash2.png",
        "/docs",
      );

      expect(url1).not.toBe(url2);
    });

    it("returns the relative path as fallback when file read fails", async () => {
      mocks.readFile.mockRejectedValueOnce(new Error("File not found"));
      const url = await resolveImageToBlobUrl(
        "assets/missing.png",
        "/docs",
      );
      expect(url).toBe("assets/missing.png");
    });
  });

  // ───────────────────────────────────────────────────────────────────────
  // registerBlobUrl + relativizeMarkdownImages
  // ───────────────────────────────────────────────────────────────────────

  describe("registerBlobUrl", () => {
    it("registers a blob URL that can be relativized back", () => {
      const fullPath = "/docs/assets/hash.png";
      const blobUrl = "blob:custom-test-123";
      registerBlobUrl(fullPath, blobUrl);

      const markdown = `![Alt](${blobUrl})`;
      const relativized = relativizeMarkdownImages(markdown);
      expect(relativized).toBe("![Alt](assets/hash.png)");
    });

    it("handles HTML img tags with blob URLs", () => {
      const fullPath = "/docs/assets/hash.png";
      const blobUrl = "blob:html-test-456";
      registerBlobUrl(fullPath, blobUrl);

      const markdown = `<img src="${blobUrl}" width="600" height="400" />`;
      const relativized = relativizeMarkdownImages(markdown);
      expect(relativized).toBe(
        '<img src="assets/hash.png" width="600" height="400" />',
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────
  // relativizeMarkdownImages
  // ───────────────────────────────────────────────────────────────────────

  describe("relativizeMarkdownImages", () => {
    it("converts markdown blob URLs back to relative paths", () => {
      registerBlobUrl("/docs/assets/abc.png", "blob:abc");
      const md = '![Screenshot](blob:abc)\n\nText after.';
      const result = relativizeMarkdownImages(md);
      expect(result).toBe("![Screenshot](assets/abc.png)\n\nText after.");
    });

    it("converts HTML img blob URLs back to relative paths", () => {
      registerBlobUrl("/docs/assets/def.png", "blob:def");
      const md = `<img src="blob:def" width="100" height="50" />`;
      const result = relativizeMarkdownImages(md);
      expect(result).toBe(
        '<img src="assets/def.png" width="100" height="50" />',
      );
    });

    it("handles multiple blob URLs in the same content", () => {
      registerBlobUrl("/docs/assets/a.png", "blob:a");
      registerBlobUrl("/docs/assets/b.png", "blob:b");
      const md = "![First](blob:a) and ![Second](blob:b)";
      const result = relativizeMarkdownImages(md);
      expect(result).toBe(
        "![First](assets/a.png) and ![Second](assets/b.png)",
      );
    });

    it("leaves unknown blob URLs unchanged", () => {
      const md = "![Unknown](blob:unknown-url)";
      const result = relativizeMarkdownImages(md);
      expect(result).toBe("![Unknown](blob:unknown-url)");
    });

    it("handles content with no images", () => {
      const md = "# Hello World\n\nThis is just text.";
      const result = relativizeMarkdownImages(md);
      expect(result).toBe(md);
    });

    it("handles empty content", () => {
      expect(relativizeMarkdownImages("")).toBe("");
    });

    it("preserves alt text with special characters", () => {
      registerBlobUrl("/docs/assets/x.png", "blob:x");
      const md = '![Screenshot "test" & demo](blob:x)';
      const result = relativizeMarkdownImages(md);
      expect(result).toBe('![Screenshot "test" & demo](assets/x.png)');
    });

    it("handles mixed markdown and HTML images", () => {
      registerBlobUrl("/docs/assets/md.png", "blob:md");
      registerBlobUrl("/docs/assets/html.png", "blob:html");
      const md = `![MD](blob:md)\n\n<img src="blob:html" width="200" height="100" />`;
      const result = relativizeMarkdownImages(md);
      expect(result).toBe(
        `![MD](assets/md.png)\n\n<img src="assets/html.png" width="200" height="100" />`,
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────
  // resolveMarkdownImages
  // ───────────────────────────────────────────────────────────────────────

  describe("resolveMarkdownImages", () => {
    it("resolves markdown image paths to blob URLs", async () => {
      const md = "![Alt](assets/hash.png)\n\nText.";
      const resolved = await resolveMarkdownImages(md, "/docs");
      expect(resolved).toMatch(/^!\[Alt\]\(blob:mock-\d+\)\n\nText\.$/);
    });

    it("resolves HTML img tag paths to blob URLs", async () => {
      const md = '<img src="assets/hash.png" width="100" />';
      const resolved = await resolveMarkdownImages(md, "/docs");
      expect(resolved).toMatch(
        /^<img src="blob:mock-\d+" width="100" \/>$/,
      );
    });

    it("resolves multiple images in parallel", async () => {
      const md = "![A](assets/a.png) and ![B](assets/b.png)";
      const resolved = await resolveMarkdownImages(md, "/docs");
      expect(resolved).toMatch(
        /^!\[A\]\(blob:mock-\d+\) and !\[B\]\(blob:mock-\d+\)$/,
      );
    });

    it("deduplicates — same image resolves to same blob URL", async () => {
      const md = "![A](assets/same.png) and ![B](assets/same.png)";
      const resolved = await resolveMarkdownImages(md, "/docs");
      // Both should reference the same blob URL
      const matches = resolved.match(/blob:mock-\d+/g);
      expect(matches).toHaveLength(2);
      expect(matches![0]).toBe(matches![1]);
    });

    it("passes through content with no images unchanged", async () => {
      const md = "# Hello\n\nNo images here.";
      const resolved = await resolveMarkdownImages(md, "/docs");
      expect(resolved).toBe(md);
    });

    it("handles empty content", async () => {
      const resolved = await resolveMarkdownImages("", "/docs");
      expect(resolved).toBe("");
    });
  });

  // ───────────────────────────────────────────────────────────────────────
  // clearBlobUrlCache
  // ───────────────────────────────────────────────────────────────────────

  describe("clearBlobUrlCache", () => {
    it("revokes all cached blob URLs", async () => {
      await resolveImageToBlobUrl("assets/a.png", "/docs");
      await resolveImageToBlobUrl("assets/b.png", "/docs");

      expect(mocks.revokeObjectURL).not.toHaveBeenCalled();

      clearBlobUrlCache();

      expect(mocks.revokeObjectURL).toHaveBeenCalledTimes(2);
    });

    it("allows re-resolution after clearing", async () => {
      await resolveImageToBlobUrl("assets/a.png", "/docs");
      clearBlobUrlCache();

      mocks.readFile.mockClear();
      mocks.createObjectURL.mockClear();

      await resolveImageToBlobUrl("assets/a.png", "/docs");
      expect(mocks.readFile).toHaveBeenCalledTimes(1);
      expect(mocks.createObjectURL).toHaveBeenCalledTimes(1);
    });
  });

  // ───────────────────────────────────────────────────────────────────────
  // Round-trip: resolve → relativize
  // ───────────────────────────────────────────────────────────────────────

  describe("round-trip", () => {
    it("resolve then relativize returns the original paths", async () => {
      const original = "![Screenshot](assets/abc123.png)\n\nText here.";
      const resolved = await resolveMarkdownImages(original, "/docs");
      const relativized = relativizeMarkdownImages(resolved);
      expect(relativized).toBe(original);
    });

    it("round-trip with HTML img tags", async () => {
      const original =
        '<img src="assets/def456.png" width="600" height="400" />';
      const resolved = await resolveMarkdownImages(original, "/docs");
      const relativized = relativizeMarkdownImages(resolved);
      expect(relativized).toBe(original);
    });

    it("round-trip with mixed markdown and HTML", async () => {
      const original =
        '![MD](assets/md.png)\n\n<img src="assets/html.png" width="200" />';
      const resolved = await resolveMarkdownImages(original, "/docs");
      const relativized = relativizeMarkdownImages(resolved);
      expect(relativized).toBe(original);
    });
  });
});