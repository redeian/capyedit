/**
 * Content-addressable image storage with automatic deduplication.
 *
 * Images are saved to `<docDir>/assets/<sha256>.<ext>`. Because the filename
 * is derived from the file content, pasting the same image 100 times writes
 * it to disk exactly once — no duplicates, no timestamps, no clutter.
 *
 * Pipeline:  bytes → detect format → optimize (resize) → hash → dedup-write
 *
 * @module
 */

import {
  writeFile,
  readFile,
  mkdir,
  readDir,
  remove,
  exists,
  readTextFile,
} from "@tauri-apps/plugin-fs";

import { SUPPORTED_TEXT_EXTENSIONS } from "./fileFormat";

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

/** Images wider than this are downscaled. */
const MAX_WIDTH = 1920;
/** Images taller than this are downscaled. */
const MAX_HEIGHT = 1080;
/** JPEG/WebP quality when re-encoded after resize (0–1). */
const QUALITY = 0.85;

/** Formats that should NOT be re-encoded via canvas (would lose animation/vectors). */
const NO_OPTIMIZE_MIMES = new Set([
  "image/gif",
  "image/svg+xml",
]);

// ─────────────────────────────────────────────────────────────────────────────
// Format detection (magic bytes — never trust filenames or MIME from clipboard)
// ─────────────────────────────────────────────────────────────────────────────

export interface ImageFormat {
  ext: string;
  mime: string;
}

/**
 * Detect image format from the first few bytes of a file.
 * Falls back to `{ ext: "png", mime: "image/png" }` if unknown.
 */
export function detectImageFormat(bytes: Uint8Array<ArrayBuffer>): ImageFormat {
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return { ext: "png", mime: "image/png" };
  }

  // JPEG: FF D8 FF
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return { ext: "jpg", mime: "image/jpeg" };
  }

  // GIF: 47 49 46 38 (GIF8)
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return { ext: "gif", mime: "image/gif" };
  }

  // WebP: RIFF .... WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ext: "webp", mime: "image/webp" };
  }

  // BMP: 42 4D
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return { ext: "bmp", mime: "image/bmp" };
  }

  // SVG (text-based: starts with <svg or <?xml ... <svg)
  if (bytes.length >= 5) {
    const head = new TextDecoder().decode(
      bytes.slice(0, Math.min(bytes.length, 512)),
    );
    if (head.trimStart().startsWith("<svg") || head.includes("<svg")) {
      return { ext: "svg", mime: "image/svg+xml" };
    }
  }

  return { ext: "png", mime: "image/png" };
}

/** Convert a file extension to a MIME type. */
export function extToMime(ext: string): string {
  const map: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    bmp: "image/bmp",
    svg: "image/svg+xml",
  };
  return map[ext.toLowerCase()] || "image/png";
}

// ─────────────────────────────────────────────────────────────────────────────
// Hashing
// ─────────────────────────────────────────────────────────────────────────────

/** Compute the SHA-256 hex digest of a byte array. */
export async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// ─────────────────────────────────────────────────────────────────────────────
// Optimization (resize via Canvas, preserving original format)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Downscale an image if it exceeds MAX_WIDTH × MAX_HEIGHT.
 * Uses the Canvas API. The output format matches the input format —
 * no format conversion (PNG stays PNG, JPEG stays JPEG, etc.).
 *
 * GIFs and SVGs are returned unchanged (canvas would destroy animation/vectors).
 * If anything goes wrong, the original bytes are returned as a fallback.
 */
