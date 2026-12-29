/**
 * Utilities for safe garbage collection across multiple editor windows.
 *
 * When multiple CapyEdit windows have files open in the same directory,
 * running garbage collection (which deletes unreferenced image files)
 * can destroy images that another window's unsaved content still references.
 *
 * `shouldSkipGarbageCollection` determines whether GC should be deferred
 * because another window has a file in the same directory.
 */

export const WINDOW_PATHS_STORAGE_KEY = "capyedit_open_window_paths_v1";
const STALE_WINDOW_ENTRY_MS = 24 * 60 * 60 * 1000;

interface WindowPathEntry {
  path: string | null;
  updatedAt: number;
}

function readWindowRegistry(now = Date.now()): Record<string, WindowPathEntry> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(WINDOW_PATHS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};

    const clean: Record<string, WindowPathEntry> = {};
    for (const [id, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (
        entry &&
        typeof entry === "object" &&
        "updatedAt" in entry &&
        typeof (entry as WindowPathEntry).updatedAt === "number" &&
        now - (entry as WindowPathEntry).updatedAt <= STALE_WINDOW_ENTRY_MS
      ) {
        const entryPath = (entry as WindowPathEntry).path;
        clean[id] = {
          path: typeof entryPath === "string" ? entryPath : null,
          updatedAt: (entry as WindowPathEntry).updatedAt,
        };
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function writeWindowRegistry(registry: Record<string, WindowPathEntry>): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(WINDOW_PATHS_STORAGE_KEY, JSON.stringify(registry));
  } catch {
    // ignore storage errors
  }
}

/** Record the currently open file path for a window ID and prune stale entries. */
export function registerWindowFilePath(
  windowId: string,
  filePath: string | null,
  now = Date.now(),
): void {
  const registry = readWindowRegistry(now);
  registry[windowId] = { path: filePath, updatedAt: now };
  writeWindowRegistry(registry);
}

/** Remove a closing window ID from the active window registry. */
export function unregisterWindowFilePath(windowId: string, now = Date.now()): void {
  const registry = readWindowRegistry(now);
  if (!(windowId in registry)) return;
  delete registry[windowId];
  writeWindowRegistry(registry);
}

/** Return the open file paths of all other active (non-stale) windows. */
export function getOtherWindowFilePaths(
  currentWindowId: string,
  now = Date.now(),
): (string | null)[] {
  const registry = readWindowRegistry(now);
  return Object.entries(registry)
    .filter(([id]) => id !== currentWindowId)
    .map(([, entry]) => entry.path);
}

/**
 * Extract the directory portion of a file path, handling both Unix (`/`)
 * and Windows (`\\`) separators.
 */
function getDir(filePath: string): string {
  const lastSlash = Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\"));
  if (lastSlash === -1) return "";
  return filePath.substring(0, lastSlash);
}

/**
 * Returns true if any other open window has a file in the same directory
 * as the file being saved. In that case, garbage collection should be
 * skipped to avoid deleting images referenced by the other window's
 * unsaved content.
 *
 * @param currentFilePath - The path of the file being saved
 * @param otherWindowPaths - Array of file paths from other open windows (null = unsaved/no file)
 */
export function shouldSkipGarbageCollection(
  currentFilePath: string,
  otherWindowPaths: (string | null)[],
): boolean {
  const currentDir = getDir(currentFilePath);
  if (!currentDir) return false;

  return otherWindowPaths.some(
    (p) => p !== null && getDir(p) === currentDir,
  );
}