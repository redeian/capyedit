import { homeDir, join } from "@tauri-apps/api/path";
import {
  copyFile as tauriCopyFile,
  exists as tauriExists,
  mkdir as tauriMkdir,
  readDir as tauriReadDir,
  readTextFile as tauriReadTextFile,
  remove as tauriRemove,
  rename as tauriRename,
  stat as tauriStat,
  writeTextFile as tauriWriteTextFile,
} from "@tauri-apps/plugin-fs";
import {
  DEFAULT_PROFILE_TINT,
  normalizeTint,
  type ProfileTint,
} from "./diaTint";

export interface WorkspaceNote {
  path: string;
  name: string;
  title: string;
  projectName: string;
  updatedAt: number;
}

export interface WorkspaceProject {
  name: string;
  path: string;
  notes: WorkspaceNote[];
}

export interface WorkspaceProfile {
  id: string;
  name: string;
  emoji: string;
  tint: ProfileTint;
  projectNames: string[];
}

export const TRASH_FOLDER_NAME = "Trash";

export interface TrashedNoteMeta {
  trashName: string;
  originalName: string;
  originalProjectName: string;
  deletedAt: number;
}

export interface TrashedNote {
  path: string;
  trashName: string;
  name: string;
  title: string;
  originalProjectName: string;
  deletedAt: number;
}

export interface RestoreNoteResult {
  note: WorkspaceNote;
  createdProject: boolean;
  trashPath: string;
}

export interface WorkspaceMetadata {
  version: 1;
  activeProfileId: string;
  activeProjectName: string;
  collapsedProjects: string[];
  profiles: WorkspaceProfile[];
  trashedNotes?: TrashedNoteMeta[];
}

export interface WorkspaceSnapshot {
  homePath: string;
  metadata: WorkspaceMetadata;
  projects: WorkspaceProject[];
  trashedNotes: TrashedNote[];
}

export interface MoveNoteResult {
  oldPath: string;
  newPath: string;
  newName: string;
  sourceProject: string;
  targetProject: string;
}

export interface RenameProjectResult {
  oldName: string;
  newName: string;
  oldPath: string;
  newPath: string;
}

export interface RenameNoteResult {
  oldPath: string;
  newPath: string;
  newName: string;
  title: string;
}

export interface CreatedNoteResult {
  path: string;
  name: string;
  title: string;
  projectName: string;
  content: string;
  updatedAt: number;
}

export interface FsDirEntry {
  name: string;
  isDirectory: boolean;
  isFile: boolean;
  isSymlink?: boolean;
}

export interface FsFileStat {
  isFile: boolean;
  isDirectory: boolean;
  mtimeMs: number | null;
}

export interface FsDriver {
  exists(path: string): Promise<boolean>;
  mkdir(path: string, options?: { recursive?: boolean }): Promise<void>;
  readDir(path: string): Promise<FsDirEntry[]>;
  readTextFile(path: string): Promise<string>;
  writeTextFile(path: string, content: string): Promise<void>;
  rename(oldPath: string, newPath: string): Promise<void>;
  remove(path: string, options?: { recursive?: boolean }): Promise<void>;
  copyFile(fromPath: string, toPath: string): Promise<void>;
  stat(path: string): Promise<FsFileStat>;
}

export const METADATA_FILENAME = ".capyedit.json";
export const DEFAULT_PROJECT_NAME = "General";
export const DEFAULT_WELCOME_FILENAME = "Welcome.md";
export const DEFAULT_VIRTUAL_FS_STORAGE_KEY = "capyedit-virtual-fs-v1";

export const WELCOME_CONTENT = `# Welcome to CapyEdit

Your notes live as clean, portable Markdown files inside **CapyEditHome** — organized by project folders on your Mac.

## Quick Tips

- **Projects & Notes**: Create project folders in the sidebar and click **+** (or press **Cmd+N**) to start writing right away.
- **Drag & Drop**: Drag any note onto another project folder in the sidebar to reorganize it (referenced images move with it automatically).
- **Theme Dial**: Click the glowing color orb at the bottom of the sidebar to give each Profile its own Dia tint mood.
`;

const NOTE_EXT_PATTERN = /\.(md|markdown|txt)$/i;
const DEFAULT_PROFILE_ID = "personal";
const DEFAULT_PROFILE_NAME = "Personal";
const DEFAULT_PROFILE_EMOJI = "🌿";

// Fallback in-memory storage when window.localStorage is unavailable
const fallbackMemoryStorage = new Map<string, string>();

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function normalizeSlashes(rawPath: string): string {
  return rawPath.replace(/\\/g, "/");
}

function resolveLexicalPath(rawPath: string): string {
  const slashed = normalizeSlashes(rawPath).trim();
  if (!slashed) return "";

  const driveMatch = /^([a-zA-Z]:)(\/.*)?$/.exec(slashed);
  let prefix = "";
  let rest = slashed;

  if (driveMatch) {
    prefix = `${driveMatch[1]}/`;
    rest = driveMatch[2] ?? "";
  } else if (slashed.startsWith("/")) {
    prefix = "/";
    rest = slashed.slice(1);
  }

  const stack: string[] = [];
  for (const segment of rest.split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") {
      if (stack.length > 0 && stack[stack.length - 1] !== "..") {
        stack.pop();
      } else if (!prefix) {
        stack.push("..");
      }
      continue;
    }
    stack.push(segment);
  }

  const joined = `${prefix}${stack.join("/")}`;
  return joined || prefix || ".";
}

export function dirName(targetPath: string): string {
  const normalized = normalizePath(targetPath);
  if (!normalized || normalized === "/") return normalized;
  if (/^[a-zA-Z]:\/$/.test(normalized)) return normalized;
  const idx = normalized.lastIndexOf("/");
  if (idx < 0) return "";
  if (idx === 0) return "/";
  if (idx === 2 && /^[a-zA-Z]:\//.test(normalized)) return normalized.slice(0, 3);
  return normalized.slice(0, idx);
}

function baseName(targetPath: string): string {
  const normalized = normalizePath(targetPath);
  if (!normalized || normalized === "/") return "";
  const idx = normalized.lastIndexOf("/");
  return idx >= 0 ? normalized.slice(idx + 1) : normalized;
}

function normalizePath(rawPath: string): string {
  const slashed = normalizeSlashes(rawPath).trim().replace(/\/{2,}/g, "/");
  if (!slashed || slashed === "/") return slashed;
  if (/^[a-zA-Z]:\/$/.test(slashed)) return slashed;
  return slashed.replace(/\/+$/, "");
}

function stripControlChars(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code > 0x1f && code !== 0x7f) {
      out += input[i];
    }
  }
  return out;
}

