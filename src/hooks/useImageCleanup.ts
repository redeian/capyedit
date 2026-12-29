import { useCallback } from "react";
import { garbageCollectImages } from "../lib/imageStorage";

export interface UseImageCleanupOptions {
  filePath: string | null;
  shouldSkipGc?: () => Promise<boolean> | boolean;
  onNotify: (message: string, kind: "error" | "info") => void;
}

/**
 * Returns a handler that cleans up image assets no longer referenced by any
 * document in the current file's directory. Notifies the user with the result.
 */
export function useImageCleanup({ filePath, shouldSkipGc, onNotify }: UseImageCleanupOptions) {
  return useCallback(async () => {
    if (!filePath) {
      onNotify("Save the file first to clean up its images", "info");
      return;
    }

    if (shouldSkipGc && (await shouldSkipGc())) {
      onNotify(
        "Skipped image cleanup because another window is open in this folder",
        "info",
      );
      return;
    }

    try {
      const dir = filePath.substring(0, filePath.lastIndexOf("/"));
      const result = await garbageCollectImages(dir);
      console.log("Manual garbage collected images:", result);

      if (result.deleted.length > 0) {
        onNotify(
          `Cleaned up ${result.deleted.length} unused image${result.deleted.length === 1 ? "" : "s"}`,
          "info",
        );
      } else {
        onNotify("No unused images found", "info");
      }
    } catch (err) {
      console.error("Failed to clean up images:", err);
      onNotify(`Failed to clean up images: ${err}`, "error");
    }
  }, [filePath, shouldSkipGc, onNotify]);
}
