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