/** Join path segments cleanly using POSIX separators. */
export function joinPath(...parts: string[]): string {
  const cleaned = parts
    .map((part) => normalizeSlashes(part))
    .filter((part) => part.length > 0);
  if (cleaned.length === 0) return "";

  const joined = cleaned
    .map((part, idx) => {
      if (idx === 0) {
        if (/^\/+$/.test(part)) return "/";
        if (/^[a-zA-Z]:\/+$/.test(part)) return `${part.slice(0, 2)}/`;
        return part.replace(/\/+$/, "");
      }
      return part.replace(/^\/+|\/+$/g, "");
    })
    .filter((part, idx) => idx === 0 || part.length > 0)
    .join("/")
    .replace(/\/{2,}/g, "/");

  return normalizePath(joined);
}

/** Return true if `targetPath` resolves strictly inside `parentDir`. */
export function isPathInsideDir(targetPath: string, parentDir: string): boolean {
  if (!targetPath || !parentDir) return false;
  const target = resolveLexicalPath(targetPath);
  const parent = resolveLexicalPath(parentDir);
  if (!target || !parent || target === parent) return false;
  return parent.endsWith("/") ? target.startsWith(parent) : target.startsWith(`${parent}/`);
}

/** Strip known note extensions (`.md`, `.markdown`, `.txt`). */
export function stripMdExtension(fileName: string): string {
  return fileName.replace(NOTE_EXT_PATTERN, "");
}

/** Sanitize a user-provided folder or file stem so it cannot escape its parent directory. */
export function sanitizeEntryName(raw: string, fallback = "Untitled"): string {
  const safeFallback = fallback.trim() || "Untitled";
  const cleaned = stripControlChars(raw)
    .replace(/[/\\:]+/g, "")
    .replace(/\.{2,}/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s]+/, "")
    .trim();

  if (!cleaned || cleaned === "." || cleaned === "..") {
    return safeFallback;
  }
  return cleaned;
}

function resolveUniqueEntryName(
  existingNames: string[],
  stem: string,
  ext: string,
  style: "space" | "paren",
): string {
  const existing = new Set(existingNames.map((n) => n.toLowerCase()));
  const firstCandidate = `${stem}${ext}`;
  if (!existing.has(firstCandidate.toLowerCase())) {
    return firstCandidate;
  }

  let index = 2;
  while (true) {
    const suffix = style === "paren" ? ` (${index})` : ` ${index}`;
    const candidate = `${stem}${suffix}${ext}`;
    if (!existing.has(candidate.toLowerCase())) {
      return candidate;
    }
    index += 1;
  }
}

/**
 * Generate a collision-free note filename inside a directory.
 * Uses `Untitled 2.md` for `"space"` style and `note (2).md` for `"paren"` style.
 */
export function generateUniqueFileName(
  existingNames: string[],
  baseNameInput: string,
  style: "space" | "paren" = "space",
): string {
  const extMatch = NOTE_EXT_PATTERN.exec(baseNameInput.trim());
  const ext = extMatch ? extMatch[0] : ".md";
  const rawStem = extMatch ? baseNameInput.trim().slice(0, extMatch.index) : baseNameInput;
  const stem = sanitizeEntryName(rawStem, "Untitled");
  return resolveUniqueEntryName(existingNames, stem, ext, style);
}

/** Extract normalized unique `assets/...` references from Markdown or HTML image tags. */
export function extractReferencedAssets(markdown: string): string[] {
  const refs = new Set<string>();

  const addIfSafe = (rawRef: string | undefined) => {
    if (!rawRef) return;
    const normalized = rawRef.trim().replace(/^\.\//, "");
    if (!normalized.startsWith("assets/")) return;
    const segments = normalized.split("/");
    if (segments.some((seg) => !seg || seg === "." || seg === "..")) return;
    refs.add(normalized);
  };

  // Markdown syntax: ![alt](assets/foo.png) or ![alt](<./assets/foo.png> "title")
  const mdRegex = /!?\[[^\]]*\]\(\s*(?:<((?:\.\/)?assets\/[^>]+)>|((?:\.\/)?assets\/[^)\s]+))(?:\s+["'][^"']*["'])?\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = mdRegex.exec(markdown)) !== null) {
    addIfSafe(match[1] ?? match[2]);
  }

  // HTML img syntax: <img src="assets/foo.png" ...>
  const htmlRegex = /<img\b[^>]*\bsrc\s*=\s*(?:"((?:\.\/)?assets\/[^"]+)"|'((?:\.\/)?assets\/[^']+)')[^>]*>/gi;
  while ((match = htmlRegex.exec(markdown)) !== null) {
    addIfSafe(match[1] ?? match[2]);
  }

  return Array.from(refs);
}

export const tauriFsDriver: FsDriver = {
  exists: (path) => tauriExists(path),
  mkdir: (path, options) => tauriMkdir(path, options),
  async readDir(path) {
    const entries = await tauriReadDir(path);
    return entries.map((entry) => ({
      name: entry.name,
      isDirectory: entry.isDirectory,
      isFile: entry.isFile,
      isSymlink: entry.isSymlink,
    }));
  },
  readTextFile: (path) => tauriReadTextFile(path),
  writeTextFile: (path, content) => tauriWriteTextFile(path, content),
  rename: (oldPath, newPath) => tauriRename(oldPath, newPath),
  remove: (path, options) => tauriRemove(path, options),
  copyFile: (fromPath, toPath) => tauriCopyFile(fromPath, toPath),
  async stat(path) {
    const info = await tauriStat(path);
    const rawMtime: unknown = info.mtime;
    const mtimeMs =
      rawMtime instanceof Date
        ? rawMtime.getTime()
        : typeof rawMtime === "number"
          ? rawMtime
          : null;
    return {
      isFile: info.isFile,
      isDirectory: info.isDirectory,
      mtimeMs,
    };
  },
};

interface VirtualFileRecord {
  content: string;
  mtime: number;
}

interface SerializedVirtualFs {
  dirs: string[];
  files: Record<string, VirtualFileRecord>;
}

