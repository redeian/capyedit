import { describe, it, expect, vi, beforeEach } from "vitest";

// Use vi.hoisted so mock variables are available inside hoisted vi.mock factories
const mocks = vi.hoisted(() => ({
  writeFile: vi.fn().mockResolvedValue(undefined),
  readFile: vi.fn().mockResolvedValue(new Uint8Array([0x89, 0x50, 0x4e, 0x47])),
  mkdir: vi.fn().mockResolvedValue(undefined),
  exists: vi.fn().mockResolvedValue(false),
  readDir: vi.fn().mockResolvedValue([]),
  remove: vi.fn().mockResolvedValue(undefined),
  readTextFile: vi.fn().mockResolvedValue(""),
  digest: vi.fn().mockResolvedValue(new ArrayBuffer(32)),
}));

vi.mock("@tauri-apps/plugin-fs", () => ({
  writeFile: mocks.writeFile,
  readFile: mocks.readFile,
  mkdir: mocks.mkdir,
  exists: mocks.exists,
  readDir: mocks.readDir,
  remove: mocks.remove,
  readTextFile: mocks.readTextFile,
}));

// Mock global crypto.subtle.digest (not an import — it's a global)
Object.defineProperty(globalThis, "crypto", {
  value: {
    subtle: {
      digest: mocks.digest,
    },
  },
  writable: true,
});

import {
  detectImageFormat,
  extToMime,
  extractImageRefs,
  sha256,
  saveImage,
  garbageCollectImages,
} from "./imageStorage";

// ─────────────────────────────────────────────────────────────────────────────
// detectImageFormat
// ─────────────────────────────────────────────────────────────────────────────

