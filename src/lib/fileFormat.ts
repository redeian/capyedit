/**
 * File-format detection for CapyEdit.
 *
 * CapyEdit renders Markdown-family files with a rich WYSIWYG editor (headings,
 * lists, bold, tables). Code/data files (YAML, JSON, TOML, shell, source, ...)
 * have no meaningful rich-text rendering, so they are shown in a syntax-
 * highlighted source view instead — and crucially are NOT run through the
 * Markdown parser (which would mangle them: `# comment` → heading, `- x` →
 * list, `**` → bold).
 */

export type DocFormat = "markdown" | "code";

/** Files that get the rich WYSIWYG markdown editor. */
export const MARKDOWN_EXTENSIONS = ["md", "markdown", "typ"];

/** LaTeX manuscript files that get the dedicated LaTeX prose & Track Changes studio. */
export const LATEX_EXTENSIONS = ["tex", "latex"];

/** Code/data files opened and rendered as syntax-highlighted source. */
export const CODE_DATA_EXTENSIONS = [
  // LaTeX / TeX ecosystem
  "tex",
  "latex",
  "bib",
  "sty",
  "cls",
  // Config / data
  "yml",
  "yaml",
  "json",
  "jsonc",
  "toml",
  "ini",
  "cfg",
  "conf",
  "env",
  "properties",
  "csv",
  "tsv",
  "xml",
  "html",
  "htm",
  "svg",
  "log",
  // Web / styles
  "css",
  "scss",
  "less",
  // Scripting
  "sh",
  "bash",
  "zsh",
  "js",
  "mjs",
  "cjs",
  "jsx",
  "ts",
  "tsx",
  "rb",
  "php",
  "pl",
  "py",
  "python",
  // Systems
  "go",
  "rs",
  "java",
  "c",
  "h",
  "cpp",
  "cc",
  "cxx",
  "hpp",
  "cs",
  "swift",
  "kt",
  "dart",
  "sql",
];

/** All text file extensions the app can open/save as text. */
export const SUPPORTED_TEXT_EXTENSIONS = [
  "txt",
  ...MARKDOWN_EXTENSIONS,
  ...CODE_DATA_EXTENSIONS,
];

const MARKDOWN_EXTS = new Set(MARKDOWN_EXTENSIONS);
const LATEX_EXTS = new Set(LATEX_EXTENSIONS);

const CODE_LANGUAGE: Record<string, string> = {
  tex: "latex",
  latex: "latex",
  bib: "latex",
  sty: "latex",
  cls: "latex",
  yml: "yaml",
  yaml: "yaml",
  json: "json",
  jsonc: "json",
  toml: "toml",
  ini: "ini",
  cfg: "ini",
  conf: "ini",
  env: "ini",
  properties: "properties",
  xml: "xml",
  html: "xml",
  htm: "xml",
  svg: "xml",
  sh: "bash",
  bash: "bash",
  zsh: "bash",
  py: "python",
  python: "python",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "javascript",
  ts: "typescript",
  tsx: "typescript",
  rb: "ruby",
  php: "php",
  perl: "perl",
  pl: "perl",
  go: "go",
  rs: "rust",
  java: "java",
  c: "c",
  h: "c",
  cpp: "cpp",
  cc: "cpp",
  cxx: "cpp",
  hpp: "cpp",
  cs: "csharp",
  swift: "swift",
  kt: "kotlin",
  dart: "dart",
  zig: "zig",
  scss: "scss",
  less: "less",
  dockerfile: "dockerfile",
  makefile: "makefile",
  csv: "plaintext",
  tsv: "plaintext",
  log: "plaintext",
  sql: "sql",
};

/** Extensionless filenames that map to a highlight language. */
const BASENAME_LANGUAGE: Record<string, string> = {
  dockerfile: "dockerfile",
  makefile: "makefile",
  gitignore: "plaintext",
  gitattributes: "plaintext",
  ".env": "ini",
};

const extOf = (name: string): string => {
  const base = name.split("?")[0];
  const last = base.slice(base.lastIndexOf("/") + 1);
  const i = last.lastIndexOf(".");
  if (i <= 0) return "";
  return last.slice(i + 1).toLowerCase();
};

const baseOf = (name: string): string => {
  const base = name.split("?")[0];
  return base.slice(base.lastIndexOf("/") + 1).toLowerCase();
};

const SUPPORTED_RE = new RegExp(`\\.(${SUPPORTED_TEXT_EXTENSIONS.join("|")})$`, "i");

/** Strip a known text-file extension (e.g. "config.yml" → "config"). */
export function stripExtension(name: string): string {
  return name.replace(SUPPORTED_RE, "");
}

/** True when the file is a known text/code/data file CapyEdit can open. */
export function isSupportedTextFile(name: string): boolean {
  return extOf(name) !== "" && SUPPORTED_TEXT_EXTENSIONS.includes(extOf(name));
}

/** True when the file should be rendered as rich WYSIWYG markdown. */
export function isMarkdownFile(name: string): boolean {
  return MARKDOWN_EXTS.has(extOf(name));
}

/** True when the file is a LaTeX manuscript (.tex / .latex). */
export function isLatexFile(name: string): boolean {
  return LATEX_EXTS.has(extOf(name));
}

/**
 * Highlight.js language id for a code/data file, or "plaintext" when the file
 * is not markdown but has no known highlighting (e.g. an unknown extension).
 * Returns null for markdown files.
 */
export function highlightLanguage(name: string): string | null {
  const ext = extOf(name);
  if (MARKDOWN_EXTS.has(ext)) return null;
  if (CODE_LANGUAGE[ext]) return CODE_LANGUAGE[ext];
  return BASENAME_LANGUAGE[baseOf(name)] ?? "plaintext";
}

/** The document format family for a file name. */
export function docFormat(name: string): DocFormat {
  return isMarkdownFile(name) ? "markdown" : "code";
}
