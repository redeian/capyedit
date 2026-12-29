/**
 * Shared image URL manager — handles the translation between relative file
 * paths stored in markdown (e.g. `assets/a3f5b2c8....png`) and blob URLs
 * used by the editor for display.
 *
 * The blob URL cache is a module-level singleton so that all components
 * (Editor, useImagePaste, useFileDrop) share the same mapping. This ensures
 * that a blob URL created by the paste handler can be converted back to a
 * relative path when the editor fires `onUpdate`.
 *
 * @module
 */

import { readFile } from "@tauri-apps/plugin-fs";
import { extToMime } from "./imageStorage";

// ─────────────────────────────────────────────────────────────────────────────
// Blob URL cache (module-level singleton, shared across all components)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Maps **absolute file path** → blob URL.
 * Used for:
 *   - Display: read file → create blob URL → cache → return
 *   - Relativization: find absolute path by blob URL → extract relative path
 */
const blobUrlCache = new Map<string, string>();

/**
 * Reverse map: blob URL → absolute file path.
 * Automatically kept in sync with `blobUrlCache`.
 */
const blobUrlReverse = new Map<string, string>();

/**
 * Register a blob URL in the cache.
 * Called after creating a blob URL from a file (paste, drop, or load).
 */
export function registerBlobUrl(fullPath: string, blobUrl: string): void {
  blobUrlCache.set(fullPath, blobUrl);
  blobUrlReverse.set(blobUrl, fullPath);
}

/**
 * Revoke all cached blob URLs and clear the cache.
 * Called when switching documents or unmounting the editor.
 */
export function clearBlobUrlCache(): void {
  for (const url of blobUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  blobUrlCache.clear();
  blobUrlReverse.clear();
}

/**
 * Resolve a relative image path (e.g. `assets/hash.png`) to a blob URL
 * for display in the editor. Results are cached so repeated calls return
 * the same blob URL.
 */
export async function resolveImageToBlobUrl(
  relativePath: string,
  docDir: string,
): Promise<string> {
  const fullPath = `${docDir}/${relativePath}`;

  // Return cached blob URL if we already have one
  const cached = blobUrlCache.get(fullPath);
  if (cached) return cached;

  try {
    const data = await readFile(fullPath);
    const ext = relativePath.split(".").pop() || "png";
    const mime = extToMime(ext);
    const blob = new Blob([data], { type: mime });
    const url = URL.createObjectURL(blob);
    registerBlobUrl(fullPath, url);
    return url;
  } catch {
    // File doesn't exist or can't be read — return the original path as fallback
    return relativePath;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Markdown ↔ blob URL conversion
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convert all relative image paths in markdown to blob URLs for display.
 * Handles both markdown image syntax and HTML `<img>` tags.
 */
export async function resolveMarkdownImages(
  markdown: string,
  docDir: string,
): Promise<string> {
  // Collect all unique image paths to resolve
  const paths = new Set<string>();

  // Markdown: ![alt](assets/...)
  const mdRegex = /!\[([^\]]*)\]\((assets\/[^)]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = mdRegex.exec(markdown)) !== null) {
    paths.add(match[2]);
  }

  // HTML: <img src="assets/..." .../>
  const htmlRegex = /<img\s+[^>]*src="(assets\/[^"]+)"[^>]*\/?>/gi;
  while ((match = htmlRegex.exec(markdown)) !== null) {
    paths.add(match[1]);
  }

  if (paths.size === 0) return markdown;

  // Resolve all in parallel
  const resolutions = await Promise.all(
    Array.from(paths).map(async (path) => ({
      path,
      blobUrl: await resolveImageToBlobUrl(path, docDir),
    })),
  );

  // Build a lookup map
  const urlMap = new Map<string, string>();
  for (const { path, blobUrl } of resolutions) {
    urlMap.set(path, blobUrl);
  }

  // Replace in markdown — both formats
  let result = markdown;

  // Markdown images
  result = result.replace(
    /!\[([^\]]*)\]\((assets\/[^)]+)\)/g,
    (_, alt, path) => {
      const url = urlMap.get(path);
      return url ? `![${alt}](${url})` : `![${alt}](${path})`;
    },
  );

  // HTML img tags
  result = result.replace(
    /(<img\s+[^>]*src=")(assets\/[^"]+)("[^>]*\/?>)/gi,
    (_, prefix, path, suffix) => {
      const url = urlMap.get(path);
      return url ? `${prefix}${url}${suffix}` : `${prefix}${path}${suffix}`;
    },
  );

  return result;
}

/**
 * Convert all blob URLs in markdown back to relative file paths for storage.
 * Handles both markdown image syntax and HTML `<img>` tags.
 */
export function relativizeMarkdownImages(markdown: string): string {
  // Markdown images: ![alt](blob:...)
  let result = markdown.replace(
    /!\[([^\]]*)\]\((blob:[^)]+)\)/g,
    (_, alt, blobUrl) => {
      const fullPath = blobUrlReverse.get(blobUrl);
      if (fullPath) {
        const assetsIdx = fullPath.indexOf("assets/");
        if (assetsIdx !== -1) {
          return `![${alt}](${fullPath.substring(assetsIdx)})`;
        }
      }
      return `![${alt}](${blobUrl})`; // fallback — can't resolve
    },
  );

  // HTML img tags: <img src="blob:..." .../>
  result = result.replace(
    /(<img\s+[^>]*src=")(blob:[^"]+)("[^>]*\/?>)/gi,
    (_, prefix, blobUrl, suffix) => {
      const fullPath = blobUrlReverse.get(blobUrl);
      if (fullPath) {
        const assetsIdx = fullPath.indexOf("assets/");
        if (assetsIdx !== -1) {
          return `${prefix}${fullPath.substring(assetsIdx)}${suffix}`;
        }
      }
      return `${prefix}${blobUrl}${suffix}`; // fallback
    },
  );

  return result;
}