export async function optimizeImage(
  bytes: Uint8Array<ArrayBuffer>,
  mime: string,
): Promise<Uint8Array<ArrayBuffer>> {
  // Skip formats that canvas would damage
  if (NO_OPTIMIZE_MIMES.has(mime)) {
    return bytes;
  }

  try {
    const blob = new Blob([bytes], { type: mime });
    const bitmap = await createImageBitmap(blob);

    // Already small enough — no resize needed
    if (bitmap.width <= MAX_WIDTH && bitmap.height <= MAX_HEIGHT) {
      bitmap.close();
      return bytes;
    }

    // Calculate scaled dimensions (preserve aspect ratio)
    const scale = Math.min(
      MAX_WIDTH / bitmap.width,
      MAX_HEIGHT / bitmap.height,
      1,
    );
    const targetWidth = Math.round(bitmap.width * scale);
    const targetHeight = Math.round(bitmap.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return bytes;
    }

    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    bitmap.close();

    // Convert back to the same format
    const optimizedBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Canvas toBlob returned null"))),
        mime,
        QUALITY,
      );
    });

    return new Uint8Array(await optimizedBlob.arrayBuffer());
  } catch {
    // If optimization fails for any reason, use the original
    return bytes;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Core: saveImage (content-addressable, dedup)
// ─────────────────────────────────────────────────────────────────────────────

export interface SaveImageResult {
  /** Relative path from the document directory, e.g. `assets/a3f5b2c8....png` */
  relativePath: string;
  /** Filename only, e.g. `a3f5b2c8....png` */
  filename: string;
  /** SHA-256 hex hash of the stored bytes. */
  hash: string;
  /** Absolute path on disk. */
  fullPath: string;
}

/**
 * Save an image using content-addressable storage.
 *
 * 1. Detect the real format from magic bytes (ignores clipboard MIME).
 * 2. Optimize (downscale) if the image is too large.
 * 3. SHA-256 hash the optimized bytes.
 * 4. Write to `<docDir>/assets/<hash>.<ext>` — but only if the file
 *    doesn't already exist (automatic deduplication).
 *
 * Pasting the same image N times results in a single file on disk.
 */
export async function saveImage(
  bytes: Uint8Array<ArrayBuffer>,
  docDir: string,
): Promise<SaveImageResult> {
  // 1. Detect format
  const { mime } = detectImageFormat(bytes);

  // 2. Optimize (resize if needed, same format)
  const optimized = await optimizeImage(bytes, mime);

  // 3. Re-detect format after optimization (canvas preserves the format,
  //    but the bytes are different so the hash must be of the final bytes)
  const finalFormat = detectImageFormat(optimized);
  const finalExt = finalFormat.ext;

  // 4. Hash
  const hash = await sha256(optimized);
  const filename = `${hash}.${finalExt}`;
  const assetsDir = `${docDir}/assets`;
  const fullPath = `${assetsDir}/${filename}`;
  const relativePath = `assets/${filename}`;

  // 5. Ensure assets directory exists
  try {
    await mkdir(assetsDir, { recursive: true });
  } catch {
    // Directory may already exist — that's fine
  }

  // 6. Dedup: only write if the file doesn't already exist
  const fileExists = await exists(fullPath);
  if (!fileExists) {
    await writeFile(fullPath, optimized);
  }

  return { relativePath, filename, hash, fullPath };
}

// ─────────────────────────────────────────────────────────────────────────────
// Default display size
// ─────────────────────────────────────────────────────────────────────────────

/** Default width (in pixels) for newly inserted images. */
export const DEFAULT_IMAGE_WIDTH = 300;

/**
 * Get the natural dimensions of an image from a blob URL or any URL.
 * Returns { width: 0, height: 0 } if the image can't be loaded.
 */
export function getImageDimensions(
  src: string,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () =>
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = src;
  });
}

/**
 * Calculate the default display dimensions for an image.
 * Targets `DEFAULT_IMAGE_WIDTH` but never upscales — if the image is
 * smaller than 300px wide, its natural size is used.
 * Returns null if natural dimensions are unavailable (let the browser decide).
 */
export function calculateDefaultDimensions(
  naturalWidth: number,
  naturalHeight: number,
  targetWidth: number = DEFAULT_IMAGE_WIDTH,
): { width: number; height: number } | null {
  if (naturalWidth === 0 || naturalHeight === 0) return null;
  const width = Math.min(targetWidth, naturalWidth);
  const height = Math.round(width * (naturalHeight / naturalWidth));
  return { width, height };
}

// ─────────────────────────────────────────────────────────────────────────────
// Read image → blob URL (for display in the editor)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Read an image file from disk and return a blob URL for display.
 * The caller is responsible for caching and revoking the URL.
 */