describe("detectImageFormat", () => {
  it("detects PNG from magic bytes", () => {
    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
    ]);
    const result = detectImageFormat(pngBytes);
    expect(result.ext).toBe("png");
    expect(result.mime).toBe("image/png");
  });

  it("detects JPEG from magic bytes", () => {
    const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const result = detectImageFormat(jpegBytes);
    expect(result.ext).toBe("jpg");
    expect(result.mime).toBe("image/jpeg");
  });

  it("detects GIF from magic bytes", () => {
    const gifBytes = new Uint8Array([
      0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00,
    ]);
    const result = detectImageFormat(gifBytes);
    expect(result.ext).toBe("gif");
    expect(result.mime).toBe("image/gif");
  });

  it("detects WebP from magic bytes", () => {
    const webpBytes = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00,
      0x57, 0x45, 0x42, 0x50,
    ]);
    const result = detectImageFormat(webpBytes);
    expect(result.ext).toBe("webp");
    expect(result.mime).toBe("image/webp");
  });

  it("detects BMP from magic bytes", () => {
    const bmpBytes = new Uint8Array([0x42, 0x4d, 0x00, 0x00]);
    const result = detectImageFormat(bmpBytes);
    expect(result.ext).toBe("bmp");
    expect(result.mime).toBe("image/bmp");
  });

  it("detects SVG from text content", () => {
    const svgBytes = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"></svg>',
    );
    const result = detectImageFormat(svgBytes);
    expect(result.ext).toBe("svg");
    expect(result.mime).toBe("image/svg+xml");
  });

  it("detects SVG with XML declaration", () => {
    const svgBytes = new TextEncoder().encode(
      '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    );
    const result = detectImageFormat(svgBytes);
    expect(result.ext).toBe("svg");
    expect(result.mime).toBe("image/svg+xml");
  });

  it("falls back to PNG for unknown formats", () => {
    const unknownBytes = new Uint8Array([0x00, 0x01, 0x02, 0x03]);
    const result = detectImageFormat(unknownBytes);
    expect(result.ext).toBe("png");
    expect(result.mime).toBe("image/png");
  });

  it("handles very short byte arrays", () => {
    const shortBytes = new Uint8Array([0x00]);
    const result = detectImageFormat(shortBytes);
    expect(result.ext).toBe("png");
    expect(result.mime).toBe("image/png");
  });

  it("handles empty byte arrays", () => {
    const emptyBytes = new Uint8Array(0);
    const result = detectImageFormat(emptyBytes);
    expect(result.ext).toBe("png");
    expect(result.mime).toBe("image/png");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// extToMime
// ─────────────────────────────────────────────────────────────────────────────

describe("extToMime", () => {
  it("converts known extensions", () => {
    expect(extToMime("png")).toBe("image/png");
    expect(extToMime("jpg")).toBe("image/jpeg");
    expect(extToMime("jpeg")).toBe("image/jpeg");
    expect(extToMime("gif")).toBe("image/gif");
    expect(extToMime("webp")).toBe("image/webp");
    expect(extToMime("bmp")).toBe("image/bmp");
    expect(extToMime("svg")).toBe("image/svg+xml");
  });

  it("handles case-insensitive extensions", () => {
    expect(extToMime("PNG")).toBe("image/png");
    expect(extToMime("JPG")).toBe("image/jpeg");
    expect(extToMime("WebP")).toBe("image/webp");
  });

  it("falls back to image/png for unknown extensions", () => {
    expect(extToMime("xyz")).toBe("image/png");
    expect(extToMime("")).toBe("image/png");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// sha256
// ─────────────────────────────────────────────────────────────────────────────

describe("sha256", () => {
  beforeEach(() => {
    mocks.digest.mockClear();
  });

  it("calls crypto.subtle.digest with SHA-256 algorithm", async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    await sha256(bytes);
    expect(mocks.digest).toHaveBeenCalledWith("SHA-256", bytes);
  });

  it("returns a hex string", async () => {
    // Mock digest returning 32 bytes of known values
    const mockResult = new Uint8Array(32).fill(0xab);
    mocks.digest.mockResolvedValue(mockResult.buffer);

    const bytes = new Uint8Array([1, 2, 3]);
    const hash = await sha256(bytes);

    // Each byte 0xab = "ab" in hex, 32 bytes = 64 chars
    expect(hash).toBe("ab".repeat(32));
    expect(hash.length).toBe(64);
  });
});

// Mock createImageBitmap so optimizeImage can run deterministically in Node.
Object.defineProperty(globalThis, "createImageBitmap", {
  value: vi.fn().mockResolvedValue({
    width: 100,
    height: 100,
    close: vi.fn(),
  }),
  writable: true,
  configurable: true,
});

// ─────────────────────────────────────────────────────────────────────────────
// saveImage
// ─────────────────────────────────────────────────────────────────────────────

describe("saveImage", () => {
  beforeEach(() => {
    mocks.writeFile.mockClear();
    mocks.mkdir.mockClear();
    mocks.exists.mockClear();
    mocks.digest.mockClear();
  });

  it("stores an image using a hash-based filename", async () => {
    // Deterministic 32-byte digest => 64 zeroes hex
    mocks.digest.mockResolvedValueOnce(new Uint8Array(32).buffer);
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    const result = await saveImage(pngBytes, "/docs/mydoc");

    expect(result.relativePath).toMatch(/^assets\/[0-9a-f]{64}\.png$/);
    expect(result.filename).toMatch(/^[0-9a-f]{64}\.png$/);
    expect(mocks.mkdir).toHaveBeenCalledWith("/docs/mydoc/assets", { recursive: true });
    expect(mocks.writeFile).toHaveBeenCalledTimes(1);
  });

  it("does not write a duplicate file when the same image is saved twice", async () => {
    mocks.digest.mockResolvedValue(new Uint8Array(32).buffer);
    mocks.exists.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    const first = await saveImage(pngBytes, "/docs/mydoc");
    const second = await saveImage(pngBytes, "/docs/mydoc");

    expect(first.relativePath).toBe(second.relativePath);
    expect(first.filename).toBe(second.filename);
    expect(mocks.writeFile).toHaveBeenCalledTimes(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// garbageCollectImages
// ─────────────────────────────────────────────────────────────────────────────

describe("garbageCollectImages", () => {
  beforeEach(() => {
    mocks.readDir.mockClear();
    mocks.remove.mockClear();
    mocks.readTextFile.mockClear();
  });

  it("deletes unreferenced images and keeps referenced ones", async () => {
    mocks.readDir.mockResolvedValueOnce([
      { name: "used.png", isFile: true, isDirectory: false, isSymlink: false },
      { name: "orphan.png", isFile: true, isDirectory: false, isSymlink: false },
    ] as any);
    mocks.readDir.mockResolvedValueOnce([
      { name: "mydoc.md", isFile: true, isDirectory: false, isSymlink: false },
    ] as any);
    mocks.readTextFile.mockResolvedValue("![A](assets/used.png)");

    const result = await garbageCollectImages("/docs/mydoc");

    expect(result.deleted).toEqual(["orphan.png"]);
    expect(result.kept).toEqual(["used.png"]);
    expect(mocks.remove).toHaveBeenCalledWith("/docs/mydoc/assets/orphan.png");
  });

  it("skips cleanup when the assets directory does not exist", async () => {
    mocks.readDir.mockRejectedValueOnce(new Error("not found"));

    const result = await garbageCollectImages("/docs/mydoc");

    expect(result.skipped).toBe(true);
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("scans .yml and .yaml documents when cleaning up images", async () => {
    mocks.readDir.mockResolvedValueOnce([
      { name: "used.png", isFile: true, isDirectory: false, isSymlink: false },
      { name: "orphan.png", isFile: true, isDirectory: false, isSymlink: false },
    ] as any);
    mocks.readDir.mockResolvedValueOnce([
      { name: "config.yml", isFile: true, isDirectory: false, isSymlink: false },
      { name: "schema.yaml", isFile: true, isDirectory: false, isSymlink: false },
    ] as any);
    mocks.readTextFile.mockResolvedValue(
      'description: "![Screenshot](assets/used.png)"\n' +
      "logo: assets/logo.png\n",
    );

    const result = await garbageCollectImages("/docs/mydoc");

    expect(result.deleted).toEqual(["orphan.png"]);
    expect(result.kept).toEqual(["used.png"]);
    expect(mocks.remove).toHaveBeenCalledWith("/docs/mydoc/assets/orphan.png");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// extractImageRefs
// ─────────────────────────────────────────────────────────────────────────────

describe("extractImageRefs", () => {
  it("extracts markdown image references", () => {
    const content = "![Screenshot](assets/a3f5b2c8d1e9.png)\n\nSome text.";
    const refs = extractImageRefs(content);
    expect(refs).toEqual(["assets/a3f5b2c8d1e9.png"]);
  });

  it("extracts HTML img tag references", () => {
    const content =
      '<img src="assets/b9e8d7c6a5b4.png" width="600" height="400" />';
    const refs = extractImageRefs(content);
    expect(refs).toEqual(["assets/b9e8d7c6a5b4.png"]);
  });

  it("extracts both markdown and HTML references", () => {
    const content =
      '![Alt](assets/a3f5b2c8.png)\n\n<img src="assets/b9e8d7c6.png" width="100" />';
    const refs = extractImageRefs(content);
    expect(refs).toHaveLength(2);
    expect(refs).toContain("assets/a3f5b2c8.png");
    expect(refs).toContain("assets/b9e8d7c6.png");
  });

  it("deduplicates references", () => {
    const content =
      "![A](assets/same.png)\n\n![B](assets/same.png)\n\n<img src=\"assets/same.png\" />";
    const refs = extractImageRefs(content);
    expect(refs).toEqual(["assets/same.png"]);
  });

  it("returns empty array when no images", () => {
    const content = "# Hello\n\nThis is text only.";
    const refs = extractImageRefs(content);
    expect(refs).toEqual([]);
  });

  it("returns empty array for empty content", () => {
    const refs = extractImageRefs("");
    expect(refs).toEqual([]);
  });

  it("handles images with special characters in alt text", () => {
    const content = '![Screenshot "test"](assets/hash.png)';
    const refs = extractImageRefs(content);
    expect(refs).toEqual(["assets/hash.png"]);
  });

  it("ignores non-assets paths", () => {
    const content = "![Remote](https://example.com/image.png)";
    const refs = extractImageRefs(content);
    expect(refs).toEqual([]);
  });

  it("handles multiple images on the same line", () => {
    const content =
      "![A](assets/a.png) and ![B](assets/b.png) in the same line";
    const refs = extractImageRefs(content);
    expect(refs).toHaveLength(2);
    expect(refs).toContain("assets/a.png");
    expect(refs).toContain("assets/b.png");
  });
});