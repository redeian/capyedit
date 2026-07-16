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
  createObjectURL: mocks.createObjectURL.mockImplementation(
    () => `blob:mock-${blobUrlCounter++}`,
  ),
  revokeObjectURL: mocks.revokeObjectURL,
});

import {
  resolveImageToBlobUrl,
  resolveMarkdownImages,
  relativizeMarkdownImages,
  registerBlobUrl,
  clearBlobUrlCache,
} from "./imageManager";

/**
 * Integration tests that verify the end-to-end flows of the image system.
 * These tests simulate the real usage patterns:
 *
 * 1. Paste flow: save image → create blob URL → register → insert into editor
 * 2. Save flow: editor produces markdown → relativize → store
 * 3. Load flow: read markdown → resolve → display
 * 4. Keystroke flow: editor produces markdown → relativize → compare → skip setContent
 */
describe("image system integration flows", () => {
  beforeEach(() => {
    clearBlobUrlCache();
    mocks.readFile.mockClear();
    mocks.createObjectURL.mockClear();
    mocks.revokeObjectURL.mockClear();
    blobUrlCounter = 0;
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Flow: Paste image → editor shows blob URL → save relativizes to assets/
  // ───────────────────────────────────────────────────────────────────────

  it("paste flow: blob URL registered → relativize converts back to relative path", async () => {
    const docDir = "/docs";
    const fullPath = "/docs/assets/abc123def456.png";
    const blobUrl = "blob:mock-paste-001";

    // Simulate what useImagePaste does after saveImage:
    // 1. Create blob URL from the saved file
    // 2. Register in shared cache
    registerBlobUrl(fullPath, blobUrl);

    // Simulate what the editor's onUpdate handler does:
    // getMarkdown() returns markdown with blob URL → relativize
    const editorMarkdown = "![Screenshot](blob:mock-paste-001)";
    const relativized = relativizeMarkdownImages(editorMarkdown);

    // The relativized markdown should have the relative path
    expect(relativized).toBe("![Screenshot](assets/abc123def456.png)");
  });

  // ───────────────────────────────────────────────────────────────────────
  // Flow: Paste same image twice → same hash → dedup
  // ───────────────────────────────────────────────────────────────────────

  it("dedup: same blob URL path resolves to same relative path", () => {
    const fullPath = "/docs/assets/samehash.png";
    const blobUrl = "blob:mock-dedup-001";

    registerBlobUrl(fullPath, blobUrl);

    // First paste
    const md1 = relativizeMarkdownImages(`![A](${blobUrl})`);
    // Second paste (same image → same hash → same path)
    const md2 = relativizeMarkdownImages(`![B](${blobUrl})`);

    // Both should resolve to the same relative path
    expect(md1).toBe("![A](assets/samehash.png)");
    expect(md2).toBe("![B](assets/samehash.png)");
  });

  // ───────────────────────────────────────────────────────────────────────
  // Flow: Keystroke — content comparison prevents unnecessary setContent
  // ───────────────────────────────────────────────────────────────────────

  it("keystroke flow: relativized editor markdown matches stored content → no setContent needed", async () => {
    const docDir = "/docs";

    // Simulate loading a file with an image
    const storedMarkdown = "![Photo](assets/abc123.png)\n\nSome text.";
    const resolved = await resolveMarkdownImages(storedMarkdown, docDir);

    // Editor now has resolved markdown (with blob URL)
    // User types "!" at the end
    // onUpdate fires: getMarkdown() → relativize → updateContent()
    const editorMarkdownAfterTyping = resolved.replace("Some text.", "Some text.!");
    const relativized = relativizeMarkdownImages(editorMarkdownAfterTyping);

    // The relativized markdown should match what would be stored
    // (original stored markdown + the typed character)
    const expectedStored = storedMarkdown.replace("Some text.", "Some text.!");
    expect(relativized).toBe(expectedStored);

    // In the Editor component, the content comparison would be:
    // content (from updateContent) === relativizedCurrentMd (from editor)
    // Since they match, setContent would NOT be called
    const contentFromUpdateContent = expectedStored;
    expect(contentFromUpdateContent).toBe(relativized);
  });

  // ───────────────────────────────────────────────────────────────────────
  // Flow: Load file → resolve images → editor displays blob URLs
  // ───────────────────────────────────────────────────────────────────────

  it("load flow: markdown with assets/ paths → resolved to blob URLs", async () => {
    const docDir = "/docs";
    const markdown =
      "![Image A](assets/hashA.png)\n\n![Image B](assets/hashB.png)";

    const resolved = await resolveMarkdownImages(markdown, docDir);

    // Both images should be resolved to blob URLs
    expect(resolved).toContain("blob:mock-0");
    expect(resolved).toContain("blob:mock-1");
    expect(resolved).not.toContain("assets/");
    expect(resolved).toContain("![Image A]");
    expect(resolved).toContain("![Image B]");
  });

  // ───────────────────────────────────────────────────────────────────────
  // Flow: Round-trip — load → edit → save → reload
  // ───────────────────────────────────────────────────────────────────────

  it("round-trip: load → edit → relativize → matches expected stored content", async () => {
    const docDir = "/docs";
    const original = "![Photo](assets/abc123.png)\n\nHello world.";

    // 1. Load: resolve images
    const resolved = await resolveMarkdownImages(original, docDir);

    // 2. Edit: user adds text (simulated by string manipulation)
    const editedMarkdown = resolved.replace("Hello world.", "Hello world!!");

    // 3. Save: relativize
    const relativized = relativizeMarkdownImages(editedMarkdown);

    // 4. The relativized content should be the original + edit
    expect(relativized).toBe("![Photo](assets/abc123.png)\n\nHello world!!");
  });

  // ───────────────────────────────────────────────────────────────────────
  // Flow: Resized image — HTML img tag with blob URL → relativize
  // ───────────────────────────────────────────────────────────────────────

  it("resized image: HTML img tag with blob URL relativizes correctly", async () => {
    const docDir = "/docs";
    const fullPath = "/docs/assets/resized123.png";

    // Load image
    const original = '<img src="assets/resized123.png" width="600" height="400" />';
    const resolved = await resolveMarkdownImages(original, docDir);

    // Extract the blob URL from resolved markdown
    const blobUrlMatch = resolved.match(/src="(blob:mock-[^"]+)"/);
    expect(blobUrlMatch).not.toBeNull();
    const blobUrl = blobUrlMatch![1];

    // Simulate resize: editor outputs HTML img with blob URL + dimensions
    const editorMarkdown = `<img src="${blobUrl}" width="800" height="533" />`;

    // Relativize for storage
    const relativized = relativizeMarkdownImages(editorMarkdown);

    expect(relativized).toBe(
      '<img src="assets/resized123.png" width="800" height="533" />',
    );
  });

  // ───────────────────────────────────────────────────────────────────────
  // Flow: Mixed markdown and HTML images in the same document
  // ───────────────────────────────────────────────────────────────────────

  it("mixed format: markdown and HTML images coexist", async () => {
    const docDir = "/docs";
    const original =
      '![MD Image](assets/mdhash.png)\n\n<img src="assets/htmlhash.png" width="100" height="50" />';

    // Load
    const resolved = await resolveMarkdownImages(original, docDir);
    expect(resolved).toContain("blob:mock-0");
    expect(resolved).toContain("blob:mock-1");

    // Relativize
    const relativized = relativizeMarkdownImages(resolved);
    expect(relativized).toBe(original);
  });

  // ───────────────────────────────────────────────────────────────────────
  // Flow: Blob URL cache cleared on unmount — no stale references
  // ───────────────────────────────────────────────────────────────────────

  it("cache cleanup: clearBlobUrlCache revokes all URLs and clears reverse map", async () => {
    const docDir = "/docs";

    // Load two images
    await resolveImageToBlobUrl("assets/a.png", docDir);
    await resolveImageToBlobUrl("assets/b.png", docDir);

    expect(mocks.revokeObjectURL).not.toHaveBeenCalled();

    // Clear cache (simulates component unmount)
    clearBlobUrlCache();

    // Both blob URLs should be revoked
    expect(mocks.revokeObjectURL).toHaveBeenCalledTimes(2);

    // Reverse map is cleared — relativize can't find blob URLs anymore
    const result = relativizeMarkdownImages("![A](blob:mock-0)");
    expect(result).toBe("![A](blob:mock-0)"); // unchanged — can't resolve
  });

  // ───────────────────────────────────────────────────────────────────────
  // Flow: Multiple images, some identical — dedup in resolution
  // ───────────────────────────────────────────────────────────────────────

  it("resolve dedup: same image path resolves to same blob URL", async () => {
    const docDir = "/docs";
    const markdown = "![A](assets/same.png) and ![B](assets/same.png) and ![C](assets/same.png)";

    const resolved = await resolveMarkdownImages(markdown, docDir);

    // All three should use the same blob URL
    const blobUrls = resolved.match(/blob:mock-\d+/g);
    expect(blobUrls).toHaveLength(3);
    expect(blobUrls![0]).toBe(blobUrls![1]);
    expect(blobUrls![1]).toBe(blobUrls![2]);

    // Only one file read should have occurred
    expect(mocks.readFile).toHaveBeenCalledTimes(1);
    expect(mocks.createObjectURL).toHaveBeenCalledTimes(1);
  });
});