/** Create a virtual POSIX-like filesystem persisted in `localStorage` for non-Tauri environments. */
export function createMemoryVirtualFsDriver(
  storageKey = DEFAULT_VIRTUAL_FS_STORAGE_KEY,
): FsDriver {
  const readRawStorage = (): string | null => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage.getItem(storageKey);
      }
    } catch {
      // Fallback below
    }
    return fallbackMemoryStorage.get(storageKey) ?? null;
  };

  const writeRawStorage = (serialized: string): void => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(storageKey, serialized);
        return;
      }
    } catch {
      // Fallback below
    }
    fallbackMemoryStorage.set(storageKey, serialized);
  };

  const loadState = (): { dirs: Set<string>; files: Record<string, VirtualFileRecord> } => {
    const raw = readRawStorage();
    if (!raw) {
      return { dirs: new Set(["/"]), files: {} };
    }
    try {
      const parsed = JSON.parse(raw) as Partial<SerializedVirtualFs>;
      const dirs = new Set<string>(["/"]);
      if (Array.isArray(parsed.dirs)) {
        for (const dir of parsed.dirs) {
          if (typeof dir === "string" && dir) {
            dirs.add(normalizePath(dir));
          }
        }
      }
      const files: Record<string, VirtualFileRecord> = {};
      if (parsed.files && typeof parsed.files === "object") {
        for (const [key, value] of Object.entries(parsed.files)) {
          if (
            value &&
            typeof value === "object" &&
            typeof (value as VirtualFileRecord).content === "string"
          ) {
            files[normalizePath(key)] = {
              content: (value as VirtualFileRecord).content,
              mtime:
                typeof (value as VirtualFileRecord).mtime === "number"
                  ? (value as VirtualFileRecord).mtime
                  : Date.now(),
            };
          }
        }
      }
      return { dirs, files };
    } catch {
      return { dirs: new Set(["/"]), files: {} };
    }
  };

  const saveState = (state: { dirs: Set<string>; files: Record<string, VirtualFileRecord> }): void => {
    const payload: SerializedVirtualFs = {
      dirs: Array.from(state.dirs).sort(),
      files: state.files,
    };
    writeRawStorage(JSON.stringify(payload));
  };

  return {
    async exists(rawPath) {
      const p = normalizePath(rawPath);
      const state = loadState();
      return state.dirs.has(p) || Object.prototype.hasOwnProperty.call(state.files, p);
    },

    async mkdir(rawPath, options) {
      const p = normalizePath(rawPath);
      const state = loadState();
      if (Object.prototype.hasOwnProperty.call(state.files, p)) {
        throw new Error(`EEXIST: file already exists at ${p}`);
      }
      if (state.dirs.has(p)) return;

      if (options?.recursive) {
        const parts = p.split("/").filter(Boolean);
        let acc = p.startsWith("/") ? "/" : "";
        for (const part of parts) {
          acc = acc === "/" ? `/${part}` : acc ? `${acc}/${part}` : part;
          if (Object.prototype.hasOwnProperty.call(state.files, acc)) {
            throw new Error(`ENOTDIR: file exists at ancestor ${acc}`);
          }
          state.dirs.add(acc);
        }
      } else {
        const parent = dirName(p) || "/";
        if (!state.dirs.has(parent)) {
          throw new Error(`ENOENT: parent directory does not exist: ${parent}`);
        }
        state.dirs.add(p);
      }

      saveState(state);
    },

    async readDir(rawPath) {
      const p = normalizePath(rawPath);
      const state = loadState();
      if (!state.dirs.has(p)) {
        throw new Error(`ENOENT: directory does not exist: ${p}`);
      }

      const entries: FsDirEntry[] = [];
      for (const dir of state.dirs) {
        if (dir !== p && dirName(dir) === p) {
          entries.push({
            name: baseName(dir),
            isDirectory: true,
            isFile: false,
            isSymlink: false,
          });
        }
      }
      for (const filePath of Object.keys(state.files)) {
        if (dirName(filePath) === p) {
          entries.push({
            name: baseName(filePath),
            isDirectory: false,
            isFile: true,
            isSymlink: false,
          });
        }
      }

      return entries.sort((a, b) => a.name.localeCompare(b.name));
    },

    async readTextFile(rawPath) {
      const p = normalizePath(rawPath);
      const state = loadState();
      if (state.dirs.has(p)) {
        throw new Error(`EISDIR: cannot read directory as file: ${p}`);
      }
      const record = state.files[p];
      if (!record) {
        throw new Error(`ENOENT: file does not exist: ${p}`);
      }
      return record.content;
    },

    async writeTextFile(rawPath, content) {
      const p = normalizePath(rawPath);
      const state = loadState();
      if (state.dirs.has(p)) {
        throw new Error(`EISDIR: cannot write file over directory: ${p}`);
      }
      const parent = dirName(p) || "/";
      if (!state.dirs.has(parent)) {
        throw new Error(`ENOENT: parent directory does not exist: ${parent}`);
      }
      state.files[p] = { content, mtime: Date.now() };
      saveState(state);
    },

    async rename(rawOldPath, rawNewPath) {
      const oldP = normalizePath(rawOldPath);
      const newP = normalizePath(rawNewPath);
      if (oldP === newP) return;

      const state = loadState();
      const newParent = dirName(newP) || "/";
      if (!state.dirs.has(newParent)) {
        throw new Error(`ENOENT: target parent directory does not exist: ${newParent}`);
      }

      if (Object.prototype.hasOwnProperty.call(state.files, oldP)) {
        if (state.dirs.has(newP)) {
          throw new Error(`EISDIR: target path is a directory: ${newP}`);
        }
        state.files[newP] = { ...state.files[oldP] };
        delete state.files[oldP];
        saveState(state);
        return;
      }

      if (state.dirs.has(oldP)) {
        const prefix = oldP === "/" ? "/" : `${oldP}/`;
        const nextDirs = new Set<string>();
        for (const d of state.dirs) {
          if (d === oldP) {
            nextDirs.add(newP);
          } else if (d.startsWith(prefix)) {
            nextDirs.add(`${newP}/${d.slice(prefix.length)}`);
          } else {
            nextDirs.add(d);
          }
        }
        const nextFiles: Record<string, VirtualFileRecord> = {};
        for (const [f, rec] of Object.entries(state.files)) {
          if (f.startsWith(prefix)) {
            nextFiles[`${newP}/${f.slice(prefix.length)}`] = rec;
          } else {
            nextFiles[f] = rec;
          }
        }
        saveState({ dirs: nextDirs, files: nextFiles });
        return;
      }

      throw new Error(`ENOENT: source path does not exist: ${oldP}`);
    },

    async remove(rawPath, options) {
      const p = normalizePath(rawPath);
      const state = loadState();

      if (Object.prototype.hasOwnProperty.call(state.files, p)) {
        delete state.files[p];
        saveState(state);
        return;
      }

      if (state.dirs.has(p)) {
        const prefix = p === "/" ? "/" : `${p}/`;
        const hasChildren =
          Array.from(state.dirs).some((d) => d !== p && d.startsWith(prefix)) ||
          Object.keys(state.files).some((f) => f.startsWith(prefix));

        if (hasChildren && !options?.recursive) {
          throw new Error(`ENOTEMPTY: directory not empty: ${p}`);
        }

        for (const d of Array.from(state.dirs)) {
          if (d === p || d.startsWith(prefix)) {
            state.dirs.delete(d);
          }
        }
        for (const f of Object.keys(state.files)) {
          if (f.startsWith(prefix)) {
            delete state.files[f];
          }
        }
        saveState(state);
        return;
      }

      throw new Error(`ENOENT: path does not exist: ${p}`);
    },

    async copyFile(rawFromPath, rawToPath) {
      const fromP = normalizePath(rawFromPath);
      const toP = normalizePath(rawToPath);
      const state = loadState();
      const src = state.files[fromP];
      if (!src) {
        throw new Error(`ENOENT: source file does not exist: ${fromP}`);
      }
      const toParent = dirName(toP) || "/";
      if (!state.dirs.has(toParent)) {
        throw new Error(`ENOENT: destination directory does not exist: ${toParent}`);
      }
      state.files[toP] = { content: src.content, mtime: Date.now() };
      saveState(state);
    },

    async stat(rawPath) {
      const p = normalizePath(rawPath);
      const state = loadState();
      if (state.dirs.has(p)) {
        return { isFile: false, isDirectory: true, mtimeMs: null };
      }
      const file = state.files[p];
      if (file) {
        return { isFile: true, isDirectory: false, mtimeMs: file.mtime };
      }
      throw new Error(`ENOENT: path does not exist: ${p}`);
    },
  };
}

