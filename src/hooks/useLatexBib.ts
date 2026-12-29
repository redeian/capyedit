import { useEffect, useMemo, useState } from "react";
import { readTextFile } from "@tauri-apps/plugin-fs";
import {
  extractBibFilenames,
  parseBibtex,
  parseInlineBibitems,
  type BibEntry,
} from "../lib/latexCitations";

const EMPTY_BIB: ReadonlyMap<string, BibEntry> = new Map();

function joinBibPath(dir: string, filename: string): string {
  if (filename.startsWith("/") || /^[A-Za-z]:[\\/]/.test(filename)) {
    return filename;
  }
  const cleanDir = dir.replace(/\/+$/, "");
  const cleanFile = filename.replace(/^\.\//, "");
  return `${cleanDir}/${cleanFile}`;
}

/**
 * Load and merge bibliography entries for a `.tex` document from both inline
 * `\bibitem` definitions and sibling `.bib` files referenced via
 * `\bibliography{}` / `\addbibresource{}`.
 *
 * Gracefully returns inline entries only in browser/Playwright environments
 * or when referenced `.bib` files do not exist.
 */
export function useLatexBib(
  content: string,
  fileDir: string | null,
  enabled: boolean,
): ReadonlyMap<string, BibEntry> {
  const inlineEntries = useMemo(() => {
    if (!enabled) return EMPTY_BIB;
    return parseInlineBibitems(content);
  }, [content, enabled]);

  const bibFiles = useMemo(() => {
    if (!enabled) return [] as string[];
    return extractBibFilenames(content);
  }, [content, enabled]);

  const bibFilesKey = bibFiles.join("|");
  const [externalEntries, setExternalEntries] =
    useState<ReadonlyMap<string, BibEntry>>(EMPTY_BIB);

  useEffect(() => {
    if (!enabled || !fileDir || bibFiles.length === 0) {
      setExternalEntries(EMPTY_BIB);
      return;
    }

    let cancelled = false;
    const loadAll = async () => {
      const merged = new Map<string, BibEntry>();
      for (const file of bibFiles) {
        try {
          const fullPath = joinBibPath(fileDir, file);
          const bibText = await readTextFile(fullPath);
          if (cancelled) return;
          const parsed = parseBibtex(bibText);
          for (const [k, v] of parsed) {
            merged.set(k, v);
          }
        } catch {
          // Ignore missing .bib files or browser mock environments
        }
      }
      if (!cancelled) {
        setExternalEntries(merged.size > 0 ? merged : EMPTY_BIB);
      }
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, fileDir, bibFilesKey]);

  return useMemo(() => {
    if (!enabled) return EMPTY_BIB;
    if (externalEntries.size === 0) return inlineEntries;
    if (inlineEntries.size === 0) return externalEntries;
    const merged = new Map<string, BibEntry>(externalEntries);
    for (const [k, v] of inlineEntries) {
      merged.set(k, v);
    }
    return merged;
  }, [enabled, externalEntries, inlineEntries]);
}
