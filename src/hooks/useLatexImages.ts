import { useEffect, useMemo, useRef, useState } from "react";
import { readFile } from "@tauri-apps/plugin-fs";
import {
  buildImageCandidatePaths,
  extractGraphicsPaths,
  extractIncludeGraphicsPaths,
  isDirectImageUrl,
  type ResolvedLatexImage,
} from "../lib/latexImages";

const EMPTY_IMAGES: ReadonlyMap<string, ResolvedLatexImage> = new Map();

/**
 * Resolve local and remote `\includegraphics` paths in a `.tex` document to
 * browser-renderable `blob:` URLs via `@tauri-apps/plugin-fs`.
 *
 * Mirrors `useLatexBib` and cleans up created `blob:` URLs on unmount or when
 * the document directory changes.
 */
export function useLatexImages(
  content: string,
  fileDir: string | null,
  enabled: boolean,
): ReadonlyMap<string, ResolvedLatexImage> {
  const graphicsPaths = useMemo(() => {
    if (!enabled) return [] as string[];
    return extractGraphicsPaths(content);
  }, [content, enabled]);

  const rawPaths = useMemo(() => {
    if (!enabled) return [] as string[];
    return extractIncludeGraphicsPaths(content);
  }, [content, enabled]);

  const graphicsKey = graphicsPaths.join("|");
  const rawPathsKey = rawPaths.join("|");

  const blobCacheRef = useRef<Map<string, ResolvedLatexImage>>(new Map());
  const prevDirRef = useRef<string | null>(fileDir);
  const [resolved, setResolved] =
    useState<ReadonlyMap<string, ResolvedLatexImage>>(EMPTY_IMAGES);

  // Revoke cached blob URLs when switching directories
  useEffect(() => {
    if (prevDirRef.current !== fileDir) {
      for (const entry of blobCacheRef.current.values()) {
        if (entry.url.startsWith("blob:")) {
          URL.revokeObjectURL(entry.url);
        }
      }
      blobCacheRef.current.clear();
      prevDirRef.current = fileDir;
    }
  }, [fileDir]);

  // Revoke all blob URLs on unmount
  useEffect(() => {
    const cache = blobCacheRef.current;
    return () => {
      for (const entry of cache.values()) {
        if (entry.url.startsWith("blob:")) {
          URL.revokeObjectURL(entry.url);
        }
      }
      cache.clear();
    };
  }, []);

  useEffect(() => {
    if (!enabled || rawPaths.length === 0) {
      setResolved(EMPTY_IMAGES);
      return;
    }

    let cancelled = false;
    const loadAll = async () => {
      const next = new Map<string, ResolvedLatexImage>();

      for (const rawPath of rawPaths) {
        if (isDirectImageUrl(rawPath)) {
          next.set(rawPath, {
            url: rawPath.trim(),
            kind: rawPath.trim().toLowerCase().endsWith(".pdf") ? "pdf" : "image",
            resolvedPath: rawPath.trim(),
          });
          continue;
        }

        if (!fileDir) continue;

        const candidates = buildImageCandidatePaths(rawPath, fileDir, graphicsPaths);
        for (const candidate of candidates) {
          const cached = blobCacheRef.current.get(candidate.fullPath);
          if (cached) {
            next.set(rawPath, cached);
            break;
          }
          try {
            const bytes = await readFile(candidate.fullPath);
            if (cancelled) return;
            // Ignore empty 0-byte reads (e.g. default Playwright fs mock).
            if (!bytes || bytes.byteLength === 0) continue;
            const blob = new Blob([bytes], { type: candidate.mime });
            const url = URL.createObjectURL(blob);
            const entry: ResolvedLatexImage = {
              url,
              kind: candidate.kind,
              resolvedPath: candidate.fullPath,
            };
            blobCacheRef.current.set(candidate.fullPath, entry);
            next.set(rawPath, entry);
            break;
          } catch {
            // Try next candidate path
          }
        }
      }

      if (!cancelled) {
        setResolved(next.size > 0 ? next : EMPTY_IMAGES);
      }
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, fileDir, graphicsKey, rawPathsKey]);

  return resolved;
}