export function getDefaultFsDriver(): FsDriver {
  if (isTauriRuntime()) {
    return tauriFsDriver;
  }
  return createMemoryVirtualFsDriver(DEFAULT_VIRTUAL_FS_STORAGE_KEY);
}

/** Resolve the default CapyEditHome directory path for the current runtime. */
export async function resolveDefaultHomeFolder(): Promise<string> {
  if (!isTauriRuntime()) {
    return "/CapyEditHome";
  }
  const home = await homeDir();
  return normalizePath(await join(home, "CapyEditHome"));
}

function validateProjectDir(homePath: string, projectName: string): {
  normalizedHome: string;
  projectDir: string;
} {
  const normalizedHome = normalizePath(homePath);
  if (
    !projectName ||
    projectName === "." ||
    projectName === ".." ||
    projectName.startsWith(".") ||
    projectName.includes("/") ||
    projectName.includes("\\") ||
    projectName.toLowerCase() === TRASH_FOLDER_NAME.toLowerCase()
  ) {
    throw new Error(`Invalid project name: "${projectName}"`);
  }

  const projectDir = joinPath(normalizedHome, projectName);
  if (!isPathInsideDir(projectDir, normalizedHome) || dirName(projectDir) !== normalizedHome) {
    throw new Error(`Project path escapes workspace home: "${projectName}"`);
  }
  return { normalizedHome, projectDir };
}

function createDefaultProfile(projectNames: string[] = []): WorkspaceProfile {
  return {
    id: DEFAULT_PROFILE_ID,
    name: DEFAULT_PROFILE_NAME,
    emoji: DEFAULT_PROFILE_EMOJI,
    tint: { ...DEFAULT_PROFILE_TINT },
    projectNames: [...projectNames],
  };
}

function createDefaultMetadata(discoveredFolders: string[]): WorkspaceMetadata {
  const ordered = [...discoveredFolders];
  const profile = createDefaultProfile(ordered);
  return {
    version: 1,
    activeProfileId: profile.id,
    activeProjectName: ordered[0] ?? "",
    collapsedProjects: [],
    profiles: [profile],
  };
}

function normalizeTrashedNotesMeta(rawList: unknown): TrashedNoteMeta[] {
  const trashedNotes: TrashedNoteMeta[] = [];
  const seenTrashNames = new Set<string>();
  if (!Array.isArray(rawList)) return trashedNotes;

  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Partial<TrashedNoteMeta>;
    if (typeof entry.trashName !== "string" || !entry.trashName.trim()) continue;
    if (seenTrashNames.has(entry.trashName)) continue;
    seenTrashNames.add(entry.trashName);
    trashedNotes.push({
      trashName: entry.trashName,
      originalName:
        typeof entry.originalName === "string" && entry.originalName.trim()
          ? entry.originalName
          : entry.trashName,
      originalProjectName:
        typeof entry.originalProjectName === "string" &&
        entry.originalProjectName.trim() &&
        entry.originalProjectName.toLowerCase() !== TRASH_FOLDER_NAME.toLowerCase()
          ? entry.originalProjectName
          : DEFAULT_PROJECT_NAME,
      deletedAt:
        typeof entry.deletedAt === "number" && Number.isFinite(entry.deletedAt)
          ? entry.deletedAt
          : 0,
    });
  }
  return trashedNotes;
}

function reconcileMetadata(
  raw: unknown,
  discoveredFolders: string[],
): { metadata: WorkspaceMetadata; changed: boolean } {
  const discoveredSet = new Set(discoveredFolders);

  if (!raw || typeof raw !== "object") {
    return {
      metadata: createDefaultMetadata(discoveredFolders),
      changed: true,
    };
  }

  const parsed = raw as Partial<WorkspaceMetadata>;
  const rawProfiles = Array.isArray(parsed.profiles) ? parsed.profiles : [];
  const seenProfileIds = new Set<string>();
  const seenProjects = new Set<string>();
  const profiles: WorkspaceProfile[] = [];

  for (const item of rawProfiles) {
    if (!item || typeof item !== "object") continue;
    const candidate = item as Partial<WorkspaceProfile>;
    const rawId = typeof candidate.id === "string" && candidate.id.trim()
      ? candidate.id.trim()
      : `profile-${profiles.length + 1}`;
    const id = seenProfileIds.has(rawId) ? `${rawId}-${profiles.length + 1}` : rawId;
    seenProfileIds.add(id);

    const name =
      typeof candidate.name === "string" && candidate.name.trim()
        ? candidate.name.trim()
        : DEFAULT_PROFILE_NAME;
    const emoji =
      typeof candidate.emoji === "string" && candidate.emoji.trim()
        ? candidate.emoji.trim()
        : DEFAULT_PROFILE_EMOJI;
    const tint = normalizeTint(
      candidate.tint && typeof candidate.tint === "object" ? candidate.tint : {},
    );

    const projectNames: string[] = [];
    if (Array.isArray(candidate.projectNames)) {
      for (const proj of candidate.projectNames) {
        if (typeof proj === "string" && discoveredSet.has(proj) && !seenProjects.has(proj)) {
          seenProjects.add(proj);
          projectNames.push(proj);
        }
      }
    }

    profiles.push({ id, name, emoji, tint, projectNames });
  }

  if (profiles.length === 0) {
    profiles.push(createDefaultProfile());
  }

  // Append any newly discovered folders (not yet owned by any profile) to the first profile
  for (const folder of discoveredFolders) {
    if (!seenProjects.has(folder)) {
      seenProjects.add(folder);
      profiles[0].projectNames.push(folder);
    }
  }

  const activeProfile =
    profiles.find((p) => p.id === parsed.activeProfileId) ?? profiles[0];

  const collapsedSet = new Set<string>();
  const collapsedProjects: string[] = [];
  if (Array.isArray(parsed.collapsedProjects)) {
    for (const proj of parsed.collapsedProjects) {
      if (typeof proj === "string" && discoveredSet.has(proj) && !collapsedSet.has(proj)) {
        collapsedSet.add(proj);
        collapsedProjects.push(proj);
      }
    }
  }

  const activeProfileProjects = new Set(activeProfile.projectNames);
  const candidateActiveProject =
    typeof parsed.activeProjectName === "string" &&
    activeProfileProjects.has(parsed.activeProjectName)
      ? parsed.activeProjectName
      : activeProfile.projectNames[0] ?? "";

  const trashedNotes = normalizeTrashedNotesMeta(parsed.trashedNotes);

  const normalized: WorkspaceMetadata = {
    version: 1,
    activeProfileId: activeProfile.id,
    activeProjectName: candidateActiveProject,
    collapsedProjects,
    profiles,
    ...(trashedNotes.length > 0 ? { trashedNotes } : {}),
  };

  const changed = JSON.stringify(raw) !== JSON.stringify(normalized);
  return { metadata: normalized, changed };
}

