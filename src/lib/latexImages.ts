import { readBracedArg, stripLatexComment } from "./latex";
import { extToMime } from "./imageStorage";

export interface ResolvedLatexImage {
  url: string;
  kind: "image" | "pdf";
  resolvedPath: string;
}

export interface LatexImageCandidate {
  fullPath: string;
  kind: "image" | "pdf";
  mime: string;
}

const RASTER_EXTS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "svg",
  "bmp",
  "avif",
]);

const FALLBACK_IMAGE_EXTS = ["png", "svg", "webp", "jpg", "jpeg"];

function mimeForExt(ext: string): string {
  const lower = ext.toLowerCase();
  if (lower === "pdf") return "application/pdf";
  if (lower === "avif") return "image/avif";
  return extToMime(lower);
}

/**
 * Return true if `rawPath` is already a direct browser URL (http/https/data/blob).
 */
export function isDirectImageUrl(rawPath: string): boolean {
  return /^(?:https?:|data:|blob:)/i.test(rawPath.trim());
}

/**
 * Extract search directories declared via `\graphicspath{{dir1/}{dir2/}}`,
 * ignoring commented lines.
 */
export function extractGraphicsPaths(tex: string): string[] {
  if (!tex) return [];
  const uncommented = tex
    .split(/\r?\n/)
    .map((line) => stripLatexComment(line))
    .join("\n");

  const dirs: string[] = [];
  const re = /\\graphicspath\s*/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(uncommented)) !== null) {
    const outer = readBracedArg(uncommented, match.index + match[0].length);
    if (!outer) continue;
    let cursor = 0;
    while (cursor < outer.content.length) {
      const ch = outer.content[cursor];
      if (ch === "{") {
        const inner = readBracedArg(outer.content, cursor);
        if (!inner) break;
        const cleaned = inner.content.trim();
        if (cleaned && !dirs.includes(cleaned)) {
          dirs.push(cleaned);
        }
        cursor = inner.endIndex;
      } else {
        cursor += 1;
      }
    }
  }
  return dirs;
}

/**
 * Extract unique image paths referenced by `\includegraphics[...]{path}`,
 * ignoring `%` comments.
 */
export function extractIncludeGraphicsPaths(tex: string): string[] {
  if (!tex) return [];
  const uncommented = tex
    .split(/\r?\n/)
    .map((line) => stripLatexComment(line))
    .join("\n");

  const paths: string[] = [];
  const seen = new Set<string>();
  const re = /\\includegraphics\*?(?:\[[^\]]*\])?\s*/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(uncommented)) !== null) {
    const arg = readBracedArg(uncommented, match.index + match[0].length);
    if (!arg) continue;
    const rawPath = arg.content.trim();
    if (!rawPath || seen.has(rawPath)) continue;
    seen.add(rawPath);
    paths.push(rawPath);
  }
  return paths;
}

function joinPath(base: string, rel: string): string {
  const cleanBase = base.replace(/\/+$/, "");
  const cleanRel = rel.replace(/^\.\//, "").replace(/^\/+/, "");
  return `${cleanBase}/${cleanRel}`;
}

function isAbsolutePath(p: string): boolean {
  return p.startsWith("/") || /^[A-Za-z]:[\\/]/.test(p);
}

/**
 * Build ordered local filesystem candidate paths for a `\includegraphics` path.
 * For `.pdf` figures, sibling raster/SVG exports (`.png`, `.svg`, `.webp`,
 * `.jpg`, `.jpeg`) are tried FIRST so figures render crisply inline as `<img>`
 * before falling back to the `.pdf` itself.
 */
export function buildImageCandidatePaths(
  rawPath: string,
  fileDir: string,
  graphicsPaths: readonly string[] = [],
): LatexImageCandidate[] {
  const trimmed = rawPath.trim();
  if (!trimmed || isDirectImageUrl(trimmed)) return [];

  const roots: string[] = isAbsolutePath(trimmed)
    ? [""]
    : [
        fileDir,
        ...graphicsPaths
          .map((g) => (isAbsolutePath(g) ? g : joinPath(fileDir, g)))
          .filter((g) => g.length > 0),
      ];

  const lastSlash = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  const lastDot = trimmed.lastIndexOf(".");
  const hasExt = lastDot > lastSlash && lastDot < trimmed.length - 1;
  const ext = hasExt ? trimmed.slice(lastDot + 1).toLowerCase() : "";
  const stem = hasExt ? trimmed.slice(0, lastDot) : trimmed;

  const candidates: LatexImageCandidate[] = [];
  const seen = new Set<string>();
  const pushCandidate = (root: string, relPath: string, kind: "image" | "pdf", mime: string) => {
    const fullPath = root ? joinPath(root, relPath) : relPath;
    if (seen.has(fullPath)) return;
    seen.add(fullPath);
    candidates.push({ fullPath, kind, mime });
  };

  for (const root of roots) {
    if (ext === "pdf") {
      for (const fallbackExt of FALLBACK_IMAGE_EXTS) {
        pushCandidate(root, `${stem}.${fallbackExt}`, "image", mimeForExt(fallbackExt));
      }
      pushCandidate(root, trimmed, "pdf", "application/pdf");
    } else if (hasExt && RASTER_EXTS.has(ext)) {
      pushCandidate(root, trimmed, "image", mimeForExt(ext));
    } else if (!hasExt) {
      for (const fallbackExt of [...FALLBACK_IMAGE_EXTS, "gif"]) {
        pushCandidate(root, `${trimmed}.${fallbackExt}`, "image", mimeForExt(fallbackExt));
      }
      pushCandidate(root, `${trimmed}.pdf`, "pdf", "application/pdf");
    } else {
      pushCandidate(root, trimmed, "image", mimeForExt(ext));
    }
  }

  return candidates;
}