export async function imageFileToBlobUrl(fullPath: string): Promise<string> {
  const data = await readFile(fullPath);
  const ext = fullPath.split(".").pop() || "png";
  const mime = extToMime(ext);
  const blob = new Blob([data], { type: mime });
  return URL.createObjectURL(blob);
}

// ─────────────────────────────────────────────────────────────────────────────
// Reference extraction (for garbage collection)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Extract all image relative paths from markdown content.
 * Handles both `![alt](assets/...)` and `<img src="assets/..." .../>` syntax.
 */
export function extractImageRefs(content: string): string[] {
  const refs = new Set<string>();

  // Markdown image syntax: ![alt](assets/hash.png)
  const mdRegex = /!\[[^\]]*\]\((assets\/[^)]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = mdRegex.exec(content)) !== null) {
    refs.add(match[1]);
  }

  // HTML img tags: <img src="assets/hash.png" width="..." height="..." />
  const htmlRegex = /<img\s+[^>]*src="(assets\/[^"]+)"[^>]*\/?>/gi;
  while ((match = htmlRegex.exec(content)) !== null) {
    refs.add(match[1]);
  }

  return Array.from(refs);
}

// ─────────────────────────────────────────────────────────────────────────────
// Garbage collection (lazy cleanup of orphaned images)
// ─────────────────────────────────────────────────────────────────────────────

export interface GarbageCollectResult {
  deleted: string[];
  kept: string[];
  skipped: boolean;
}

/**
 * Delete image files in `<docDir>/assets/` that are not referenced by any
 * markdown file in the document directory.
 *
 * Scans ALL supported text files (markdown, code, and data extensions) in the
 * directory
 * (not just the current document) so that images shared between documents
 * are not accidentally deleted.
 *
 * This is designed to be called after a save — it's non-blocking and
 * best-effort. If it fails, orphaned files simply stay on disk (no data loss).
 */
export async function garbageCollectImages(
  docDir: string,
): Promise<GarbageCollectResult> {
  const assetsDir = `${docDir}/assets`;

  // 1. List all files in the assets directory
  let filesOnDisk: string[] = [];
  try {
    const entries = await readDir(assetsDir);
    filesOnDisk = entries.filter((e) => e.isFile).map((e) => e.name);
  } catch {
    // Directory doesn't exist — nothing to clean
    return { deleted: [], kept: [], skipped: true };
  }

  if (filesOnDisk.length === 0) {
    return { deleted: [], kept: [], skipped: true };
  }

  // 2. Collect referenced image filenames from ALL text files in the doc directory
  const referencedHashes = new Set<string>();

  let dirEntries: { name: string; isFile: boolean }[] = [];
  try {
    dirEntries = await readDir(docDir);
  } catch {
    // Can't read the directory — skip GC to be safe
    return { deleted: [], kept: filesOnDisk, skipped: true };
  }

  const textExts = SUPPORTED_TEXT_EXTENSIONS;
  const textFiles = dirEntries.filter(
    (e) => {
      if (!e.isFile) return false;
      const ext = e.name.split(".").pop()?.toLowerCase();
      return ext ? textExts.includes(ext) : false;
    },
  );

  // Read each text file and extract image references
  for (const file of textFiles) {
    try {
      const content = await readTextFile(`${docDir}/${file.name}`);
      const refs = extractImageRefs(content);
      for (const ref of refs) {
        // ref is like "assets/a3f5b2c8....png" — extract the filename
        const filename = ref.replace(/^assets\//, "");
        referencedHashes.add(filename);
      }
    } catch {
      // Skip files that can't be read
    }
  }

  // 3. Delete unreferenced files
  const deleted: string[] = [];
  const kept: string[] = [];

  for (const file of filesOnDisk) {
    if (referencedHashes.has(file)) {
      kept.push(file);
    } else {
      try {
        await remove(`${assetsDir}/${file}`);
        deleted.push(file);
      } catch {
        // Couldn't delete — keep it in the kept list
        kept.push(file);
      }
    }
  }

  return { deleted, kept, skipped: false };
}