/** Natural alphabetical note comparator (handles embedded numbers like Note 2 < Note 10). */
export function compareNotesByName(
  a: Pick<WorkspaceNote, "title" | "name">,
  b: Pick<WorkspaceNote, "title" | "name">,
): number {
  return (
    a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" }) ||
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" })
  );
}

function isNoteFile(entry: FsDirEntry): boolean {
  return entry.isFile && !entry.name.startsWith(".") && NOTE_EXT_PATTERN.test(entry.name);
}

async function scanProjectNotes(
  projectDir: string,
  projectName: string,
  driver: FsDriver,
): Promise<WorkspaceNote[]> {
  const entries = await driver.readDir(projectDir);
  const noteEntries = entries.filter(isNoteFile);

  const notes = await Promise.all(
    noteEntries.map(async (entry) => {
      const notePath = joinPath(projectDir, entry.name);
      let updatedAt = 0;
      try {
        const info = await driver.stat(notePath);
        updatedAt = info.mtimeMs ?? 0;
      } catch {
        updatedAt = 0;
      }
      return {
        path: notePath,
        name: entry.name,
        title: stripMdExtension(entry.name),
        projectName,
        updatedAt,
      };
    }),
  );

  return notes.sort(compareNotesByName);
}

/** Save normalized workspace metadata to `<homePath>/.capyedit.json`. */
export async function saveWorkspaceMetadata(
  homePath: string,
  metadata: WorkspaceMetadata,
  driver: FsDriver = getDefaultFsDriver(),
): Promise<void> {
  const normalizedHome = normalizePath(homePath);
  if (!(await driver.exists(normalizedHome))) {
    await driver.mkdir(normalizedHome, { recursive: true });
  }

  const trashedNotes = normalizeTrashedNotesMeta(metadata.trashedNotes);
  const normalized: WorkspaceMetadata = {
    version: 1,
    activeProfileId: metadata.activeProfileId,
    activeProjectName: metadata.activeProjectName,
    collapsedProjects: Array.from(new Set(metadata.collapsedProjects)),
    profiles: metadata.profiles.map((p) => ({
      id: p.id,
      name: p.name,
      emoji: p.emoji,
      tint: normalizeTint(p.tint),
      projectNames: Array.from(new Set(p.projectNames)),
    })),
    ...(trashedNotes.length > 0 ? { trashedNotes } : {}),
  };

  await driver.writeTextFile(
    joinPath(normalizedHome, METADATA_FILENAME),
    JSON.stringify(normalized, null, 2),
  );
}

async function scanTrashNotes(
  homePath: string,
  metaEntries: TrashedNoteMeta[] | undefined,
  driver: FsDriver,
): Promise<{ trashedNotes: TrashedNote[]; metaChanged: boolean; prunedMeta: TrashedNoteMeta[] }> {
  const trashDir = joinPath(homePath, TRASH_FOLDER_NAME);
  if (!(await driver.exists(trashDir))) {
    const hadMeta = (metaEntries?.length ?? 0) > 0;
    return { trashedNotes: [], metaChanged: hadMeta, prunedMeta: [] };
  }

  const entries = await driver.readDir(trashDir);
  const fileEntries = entries.filter(isNoteFile);
  const metaByName = new Map<string, TrashedNoteMeta>();
  for (const m of metaEntries ?? []) {
    metaByName.set(m.trashName, m);
  }

  const trashedNotes = await Promise.all(
    fileEntries.map(async (entry) => {
      const notePath = joinPath(trashDir, entry.name);
      const existing = metaByName.get(entry.name);
      let deletedAt = existing?.deletedAt ?? 0;
      if (!deletedAt) {
        try {
          const info = await driver.stat(notePath);
          deletedAt = info.mtimeMs ?? 0;
        } catch {
          deletedAt = 0;
        }
      }
      const originalName = existing?.originalName || entry.name;
      const originalProjectName = existing?.originalProjectName || DEFAULT_PROJECT_NAME;
      return {
        path: notePath,
        trashName: entry.name,
        name: originalName,
        title: stripMdExtension(originalName),
        originalProjectName,
        deletedAt,
      };
    }),
  );

  trashedNotes.sort((a, b) => b.deletedAt - a.deletedAt || compareNotesByName(a, b));

  const onDiskSet = new Set(fileEntries.map((e) => e.name));
  const prunedMeta = (metaEntries ?? []).filter((m) => onDiskSet.has(m.trashName));
  const metaChanged = prunedMeta.length !== (metaEntries?.length ?? 0);

  return { trashedNotes, metaChanged, prunedMeta };
}

/**
 * Load and reconcile the workspace at `homePath`.
 * Bootstraps `General/Welcome.md` and `.capyedit.json` when initializing a brand-new empty home.
 */
export async function loadWorkspace(
  homePath: string,
  driver: FsDriver = getDefaultFsDriver(),
): Promise<WorkspaceSnapshot> {
  const normalizedHome = normalizePath(homePath);
  if (!(await driver.exists(normalizedHome))) {
    await driver.mkdir(normalizedHome, { recursive: true });
  }

  const metaPath = joinPath(normalizedHome, METADATA_FILENAME);
  const metaExists = await driver.exists(metaPath);

  let rootEntries = await driver.readDir(normalizedHome);
  let discoveredFolders = rootEntries
    .filter(
      (entry) =>
        entry.isDirectory &&
        !entry.name.startsWith(".") &&
        entry.name.toLowerCase() !== TRASH_FOLDER_NAME.toLowerCase(),
    )
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  // Bootstrap starter project only when initializing a brand-new empty home folder
  if (!metaExists && discoveredFolders.length === 0) {
    const generalDir = joinPath(normalizedHome, DEFAULT_PROJECT_NAME);
    await driver.mkdir(generalDir, { recursive: true });
    await driver.writeTextFile(
      joinPath(generalDir, DEFAULT_WELCOME_FILENAME),
      WELCOME_CONTENT,
    );
    discoveredFolders = [DEFAULT_PROJECT_NAME];
  }

  let rawMetadata: unknown = null;
  let metaDirty = !metaExists;
  if (metaExists) {
    try {
      rawMetadata = JSON.parse(await driver.readTextFile(metaPath));
    } catch {
      rawMetadata = null;
      metaDirty = true;
    }
  }

  const { metadata, changed } = reconcileMetadata(rawMetadata, discoveredFolders);
  const trashScan = await scanTrashNotes(normalizedHome, metadata.trashedNotes, driver);
  if (trashScan.metaChanged) {
    if (trashScan.prunedMeta.length > 0) {
      metadata.trashedNotes = trashScan.prunedMeta;
    } else {
      delete metadata.trashedNotes;
    }
    metaDirty = true;
  }

  if (metaDirty || changed) {
    await saveWorkspaceMetadata(normalizedHome, metadata, driver);
  }

  const projects = await Promise.all(
    discoveredFolders.map(async (folderName) => {
      const projectPath = joinPath(normalizedHome, folderName);
      const notes = await scanProjectNotes(projectPath, folderName, driver);
      return {
        name: folderName,
        path: projectPath,
        notes,
      };
    }),
  );

  return {
    homePath: normalizedHome,
    metadata,
    projects,
    trashedNotes: trashScan.trashedNotes,
  };
}

/** Create a new project folder inside `homePath`, deduplicating collisions safely. */
export async function createProjectFolder(
  homePath: string,
  rawName: string,
  driver: FsDriver = getDefaultFsDriver(),
): Promise<WorkspaceProject> {
  const normalizedHome = normalizePath(homePath);
  if (!(await driver.exists(normalizedHome))) {
    await driver.mkdir(normalizedHome, { recursive: true });
  }

  const entries = await driver.readDir(normalizedHome);
  const existingNames = [...entries.map((e) => e.name), TRASH_FOLDER_NAME];
  const sanitized = sanitizeEntryName(rawName, "Untitled Project");
  const uniqueName = resolveUniqueEntryName(existingNames, sanitized, "", "space");

  const { projectDir } = validateProjectDir(normalizedHome, uniqueName);
  await driver.mkdir(projectDir, { recursive: true });

  return {
    name: uniqueName,
    path: projectDir,
    notes: [],
  };
}

/** Rename an existing project folder inside `homePath`. */
export async function renameProjectFolder(
  homePath: string,
  oldName: string,
  newRawName: string,
  driver: FsDriver = getDefaultFsDriver(),
): Promise<RenameProjectResult> {
  const { normalizedHome, projectDir: oldPath } = validateProjectDir(homePath, oldName);
  if (!(await driver.exists(oldPath))) {
    throw new Error(`Project folder does not exist: "${oldName}"`);
  }

  const sanitized = sanitizeEntryName(newRawName, oldName);
  if (sanitized === oldName) {
    return {
      oldName,
      newName: oldName,
      oldPath,
      newPath: oldPath,
    };
  }

  let newName = sanitized;
  if (sanitized.toLowerCase() !== oldName.toLowerCase()) {
    const entries = await driver.readDir(normalizedHome);
    const otherNames = [
      ...entries
        .map((e) => e.name)
        .filter((name) => name.toLowerCase() !== oldName.toLowerCase()),
      TRASH_FOLDER_NAME,
    ];
    newName = resolveUniqueEntryName(otherNames, sanitized, "", "space");
  }

  const { projectDir: newPath } = validateProjectDir(normalizedHome, newName);
  await driver.rename(oldPath, newPath);

  return {
    oldName,
    newName,
    oldPath,
    newPath,
  };
}

/** Safely delete a direct project folder inside `homePath` recursively. */
export async function deleteProjectFolder(
  homePath: string,
  projectName: string,
  driver: FsDriver = getDefaultFsDriver(),
): Promise<void> {
  const { projectDir } = validateProjectDir(homePath, projectName);
  if (!(await driver.exists(projectDir))) {
    return;
  }

  const info = await driver.stat(projectDir);
  if (!info.isDirectory) {
    throw new Error(`Refusing to recursively remove non-directory path: "${projectDir}"`);
  }

  await driver.remove(projectDir, { recursive: true });
}

/** Create a new Markdown note inside `projectName` without overwriting existing notes. */
export async function createNoteInProject(
  homePath: string,
  projectName: string,
  options?: { baseName?: string; content?: string },
  driver: FsDriver = getDefaultFsDriver(),
): Promise<CreatedNoteResult> {
  const { projectDir } = validateProjectDir(homePath, projectName);
  if (!(await driver.exists(projectDir))) {
    await driver.mkdir(projectDir, { recursive: true });
  }

  const entries = await driver.readDir(projectDir);
  const existingNames = entries.map((e) => e.name);
  const fileName = generateUniqueFileName(
    existingNames,
    options?.baseName ?? "Untitled",
    "space",
  );
  const notePath = joinPath(projectDir, fileName);

  if (!isPathInsideDir(notePath, projectDir)) {
    throw new Error(`Invalid note path: "${notePath}"`);
  }

  const content = options?.content ?? "";
  await driver.writeTextFile(notePath, content);

  return {
    path: notePath,
    name: fileName,
    title: stripMdExtension(fileName),
    projectName,
    content,
    updatedAt: Date.now(),
  };
}

/** Rename a note file inside its project directory within `homePath`. */
export async function renameNoteFile(
  homePath: string,
  notePath: string,
  newRawName: string,
  driver: FsDriver = getDefaultFsDriver(),
): Promise<RenameNoteResult> {
  const normalizedHome = normalizePath(homePath);
  const normalizedOldPath = normalizePath(notePath);
  if (!isPathInsideDir(normalizedOldPath, normalizedHome)) {
    throw new Error(`Refusing to rename note outside workspace home: "${notePath}"`);
  }
  if (baseName(normalizedOldPath) === METADATA_FILENAME) {
    throw new Error("Refusing to rename workspace metadata file");
  }
  if (!(await driver.exists(normalizedOldPath))) {
    throw new Error(`Source note does not exist: "${notePath}"`);
  }

  const info = await driver.stat(normalizedOldPath);
  if (!info.isFile) {
    throw new Error(`Refusing to rename non-file as note: "${notePath}"`);
  }

  const parentDir = dirName(normalizedOldPath);
  if (!isPathInsideDir(parentDir, normalizedHome) || dirName(parentDir) !== normalizedHome) {
    throw new Error(`Note must reside directly inside a project folder: "${notePath}"`);
  }

  const oldName = baseName(normalizedOldPath);
  const oldExtMatch = NOTE_EXT_PATTERN.exec(oldName);
  const currentExt = oldExtMatch ? oldExtMatch[0] : ".md";
  const fallbackStem = stripMdExtension(oldName) || "Untitled";

  const trimmedInput = newRawName.trim();
  const inputExtMatch = NOTE_EXT_PATTERN.exec(trimmedInput);
  const targetExt = inputExtMatch ? inputExtMatch[0] : currentExt;
  const rawStem = inputExtMatch ? trimmedInput.slice(0, inputExtMatch.index) : trimmedInput;
  const targetWithExt = `${sanitizeEntryName(rawStem, fallbackStem)}${targetExt}`;

  const sanitizedTarget = generateUniqueFileName([], targetWithExt, "paren");
  if (sanitizedTarget === oldName) {
    return {
      oldPath: normalizedOldPath,
      newPath: normalizedOldPath,
      newName: oldName,
      title: stripMdExtension(oldName),
    };
  }

  let newName = sanitizedTarget;
  if (sanitizedTarget.toLowerCase() !== oldName.toLowerCase()) {
    const entries = await driver.readDir(parentDir);
    const otherNames = entries
      .map((e) => e.name)
      .filter((name) => name.toLowerCase() !== oldName.toLowerCase());
    newName = generateUniqueFileName(otherNames, targetWithExt, "paren");
  }

  const newPath = joinPath(parentDir, newName);
  if (!isPathInsideDir(newPath, parentDir) || !isPathInsideDir(newPath, normalizedHome)) {
    throw new Error(`Target note path escapes project directory: "${newPath}"`);
  }

  await driver.rename(normalizedOldPath, newPath);
  return {
    oldPath: normalizedOldPath,
    newPath,
    newName,
    title: stripMdExtension(newName),
  };
}

/** Delete a note file inside `homePath`. */
export async function deleteNoteFile(
  homePath: string,
  notePath: string,
  driver: FsDriver = getDefaultFsDriver(),
): Promise<void> {
  const normalizedHome = normalizePath(homePath);
  const normalizedNotePath = normalizePath(notePath);
  if (!isPathInsideDir(normalizedNotePath, normalizedHome)) {
    throw new Error(`Refusing to delete note outside workspace home: "${notePath}"`);
  }
  if (baseName(normalizedNotePath) === METADATA_FILENAME) {
    throw new Error("Refusing to delete workspace metadata file");
  }
  if (!(await driver.exists(normalizedNotePath))) {
    return;
  }

  const info = await driver.stat(normalizedNotePath);
  if (info.isDirectory) {
    throw new Error(`Refusing to delete directory as note: "${notePath}"`);
  }

  await driver.remove(normalizedNotePath);
}

async function copyNoteReferencedAssets(
  sourceDir: string,
  targetDir: string,
  markdownContent: string,
  driver: FsDriver,
): Promise<void> {
  const assetRefs = extractReferencedAssets(markdownContent);
  if (assetRefs.length === 0) return;

  const sourceAssetsDir = joinPath(sourceDir, "assets");
  const targetAssetsDir = joinPath(targetDir, "assets");
  let targetAssetsEnsured = false;

  for (const ref of assetRefs) {
    const srcAssetPath = joinPath(sourceDir, ref);
    const dstAssetPath = joinPath(targetDir, ref);
    if (
      !isPathInsideDir(srcAssetPath, sourceAssetsDir) ||
      !isPathInsideDir(dstAssetPath, targetAssetsDir)
    ) {
      continue;
    }
    if (!(await driver.exists(srcAssetPath))) {
      continue;
    }
    if (!targetAssetsEnsured && !(await driver.exists(targetAssetsDir))) {
      await driver.mkdir(targetAssetsDir, { recursive: true });
      targetAssetsEnsured = true;
    }
    const dstParent = dirName(dstAssetPath);
    if (!(await driver.exists(dstParent))) {
      await driver.mkdir(dstParent, { recursive: true });
    }
    if (!(await driver.exists(dstAssetPath))) {
      await driver.copyFile(srcAssetPath, dstAssetPath);
    }
  }
}

/**
 * Move a note to `targetProjectName`, resolving filename collisions with `(2)` suffixes
 * and safely copying any referenced `assets/...` files to the target project.
 */
export async function moveNoteToProject(
  homePath: string,
  notePath: string,
  targetProjectName: string,
  driver: FsDriver = getDefaultFsDriver(),
): Promise<MoveNoteResult> {
  const normalizedHome = normalizePath(homePath);
  const normalizedSourcePath = normalizePath(notePath);
  if (!isPathInsideDir(normalizedSourcePath, normalizedHome)) {
    throw new Error(`Refusing to move note outside workspace home: "${notePath}"`);
  }
  if (!(await driver.exists(normalizedSourcePath))) {
    throw new Error(`Source note does not exist: "${notePath}"`);
  }

  const sourceProjectDir = dirName(normalizedSourcePath);
  const sourceProject = baseName(sourceProjectDir);
  if (
    !isPathInsideDir(sourceProjectDir, normalizedHome) ||
    dirName(sourceProjectDir) !== normalizedHome
  ) {
    throw new Error(`Note must reside directly inside a project folder: "${notePath}"`);
  }

  const { projectDir: targetProjectDir } = validateProjectDir(normalizedHome, targetProjectName);
  if (sourceProject === targetProjectName) {
    throw new Error(`Source and target project are identical: "${targetProjectName}"`);
  }
  if (!(await driver.exists(targetProjectDir))) {
    throw new Error(`Target project folder does not exist: "${targetProjectName}"`);
  }

  const targetEntries = await driver.readDir(targetProjectDir);
  const newName = generateUniqueFileName(
    targetEntries.map((e) => e.name),
    baseName(normalizedSourcePath),
    "paren",
  );
  const newPath = joinPath(targetProjectDir, newName);
  if (!isPathInsideDir(newPath, targetProjectDir)) {
    throw new Error(`Destination note path escapes target project: "${newPath}"`);
  }

  // Copy referenced assets safely (leaving source assets intact for sibling notes)
  const content = await driver.readTextFile(normalizedSourcePath);
  await copyNoteReferencedAssets(sourceProjectDir, targetProjectDir, content, driver);

  await driver.rename(normalizedSourcePath, newPath);
  return {
    oldPath: normalizedSourcePath,
    newPath,
    newName,
    sourceProject,
    targetProject: targetProjectName,
  };
}

/** Move a workspace note and its referenced assets into `<homePath>/Trash`. */
export async function trashNoteFile(
  homePath: string,
  notePath: string,
  driver: FsDriver = getDefaultFsDriver(),
): Promise<TrashedNote> {
  const normalizedHome = normalizePath(homePath);
  const normalizedSourcePath = normalizePath(notePath);
  if (!isPathInsideDir(normalizedSourcePath, normalizedHome)) {
    throw new Error(`Refusing to trash note outside workspace home: "${notePath}"`);
  }
  if (baseName(normalizedSourcePath) === METADATA_FILENAME) {
    throw new Error("Refusing to trash workspace metadata file");
  }
  if (!(await driver.exists(normalizedSourcePath))) {
    throw new Error(`Note does not exist: "${notePath}"`);
  }

  const info = await driver.stat(normalizedSourcePath);
  if (info.isDirectory) {
    throw new Error(`Refusing to trash directory as note: "${notePath}"`);
  }

  const sourceProjectDir = dirName(normalizedSourcePath);
  const originalProjectName = baseName(sourceProjectDir);
  if (
    !isPathInsideDir(sourceProjectDir, normalizedHome) ||
    dirName(sourceProjectDir) !== normalizedHome ||
    originalProjectName.toLowerCase() === TRASH_FOLDER_NAME.toLowerCase()
  ) {
    throw new Error(`Note must reside directly inside a project folder: "${notePath}"`);
  }

  const trashDir = joinPath(normalizedHome, TRASH_FOLDER_NAME);
  if (!(await driver.exists(trashDir))) {
    await driver.mkdir(trashDir, { recursive: true });
  }

  const originalName = baseName(normalizedSourcePath);
  const trashEntries = await driver.readDir(trashDir);
  const trashName = generateUniqueFileName(
    trashEntries.map((e) => e.name),
    originalName,
    "paren",
  );
  const trashPath = joinPath(trashDir, trashName);
  if (!isPathInsideDir(trashPath, trashDir)) {
    throw new Error(`Destination trash path escapes Trash directory: "${trashPath}"`);
  }

  const content = await driver.readTextFile(normalizedSourcePath);
  await copyNoteReferencedAssets(sourceProjectDir, trashDir, content, driver);
  await driver.rename(normalizedSourcePath, trashPath);

  const deletedAt = Date.now();
  return {
    path: trashPath,
    trashName,
    name: originalName,
    title: stripMdExtension(originalName),
    originalProjectName,
    deletedAt,
  };
}

/** Restore a trashed note (and referenced assets) back into its original project folder. */
export async function restoreTrashedNote(
  homePath: string,
  trashed: Pick<TrashedNote, "path" | "name" | "originalProjectName">,
  driver: FsDriver = getDefaultFsDriver(),
): Promise<RestoreNoteResult> {
  const normalizedHome = normalizePath(homePath);
  const trashDir = joinPath(normalizedHome, TRASH_FOLDER_NAME);
  const normalizedTrashPath = normalizePath(trashed.path);
  if (!isPathInsideDir(normalizedTrashPath, trashDir) || dirName(normalizedTrashPath) !== trashDir) {
    throw new Error(`Refusing to restore note outside Trash: "${trashed.path}"`);
  }
  if (!(await driver.exists(normalizedTrashPath))) {
    throw new Error(`Trashed note does not exist: "${trashed.path}"`);
  }

  const requestedProject = (trashed.originalProjectName || DEFAULT_PROJECT_NAME).trim();
  const targetProjectName =
    !requestedProject || requestedProject.toLowerCase() === TRASH_FOLDER_NAME.toLowerCase()
      ? DEFAULT_PROJECT_NAME
      : requestedProject;

  const { projectDir: targetProjectDir } = validateProjectDir(normalizedHome, targetProjectName);
  let createdProject = false;
  if (!(await driver.exists(targetProjectDir))) {
    await driver.mkdir(targetProjectDir, { recursive: true });
    createdProject = true;
  }

  const targetEntries = await driver.readDir(targetProjectDir);
  const desiredName = trashed.name || baseName(normalizedTrashPath);
  const restoredName = generateUniqueFileName(
    targetEntries.map((e) => e.name),
    desiredName,
    "paren",
  );
  const restoredPath = joinPath(targetProjectDir, restoredName);
  if (!isPathInsideDir(restoredPath, targetProjectDir)) {
    throw new Error(`Restored note path escapes target project: "${restoredPath}"`);
  }

  const content = await driver.readTextFile(normalizedTrashPath);
  await copyNoteReferencedAssets(trashDir, targetProjectDir, content, driver);
  await driver.rename(normalizedTrashPath, restoredPath);

  let updatedAt = Date.now();
  try {
    const info = await driver.stat(restoredPath);
    if (info.mtimeMs) updatedAt = info.mtimeMs;
  } catch {
    // Fallback to Date.now()
  }

  return {
    note: {
      path: restoredPath,
      name: restoredName,
      title: stripMdExtension(restoredName),
      projectName: targetProjectName,
      updatedAt,
    },
    createdProject,
    trashPath: normalizedTrashPath,
  };
}

/** Permanently delete a single note file from `<homePath>/Trash`. */
export async function permanentlyDeleteTrashedNote(
  homePath: string,
  trashNotePath: string,
  driver: FsDriver = getDefaultFsDriver(),
): Promise<void> {
  const normalizedHome = normalizePath(homePath);
  const trashDir = joinPath(normalizedHome, TRASH_FOLDER_NAME);
  const normalizedTarget = normalizePath(trashNotePath);
  if (!isPathInsideDir(normalizedTarget, trashDir) || dirName(normalizedTarget) !== trashDir) {
    throw new Error(`Refusing to permanently delete path outside Trash: "${trashNotePath}"`);
  }
  if (!(await driver.exists(normalizedTarget))) {
    return;
  }
  const info = await driver.stat(normalizedTarget);
  if (info.isDirectory) {
    throw new Error(`Refusing to delete directory as note: "${trashNotePath}"`);
  }
  await driver.remove(normalizedTarget);
}

/** Permanently remove all trashed notes (and trashed asset copies) inside `<homePath>/Trash`. */
export async function emptyTrashFolder(
  homePath: string,
  driver: FsDriver = getDefaultFsDriver(),
): Promise<void> {
  const normalizedHome = normalizePath(homePath);
  const trashDir = joinPath(normalizedHome, TRASH_FOLDER_NAME);
  if (!(await driver.exists(trashDir))) {
    return;
  }

  const entries = await driver.readDir(trashDir);
  for (const entry of entries) {
    const entryPath = joinPath(trashDir, entry.name);
    if (!isPathInsideDir(entryPath, trashDir)) continue;
    if (entry.isDirectory) {
      if (entry.name === "assets") {
        await driver.remove(entryPath, { recursive: true });
      }
      continue;
    }
    if (isNoteFile(entry)) {
      await driver.remove(entryPath);
    }
  }
}

/** Read note Markdown content from disk or virtual storage. */
export async function readNoteContent(
  notePath: string,
  driver: FsDriver = getDefaultFsDriver(),
): Promise<string> {
  return driver.readTextFile(normalizePath(notePath));
}

/** Write note Markdown content to disk or virtual storage. */
export async function writeNoteContent(
  notePath: string,
  content: string,
  driver: FsDriver = getDefaultFsDriver(),
): Promise<void> {
  await driver.writeTextFile(normalizePath(notePath), content);
}
