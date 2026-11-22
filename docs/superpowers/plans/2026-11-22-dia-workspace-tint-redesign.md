# Dia Browser UX, Playful Theme Dial & Local `CapyEditHome` Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Dia Browser–inspired snappy Liquid Glass UX, per-profile playful Theme Dial tint customization, a real local `CapyEditHome/[project]/note.md` workspace with Profiles & Projects in the left sidebar, instant auto-saved project notes, pointer-driven drag-and-drop between projects, and a Workspace Home Folder picker in Settings.

**Architecture:** Builds cleanly on `feat/bear-macos-liquid-glass`. Pure TypeScript modules (`src/lib/diaTint.ts` and `src/lib/workspaceFs.ts`) isolate color math and disk/virtual filesystem operations behind testable interfaces. `src/hooks/useWorkspace.ts` orchestrates profiles, projects, notes, focus refresh, and metadata persistence in `.capyedit.json`. Modular UI components (`ThemeDialPopover.tsx`, `ProfileBar.tsx`, `ProjectTree.tsx`) plug into `Sidebar.tsx`, `AISettingsPanel.tsx`, and `App.tsx` with pointer-event drag-and-drop (no HTML5 DnD conflict with Tauri Finder drops).

**Tech Stack:** Tauri v2 (`@tauri-apps/plugin-fs`, `@tauri-apps/plugin-dialog`, `@tauri-apps/api/path`), React 19, TypeScript 6, Tailwind CSS v4, Vitest + React Testing Library.

## Global Constraints

- Design spec: `docs/superpowers/specs/2026-11-22-dia-workspace-tint-redesign-design.md`.
- Do NOT enable `macos-private-api` in `Cargo.toml` or `tauri.conf.json`.
- Preserve `document.documentElement.className` strictly as `"theme-light"`, `"theme-dark"`, or `"theme-green"`; apply Dia profile tints ONLY via inline CSS custom properties on `document.documentElement.style` (never mutate `className` or `dataset.platform`).
- Preserve **Skyrim Zen Mode** (`.zen-mode-layout .editor-container` keeps its parchment token overrides so Dia tints never bleed into Zen Mode) and **Present Mode** visuals completely unchanged.
- Keep `.editor-sheet` solid and untinted (`--bg-editor` stays `#FFFFFF` / `#1C1C1F` / `#F7FBF7`) so writing readability is never compromised.
- Cold mount invariant: `useWorkspace` initializes the sidebar in the background without overwriting the initial blank `"Untitled"` editor document on startup (preserving fast startup and all existing `App.test.tsx` tests).
- Backward-compatible optional props on `Sidebar` and `AISettingsPanel` so all existing tests pass without breakage.
- Pointer-event drag-and-drop ONLY (do NOT use HTML5 `draggable="true"` on notes, which competes with Tauri's `useFileDrop.ts` Finder file-drop listener).

---

### Task 1: Tauri FS Capabilities, `New Window` Menu, Home Folder Setting & `useFileOps` Enhancements

**Files:**
- Modify: `src-tauri/capabilities/default.json:22-30`
- Modify: `src-tauri/src/lib.rs:70-110,180-200`
- Modify: `src/test/setup.ts:1-40`
- Modify: `src/hooks/useGeneralSettings.ts:1-56`
- Modify: `src/hooks/useGeneralSettings.test.ts:1-62`
- Modify: `src/hooks/useFileOps.ts:1-224`
- Modify: `src/hooks/useFileOps.test.ts:1-298`

**Interfaces:**
- Produces:
  - Tauri capabilities: `fs:allow-read-dir`, `fs:allow-rename`, `fs:allow-exists`, `fs:allow-remove`, `fs:allow-stat`, `fs:allow-copy-file`.
  - macOS menu event `"menu-new-window"` (`File → New Window`, `CmdOrCtrl+Shift+N`).
  - `useGeneralSettings()` returns `{ recentFilesCount, setRecentFilesCount, showStatusBar, setShowStatusBar, homeFolder, setHomeFolder }` (`homeFolder: string | null`, stored under `"capyedit-home-folder"`).
  - `useFileOps()` additionally returns:
    - `openCreatedFile(path: string, name: string, content?: string): void` (resets history, increments `docSessionId`, sets clean `fileState`).
    - `updateFileLocation(path: string, name: string): void` (updates `fileState.path` and `fileState.name` in place WITHOUT incrementing `docSessionId` or resetting undo history).
    - `markSaved(content?: string): void` (marks `savedContent` and `isDirty: false` cleanly after external/workspace auto-save).

- [ ] **Step 1: Add Tauri FS capabilities, `New Window` menu item, and Vitest FS/path mocks**

In `src-tauri/capabilities/default.json`, add `"fs:allow-read-dir"`, `"fs:allow-rename"`, `"fs:allow-exists"`, `"fs:allow-remove"`, `"fs:allow-stat"`, `"fs:allow-copy-file"` alongside existing `fs:allow-mkdir`.

In `src-tauri/src/lib.rs`, add `new_window_item`:
```rust
let new_window_item = MenuItemBuilder::with_id("new_window", "New Window").accelerator("CmdOrCtrl+Shift+N").build(app)?;
```
Insert `.item(&new_window_item)` right after `.item(&new_item)` in `file_menu`, and add `"new_window"` match arm emitting `"menu-new-window"` to `EventTarget::webview_window(label)`.

In `src/test/setup.ts`, extend `@tauri-apps/plugin-fs` mock with `readDir`, `mkdir`, `rename`, `exists`, `remove`, `stat`, `copyFile` and mock `@tauri-apps/api/path`:
```ts
vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: vi.fn().mockResolvedValue("# Mock Content\n\nThis is test content."),
  writeTextFile: vi.fn().mockResolvedValue(undefined),
  writeFile: vi.fn().mockResolvedValue(undefined),
  readDir: vi.fn().mockResolvedValue([]),
  mkdir: vi.fn().mockResolvedValue(undefined),
  rename: vi.fn().mockResolvedValue(undefined),
  exists: vi.fn().mockResolvedValue(false),
  remove: vi.fn().mockResolvedValue(undefined),
  stat: vi.fn().mockResolvedValue({ isDirectory: false, isFile: true, mtime: null }),
  copyFile: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@tauri-apps/api/path", () => ({
  homeDir: vi.fn().mockResolvedValue("/mock/home"),
  join: vi.fn().mockImplementation(async (...parts: string[]) => parts.join("/").replace(/\/+/g, "/")),
}));
```

- [ ] **Step 2: Write failing TDD tests in `useGeneralSettings.test.ts` and `useFileOps.test.ts`**

In `src/hooks/useGeneralSettings.test.ts`, add:
```ts
  it("defaults homeFolder to null and persists custom homeFolder changes", () => {
    const { result } = renderHook(() => useGeneralSettings());
    expect(result.current.homeFolder).toBeNull();

    act(() => result.current.setHomeFolder("/Users/me/NotesHome"));
    expect(result.current.homeFolder).toBe("/Users/me/NotesHome");
    expect(localStorage.getItem("capyedit-home-folder")).toBe("/Users/me/NotesHome");

    act(() => result.current.setHomeFolder(null));
    expect(result.current.homeFolder).toBeNull();
    expect(localStorage.getItem("capyedit-home-folder")).toBeNull();
  });
```

In `src/hooks/useFileOps.test.ts`, add:
```ts
  it("openCreatedFile loads a newly created workspace note and increments docSessionId", () => {
    const { result } = renderHook(() => useFileOps());
    const prevSession = result.current.docSessionId;

    act(() => {
      result.current.openCreatedFile("/mock/home/CapyEditHome/General/Untitled.md", "Untitled.md", "# Hi");
    });

    expect(result.current.docSessionId).toBe(prevSession + 1);
    expect(result.current.fileState).toEqual({
      path: "/mock/home/CapyEditHome/General/Untitled.md",
      name: "Untitled.md",
      content: "# Hi",
      savedContent: "# Hi",
      isDirty: false,
    });
  });

  it("updateFileLocation updates path and name in-place without resetting docSessionId or content", () => {
    const { result } = renderHook(() => useFileOps());
    act(() => {
      result.current.openCreatedFile("/home/General/Note.md", "Note.md", "Body");
    });
    const sessionBefore = result.current.docSessionId;
    act(() => {
      result.current.updateContent("Body edited");
    });

    act(() => {
      result.current.updateFileLocation("/home/Work/Renamed.md", "Renamed.md");
    });

    expect(result.current.docSessionId).toBe(sessionBefore);
    expect(result.current.fileState.path).toBe("/home/Work/Renamed.md");
    expect(result.current.fileState.name).toBe("Renamed.md");
    expect(result.current.fileState.content).toBe("Body edited");
    expect(result.current.fileState.isDirty).toBe(true);
  });

  it("markSaved clears dirty state for matching saved content", () => {
    const { result } = renderHook(() => useFileOps());
    act(() => {
      result.current.openCreatedFile("/home/General/Note.md", "Note.md", "A");
    });
    act(() => {
      result.current.updateContent("AB");
    });
    expect(result.current.fileState.isDirty).toBe(true);

    act(() => {
      result.current.markSaved("AB");
    });
    expect(result.current.fileState.isDirty).toBe(false);
    expect(result.current.fileState.savedContent).toBe("AB");
  });
```

- [ ] **Step 3: Run tests to verify RED failure**

Run:
```bash
npx vitest run src/hooks/useGeneralSettings.test.ts src/hooks/useFileOps.test.ts
```
Expected: FAIL (`homeFolder`, `openCreatedFile`, `updateFileLocation`, `markSaved` not yet implemented).

- [ ] **Step 4: Implement `useGeneralSettings.ts` and `useFileOps.ts` changes**

In `src/hooks/useGeneralSettings.ts`:
- Add `const HOME_FOLDER_KEY = "capyedit-home-folder";`
- Add `homeFolder` state initialized from `localStorage.getItem(HOME_FOLDER_KEY)?.trim() || null`.
- Persist via `useEffect` (removing key when `null`, storing trimmed string otherwise).
- Expose `setHomeFolder = useCallback((path: string | null) => setHomeFolderState(path?.trim() || null), [])`.

In `src/hooks/useFileOps.ts`:
- Add:
```ts
  const openCreatedFile = useCallback((path: string, name: string, content = "") => {
    reset(content);
    setDocSessionId((n) => n + 1);
    setFileState({
      path,
      name,
      content,
      savedContent: content,
      isDirty: false,
    });
  }, [reset]);

  const updateFileLocation = useCallback((path: string, name: string) => {
    setFileState((prev) => ({
      ...prev,
      path,
      name,
    }));
  }, []);

  const markSaved = useCallback((savedText?: string) => {
    setFileState((prev) => {
      const nextSaved = savedText !== undefined ? savedText : prev.content;
      return {
        ...prev,
        savedContent: nextSaved,
        isDirty: prev.content !== nextSaved,
      };
    });
  }, []);
```
Return `openCreatedFile`, `updateFileLocation`, `markSaved` from `useFileOps()`.

- [ ] **Step 5: Run tests, build, and Rust check**

Run:
```bash
npx vitest run src/hooks/useGeneralSettings.test.ts src/hooks/useFileOps.test.ts && npm run build && (cd src-tauri && cargo check)
```
Expected: All pass, 0 errors.

- [ ] **Step 6: Commit Task 1**

```bash
git add src-tauri/capabilities/default.json src-tauri/src/lib.rs src/test/setup.ts src/hooks/useGeneralSettings.ts src/hooks/useGeneralSettings.test.ts src/hooks/useFileOps.ts src/hooks/useFileOps.test.ts
git commit -m "feat(workspace): add Tauri fs capabilities, homeFolder setting, and in-place file ops"
```

---

### Task 2: Dia Ambient Tint Engine (`src/lib/diaTint.ts`) & Snappy Dia Motion CSS (`src/index.css`)

**Files:**
- Create: `src/lib/diaTint.ts`
- Create: `src/lib/diaTint.test.ts`
- Modify: `src/index.css`

**Interfaces:**
- Produces from `src/lib/diaTint.ts`:
  - `export interface ProfileTint { hue: number; saturation: number; intensity: number; }`
  - `export interface DiaMoodPreset { id: string; name: string; tint: ProfileTint; }`
  - `export const DIA_MOOD_PRESETS: DiaMoodPreset[]` (`Neutral`, `Skyline`, `Peach`, `Matcha`, `Lavender`, `Rose`, `Sunbeam`)
  - `export const DEFAULT_PROFILE_TINT: ProfileTint` (Skyline: `{ hue: 212, saturation: 82, intensity: 48 }`)
  - `export function normalizeTint(tint: Partial<ProfileTint>): ProfileTint`
  - `export function tintSwatchColor(tint: ProfileTint, baseTheme?: Theme): string`
  - `export function computeDiaThemeVars(tint: ProfileTint, baseTheme: Theme): Record<string, string>`
  - `export function applyProfileTint(tint: ProfileTint, baseTheme: Theme, target?: HTMLElement): void`
  - `export function clearProfileTint(target?: HTMLElement): void`
- Produces in `src/index.css`:
  - `--ease-spring: cubic-bezier(0.22, 1, 0.36, 1)` and `--ease-bounce: cubic-bezier(0.34, 1.56, 0.64, 1)`
  - `.dia-chrome-backdrop`, `.animate-profile-switch`, `.animate-toast-in`, `.animate-drag-chip`, `@media (prefers-reduced-motion: reduce)`

- [ ] **Step 1: Write failing tests in `src/lib/diaTint.test.ts` (TDD)**

Create `src/lib/diaTint.test.ts`:
```ts
import { describe, it, expect, beforeEach } from "vitest";
import {
  DIA_MOOD_PRESETS,
  DEFAULT_PROFILE_TINT,
  normalizeTint,
  computeDiaThemeVars,
  applyProfileTint,
  clearProfileTint,
  tintSwatchColor,
} from "./diaTint";

describe("diaTint", () => {
  beforeEach(() => {
    document.documentElement.className = "theme-light";
    clearProfileTint(document.documentElement);
  });

  it("exposes 7 curated mood presets including Neutral and Skyline", () => {
    expect(DIA_MOOD_PRESETS).toHaveLength(7);
    expect(DIA_MOOD_PRESETS.map((p) => p.name)).toEqual([
      "Neutral",
      "Skyline",
      "Peach",
      "Matcha",
      "Lavender",
      "Rose",
      "Sunbeam",
    ]);
  });

  it("normalizes out-of-range hue, saturation, and intensity values", () => {
    expect(normalizeTint({ hue: 400, saturation: 150, intensity: -10 })).toEqual({
      hue: 40,
      saturation: 100,
      intensity: 0,
    });
    expect(normalizeTint({ hue: -30, saturation: 50, intensity: 60 })).toEqual({
      hue: 330,
      saturation: 50,
      intensity: 60,
    });
  });

  it("returns empty overrides when intensity is 0 (neutral monochrome)", () => {
    expect(computeDiaThemeVars({ hue: 212, saturation: 80, intensity: 0 }, "light")).toEqual({});
    expect(computeDiaThemeVars({ hue: 22, saturation: 80, intensity: 0 }, "dark")).toEqual({});
  });

  it("computes readable theme-specific accent and ambient backdrop vars when intensity > 0", () => {
    const lightVars = computeDiaThemeVars({ hue: 22, saturation: 84, intensity: 50 }, "light");
    const darkVars = computeDiaThemeVars({ hue: 22, saturation: 84, intensity: 50 }, "dark");
    const greenVars = computeDiaThemeVars({ hue: 22, saturation: 84, intensity: 50 }, "green");

    expect(lightVars["--accent"]).toMatch(/^hsl\(22,\s*\d+%,\s*46%\)$/);
    expect(darkVars["--accent"]).toMatch(/^hsl\(22,\s*\d+%,\s*64%\)$/);
    expect(greenVars["--accent"]).toMatch(/^hsl\(22,\s*\d+%,\s*40%\)$/);
    expect(lightVars["--dia-ambient-bg"]).toContain("radial-gradient");
    expect(darkVars["--dia-ambient-bg"]).toContain("radial-gradient");
    expect(lightVars["--glass-bg"]).toContain("color-mix");
    expect(lightVars["--bg-editor"]).toBeUndefined();
  });

  it("applyProfileTint sets inline CSS vars without modifying documentElement.className and clears at intensity 0", () => {
    applyProfileTint(DEFAULT_PROFILE_TINT, "light", document.documentElement);
    expect(document.documentElement.className).toBe("theme-light");
    expect(document.documentElement.style.getPropertyValue("--accent")).toContain("hsl(");
    expect(document.documentElement.style.getPropertyValue("--dia-ambient-bg")).toContain("radial-gradient");

    applyProfileTint({ hue: 212, saturation: 0, intensity: 0 }, "light", document.documentElement);
    expect(document.documentElement.className).toBe("theme-light");
    expect(document.documentElement.style.getPropertyValue("--accent")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--dia-ambient-bg")).toBe("");
  });

  it("returns crisp swatch preview colors", () => {
    expect(tintSwatchColor({ hue: 212, saturation: 0, intensity: 0 }, "light")).toBe("#007AFF");
    expect(tintSwatchColor({ hue: 212, saturation: 0, intensity: 0 }, "dark")).toBe("#0A84FF");
    expect(tintSwatchColor({ hue: 264, saturation: 74, intensity: 48 }, "light")).toContain("hsl(264");
  });
});
```

- [ ] **Step 2: Run test to confirm RED failure**

Run:
```bash
npx vitest run src/lib/diaTint.test.ts
```
Expected: FAIL (`./diaTint` not found).

- [ ] **Step 3: Implement `src/lib/diaTint.ts` and add Dia motion & backdrop rules to `src/index.css`**

Create `src/lib/diaTint.ts` with all exported types, `DIA_MOOD_PRESETS`, `DEFAULT_PROFILE_TINT`, `normalizeTint`, `tintSwatchColor`, `computeDiaThemeVars`, `applyProfileTint`, and `clearProfileTint` (managing `DIA_CSS_VAR_KEYS = ["--accent", "--accent-soft", "--selection-bg", "--dia-ambient-bg", "--glass-bg", "--glass-bg-strong", "--glass-border"]`).

In `src/index.css`:
- Add `--ease-spring: cubic-bezier(0.22, 1, 0.36, 1);` and `--ease-bounce: cubic-bezier(0.34, 1.56, 0.64, 1);` to `:root`.
- Add inside `@layer components`:
```css
  .dia-chrome-backdrop {
    background: var(--dia-ambient-bg, var(--bg-chrome));
    transition: background 420ms var(--ease-spring);
  }
```
- Add keyframes and animation classes:
```css
@keyframes profile-switch-in {
  from {
    opacity: 0;
    transform: translateY(6px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.animate-profile-switch {
  animation: profile-switch-in 210ms var(--ease-spring) forwards;
}

@keyframes toast-slide-in {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.96);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.animate-toast-in {
  animation: toast-slide-in 220ms var(--ease-bounce) forwards;
}

@keyframes drag-chip-pop {
  from {
    opacity: 0.7;
    transform: scale(0.94) rotate(0deg);
  }
  to {
    opacity: 1;
    transform: scale(1.03) rotate(-1.5deg);
  }
}

.animate-drag-chip {
  animation: drag-chip-pop 160ms var(--ease-bounce) forwards;
}

@media (prefers-reduced-motion: reduce) {
  .dia-chrome-backdrop,
  .animate-profile-switch,
  .animate-toast-in,
  .animate-drag-chip,
  .animate-pop-enter,
  .animate-pop-exit {
    animation: none !important;
    transition: none !important;
  }
}
```
- Double-check `.zen-mode-layout .editor-container` already resets `--accent`, `--accent-soft`, `--bg-editor`, `--surface`, `--surface-subtle`, `--border`, `--border-strong`, `--glass-bg`, `--glass-bg-strong`, `--glass-border` (it does from commit `b382165`).

- [ ] **Step 4: Run tests and build**

Run:
```bash
npx vitest run src/lib/diaTint.test.ts && npm run build
```
Expected: All pass.

- [ ] **Step 5: Commit Task 2**

```bash
git add src/lib/diaTint.ts src/lib/diaTint.test.ts src/index.css
git commit -m "feat(dia): add per-profile ambient tint engine and snappy motion tokens"
```

---

### Task 3: Local `CapyEditHome` Filesystem Engine (`src/lib/workspaceFs.ts`)

**Files:**
- Create: `src/lib/workspaceFs.ts`
- Create: `src/lib/workspaceFs.test.ts`

**Interfaces:**
- Consumes: `ProfileTint`, `DEFAULT_PROFILE_TINT`, `normalizeTint` from `src/lib/diaTint.ts`.
- Produces from `src/lib/workspaceFs.ts`:
  - `export interface WorkspaceNote { path: string; name: string; title: string; projectName: string; updatedAt: number; }`
  - `export interface WorkspaceProject { name: string; path: string; notes: WorkspaceNote[]; }`
  - `export interface WorkspaceProfile { id: string; name: string; emoji: string; tint: ProfileTint; projectNames: string[]; }`
  - `export interface WorkspaceMetadata { version: 1; activeProfileId: string; activeProjectName: string; collapsedProjects: string[]; profiles: WorkspaceProfile[]; }`
  - `export interface WorkspaceSnapshot { homePath: string; metadata: WorkspaceMetadata; projects: WorkspaceProject[]; }`
  - `export interface MoveNoteResult { oldPath: string; newPath: string; newName: string; sourceProject: string; targetProject: string; }`
  - `export interface FsDriver { ... }` (exported for deterministic test injection; defaults to Tauri `plugin-fs` when `"__TAURI_INTERNALS__" in window`, else `localStorage`-backed virtual FS).
  - Pure utilities: `sanitizeEntryName`, `generateUniqueFileName`, `isPathInsideDir`, `extractReferencedAssets`, `joinPath`.
  - Operations: `resolveDefaultHomeFolder`, `loadWorkspace`, `saveWorkspaceMetadata`, `createProjectFolder`, `renameProjectFolder`, `deleteProjectFolder`, `createNoteInProject`, `renameNoteFile`, `deleteNoteFile`, `moveNoteToProject`, `readNoteContent`, `writeNoteContent`.

- [ ] **Step 1: Write failing unit tests in `src/lib/workspaceFs.test.ts` (TDD)**

Create `src/lib/workspaceFs.test.ts` testing:
1. `sanitizeEntryName` strips `/`, `\`, `:`, leading dots, `..`, collapses spaces, falls back cleanly on empty input.
2. `generateUniqueFileName` produces `Untitled.md`, `Untitled 2.md`, `Untitled 3.md` (space style) and `note (2).md` (paren style) without overwriting collisions.
3. `isPathInsideDir` correctly matches nested paths and rejects sibling prefix tricks (`/Users/me/CapyEditHome2/a.md` is NOT inside `/Users/me/CapyEditHome`).
4. `extractReferencedAssets` extracts `assets/foo.png` and `./assets/bar.jpg` from Markdown without duplicates.
5. `loadWorkspace` on an empty home directory bootstraps `General/Welcome.md` and `.capyedit.json` with a default `Personal` profile.
6. `loadWorkspace` auto-discovers an externally created folder (e.g. `Research/paper.md`) into the default profile and prunes deleted folders from metadata.
7. `createProjectFolder`, `renameProjectFolder`, `deleteProjectFolder`, `createNoteInProject`, `renameNoteFile`, `deleteNoteFile`.
8. `moveNoteToProject` moves `General/Plan.md` -> `Work/Plan.md`, deduplicates when `Work/Plan.md` already exists (`Work/Plan (2).md`), and copies referenced `assets/chart.png` into `Work/assets/chart.png` without deleting the source asset.
9. Virtual fallback driver persists across reloads via `localStorage` when running outside Tauri.

- [ ] **Step 2: Run test to verify RED failure**

Run:
```bash
npx vitest run src/lib/workspaceFs.test.ts
```
Expected: FAIL (`./workspaceFs` not found).

- [ ] **Step 3: Implement `src/lib/workspaceFs.ts`**

Implement `src/lib/workspaceFs.ts` cleanly with:
- Injectable `FsDriver` abstraction (`exists`, `mkdir`, `readDir`, `readTextFile`, `writeTextFile`, `rename`, `remove`, `copyFile`, `stat`) with two built-in implementations:
  1. `tauriFsDriver`: wraps `@tauri-apps/plugin-fs`.
  2. `createMemoryVirtualFsDriver(storageKey = "capyedit-virtual-fs-v1")`: stores dirs + text files in `localStorage` (falling back to in-memory Map if `localStorage` unavailable), used automatically whenever `typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)`.
- Default `WELCOME_CONTENT`: concise, welcoming Markdown note explaining Projects, drag-and-drop, and the Theme Dial.
- `resolveDefaultHomeFolder()`: returns `join(await homeDir(), "CapyEditHome")` in Tauri, or `"/CapyEditHome"` in virtual browser mode.
- Safe path helpers (`joinPath`, `dirName`, `baseName`, `isPathInsideDir`, `sanitizeEntryName`, `generateUniqueFileName`, `extractReferencedAssets`).
- Only lists markdown files (`.md`, `.markdown`, `.txt`) inside each project folder (ignoring hidden files like `.DS_Store` and subdirectories like `assets/`), sorted deterministically (`updatedAt` desc then `title` asc).

- [ ] **Step 4: Run tests and build**

Run:
```bash
npx vitest run src/lib/workspaceFs.test.ts && npm run build
```
Expected: All pass.

- [ ] **Step 5: Commit Task 3**

```bash
git add src/lib/workspaceFs.ts src/lib/workspaceFs.test.ts
git commit -m "feat(workspace): implement CapyEditHome filesystem engine with virtual fallback"
```

---

### Task 4: Reactive Workspace Hook (`src/hooks/useWorkspace.ts`)

**Files:**
- Create: `src/hooks/useWorkspace.ts`
- Create: `src/hooks/useWorkspace.test.ts`

**Interfaces:**
- Consumes: `workspaceFs.ts` types & operations, `ProfileTint`, `DIA_MOOD_PRESETS` from `src/lib/diaTint.ts`.
- Produces:
  - `export function useWorkspace(options: { customHomeFolder: string | null })` returning:
    - State: `homePath`, `loading`, `error`, `profiles`, `activeProfile`, `activeProfileId`, `activeProjectName`, `collapsedProjects`, `projects` (all projects), `visibleProjects` (projects belonging to `activeProfile`), `totalProjectCount`, `totalNoteCount`.
    - Actions: `refreshWorkspace`, `switchProfile`, `createProfile`, `updateProfile`, `deleteProfile`, `updateActiveProfileTint`, `setActiveProject`, `toggleProjectCollapsed`, `createProject`, `renameProject`, `deleteProject`, `createNote`, `renameNote`, `deleteNote`, `moveNote`, `readNote`, `writeNote`.

- [ ] **Step 1: Write failing unit tests in `src/hooks/useWorkspace.test.ts` (TDD)**

Create `src/hooks/useWorkspace.test.ts` verifying:
1. Initializes workspace on mount with default `Personal` profile and `General` project containing `Welcome.md`.
2. `createProfile` adds a new profile with custom emoji & tint and activates it; `updateActiveProfileTint` persists tint changes.
3. `deleteProfile` removes non-last profile, reassigns its projects safely back to the default profile (never deletes files on disk!), and refuses to delete the last remaining profile.
4. `createProject` creates a new project folder assigned to the active profile and selects it; `renameProject` and `deleteProject` update state cleanly.
5. `createNote` creates `Untitled.md` (then `Untitled 2.md`) inside the active (or specified) project and returns `{ path, name, content, projectName }`.
6. `moveNote` moves a note between projects, updates both projects' note lists, and returns `MoveNoteResult`.
7. Switching `customHomeFolder` reloads the workspace from the new folder path.
8. Window `"focus"` event refreshes the workspace silently without clobbering active profile/project selection.

- [ ] **Step 2: Run test to verify RED failure**

Run:
```bash
npx vitest run src/hooks/useWorkspace.test.ts
```
Expected: FAIL (`./useWorkspace` not found).

- [ ] **Step 3: Implement `src/hooks/useWorkspace.ts`**

Implement `src/hooks/useWorkspace.ts` using `workspaceFs.ts`:
- Debounce/coalesce `saveWorkspaceMetadata` cleanly when dragging the Theme Dial (so spinning the dial at 60fps updates React state immediately while persisting `.capyedit.json` smoothly every ~250ms).
- Guard against unmount/race conditions when `customHomeFolder` changes rapidly (monotonically increasing `loadIdRef`).
- Keep `deleteProfile` safe: any projects owned by the deleted profile are reassigned to the remaining first profile so zero user folders on disk are ever orphaned or deleted.

- [ ] **Step 4: Run tests and build**

Run:
```bash
npx vitest run src/hooks/useWorkspace.test.ts && npm run build
```
Expected: All pass.

- [ ] **Step 5: Commit Task 4**

```bash
git add src/hooks/useWorkspace.ts src/hooks/useWorkspace.test.ts
git commit -m "feat(workspace): add useWorkspace hook for profiles, projects, notes, and focus sync"
```

---

### Task 5: Playful Dia `ThemeDialPopover` & `ProfileBar` Components

**Files:**
- Create: `src/components/ThemeDialPopover.tsx`
- Create: `src/components/ThemeDialPopover.test.tsx`
- Create: `src/components/ProfileBar.tsx`
- Create: `src/components/ProfileBar.test.tsx`

**Interfaces:**
- Consumes: `Theme` from `src/hooks/useTheme.ts`, `ProfileTint`, `DIA_MOOD_PRESETS`, `tintSwatchColor` from `src/lib/diaTint.ts`, `WorkspaceProfile` from `src/lib/workspaceFs.ts`, `AnimatedPresence`.
- Produces:
  - `ThemeDialPopover` (`open`, `onClose`, `profileName`, `profileEmoji`, `tint`, `onChangeTint`, `theme`, `onSelectTheme`)
  - `ProfileBar` (`profiles`, `activeProfile`, `theme`, `onSelectTheme`, `onSwitchProfile`, `onCreateProfile`, `onUpdateProfile`, `onDeleteProfile`, `onChangeTint`)

- [ ] **Step 1: Write failing tests in `ThemeDialPopover.test.tsx` and `ProfileBar.test.tsx` (TDD)**

In `src/components/ThemeDialPopover.test.tsx`:
- Renders circular hue slider (`aria-label="Profile tint hue"`), intensity slider (`aria-label="Tint wash intensity"`), 7 mood presets (`Neutral`..`Sunbeam`), and `Light`/`Dark`/`Sage` appearance buttons.
- Clicking a mood preset (e.g. `Peach`) calls `onChangeTint` with that preset's tint.
- Changing intensity slider calls `onChangeTint` with updated `intensity`.
- Pressing `ArrowRight` / `ArrowLeft` on the hue dial adjusts `hue` by ±5° (wrapping cleanly 0..360).
- Clicking `Dark` calls `onSelectTheme("dark")`.

In `src/components/ProfileBar.test.tsx`:
- Renders active profile pill and sibling profile buttons; clicking a sibling profile calls `onSwitchProfile(id)`.
- Clicking `Customize profile tint` orb opens `ThemeDialPopover`.
- Clicking `+` (`Create profile`) opens the profile popover, entering name + picking an emoji + submitting calls `onCreateProfile`.

- [ ] **Step 2: Run tests to verify RED failure**

Run:
```bash
npx vitest run src/components/ThemeDialPopover.test.tsx src/components/ProfileBar.test.tsx
```
Expected: FAIL (components not created yet).

- [ ] **Step 3: Implement `ThemeDialPopover.tsx` and `ProfileBar.tsx`**

Implement `ThemeDialPopover.tsx`:
- Uses `.glass-pop rounded-[22px] p-4 w-[248px]` anchored smoothly above the profile bar (`AnimatedPresence origin="bottom left"`).
- Circular 144px hue wheel rendered with a crisp `conic-gradient(from 0deg, hsl(0,82%,58%), hsl(60,82%,58%), hsl(120,82%,58%), hsl(180,82%,58%), hsl(240,82%,58%), hsl(300,82%,58%), hsl(360,82%,58%))` ring mask + tactile floating glass puck positioned via `cos/sin` at radius `58px`.
- Pointer capture drag computes angle `((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360` (so `0°` sits cleanly at 12 o'clock) and if `intensity === 0`, bumps intensity to `45` automatically when spinning the hue wheel so the user immediately sees live color.
- Center glowing medallion shows `profileEmoji` with soft colored aura.
- Intensity slider (`.macos-range`), 7 mood preset pills with glowing color dots, and compact 3-way `Light / Dark / Sage` row (`aria-pressed`).

Implement `ProfileBar.tsx`:
- Compact pinned bottom dock inside the left sidebar (`px-2.5 py-2 border-t border-border flex items-center gap-1.5 relative`).
- Active profile chip (emoji + truncated name + subtle `bg-accent-soft text-accent`), sibling profile dot buttons (`title={p.name}`), `+` button opening a Liquid Glass **New / Manage Profile** popover (name input, 8 emoji chips, preset color dots, and delete button for profiles when `profiles.length > 1`), and glowing circular **Theme Dial** orb (`aria-label="Customize profile tint"`).
- Closes popovers cleanly on outside `mousedown` or `Escape`.

- [ ] **Step 4: Run tests and build**

Run:
```bash
npx vitest run src/components/ThemeDialPopover.test.tsx src/components/ProfileBar.test.tsx && npm run build
```
Expected: All pass.

- [ ] **Step 5: Commit Task 5**

```bash
git add src/components/ThemeDialPopover.tsx src/components/ThemeDialPopover.test.tsx src/components/ProfileBar.tsx src/components/ProfileBar.test.tsx
git commit -m "feat(dia): add interactive ThemeDialPopover and ProfileBar components"
```

---

### Task 6: `ProjectTree` with Pointer-Driven Drag & Drop + Unified Dia `Sidebar`

**Files:**
- Create: `src/components/ProjectTree.tsx`
- Create: `src/components/ProjectTree.test.tsx`
- Modify: `src/components/Sidebar.tsx`
- Modify: `src/components/Sidebar.test.tsx`

**Interfaces:**
- Consumes: `WorkspaceProject`, `WorkspaceNote`, `WorkspaceProfile` from `src/lib/workspaceFs.ts`, `ProfileBar` from `src/components/ProfileBar.tsx`, `Theme` from `src/hooks/useTheme.ts`.
- Produces:
  - `ProjectTree` component with pointer-event drag-and-drop (`data-project-drop-target`, `data-testid="drag-note-chip"`, `data-drop-active`).
  - `SidebarWorkspaceProps` exported from `src/components/Sidebar.tsx`, accepted as optional `workspace?: SidebarWorkspaceProps` on `SidebarProps`.

- [ ] **Step 1: Write failing tests in `ProjectTree.test.tsx` and extend `Sidebar.test.tsx` (TDD)**

In `src/components/ProjectTree.test.tsx`:
1. Renders projects and notes cleanly (hiding `.md` extension) and highlights `currentFilePath`.
2. Clicking `+` (`New project`) reveals inline input; typing `"Design"` + pressing Enter calls `onCreateProject("Design")`.
3. Clicking a project's `+` button calls `onCreateNote(project.name)`.
4. Double-clicking a note opens inline rename input; typing `"Roadmap"` + pressing Enter calls `onRenameNote(note.path, "Roadmap")`.
5. Pointer-event drag-and-drop: `pointerDown` on `"Welcome"` in `"General"` -> `pointerMove` (>5px) over `"Work"` project's mocked bounding rect shows `drag-note-chip` and highlights `"Work"` (`data-drop-active="true"`) -> `pointerUp` calls `onMoveNote(note, "Work")`.
6. Pressing `Escape` during drag cancels cleanly without calling `onMoveNote`.

In `src/components/Sidebar.test.tsx`:
- Keep ALL existing tests untouched (they render `<Sidebar />` without `workspace`, verifying backward compatibility).
- Add a new `describe("Sidebar with Dia workspace", ...)` test verifying that when `workspace` is passed, `ProjectTree`, collapsible `Outline` drawer, and `ProfileBar` all render together cleanly.

- [ ] **Step 2: Run tests to verify RED failure**

Run:
```bash
npx vitest run src/components/ProjectTree.test.tsx src/components/Sidebar.test.tsx
```
Expected: FAIL (`ProjectTree` not found / `workspace` prop not wired in `Sidebar`).

- [ ] **Step 3: Implement `ProjectTree.tsx` and upgrade `Sidebar.tsx`**

Implement `ProjectTree.tsx`:
- Header row: active profile badge (`emoji` + `name`), quick `+` New Note button (`title="New note in active project"`), and FolderPlus New Project button (`title="New project"`).
- Inline New Project form (auto-focused input, Enter commits, Escape cancels).
- Project folders list:
  - Each project wrapper carries `data-project-drop-target={project.name}` and `data-drop-active={isDropTarget ? "true" : undefined}`.
  - Spring-animated `ChevronRight` rotating 90° when expanded (`transition-transform duration-150`).
  - Active project accent dot + folder name + note count pill (`tabular-nums`).
  - Hover action icons: `+` (`New note in ${project.name}`), rename (pencil), delete (two-step confirm).
  - Notes list: each note button handles click (`onSelectNote`), double-click inline rename, hover delete two-step confirm, and `onPointerDown` for drag start.
- Pointer Drag Manager (inside `ProjectTree.tsx`):
  - Tracks `{ note, startX, startY, x, y, active }` in ref/state.
  - On `window` `pointermove`: once `Math.hypot(dx, dy) > 5`, sets `active: true`, suppresses click after drop (`suppressClickRef`), hit-tests all `[data-project-drop-target]` elements using `getBoundingClientRect()`, highlights hovered target project (if different from `note.projectName`), and auto-expands collapsed targets after `400ms` hover.
  - Renders fixed floating Liquid Glass chip (`data-testid="drag-note-chip"`, `glass-pop animate-drag-chip rounded-xl px-3 py-1.5 shadow-xl pointer-events-none fixed z-[90]`) at `(x + 12, y - 12)`.
  - On `window` `pointerup`: if `active && dropTarget && dropTarget !== note.projectName`, calls `onMoveNote(note, dropTarget)`.
  - On `window` `keydown` (`Escape`): cancels drag cleanly.

Update `src/components/Sidebar.tsx`:
- Export `SidebarWorkspaceProps` and add optional `workspace?: SidebarWorkspaceProps` to `SidebarProps`.
- When `workspace` is undefined: render the existing Recent Files + Outline layout unchanged.
- When `workspace` is provided:
  - Top/middle scrollable workspace area (`flex-1 min-h-0 overflow-y-auto`): keyed `<div key={workspace.activeProfile.id} className="animate-profile-switch">` containing `<ProjectTree ... />`.
  - Compact collapsible **Outline & Recent** drawer above `ProfileBar` (header toggle pill showing `Outline` + heading count badge + optional external `Recent` tab when external recent files exist; max-h-[34%] when expanded).
  - Pinned `<ProfileBar ... />` at bottom (`shrink-0`).

- [ ] **Step 4: Run tests and build**

Run:
```bash
npx vitest run src/components/ProjectTree.test.tsx src/components/Sidebar.test.tsx && npm run build
```
Expected: All pass.

- [ ] **Step 5: Commit Task 6**

```bash
git add src/components/ProjectTree.tsx src/components/ProjectTree.test.tsx src/components/Sidebar.tsx src/components/Sidebar.test.tsx
git commit -m "feat(sidebar): add Dia ProjectTree with pointer drag-and-drop and unified ProfileBar"
```

---

### Task 7: Full App Integration (Dia Backdrop, Auto-Save, Drag Toast, Settings Home Folder Picker) & Final Verification

**Files:**
- Modify: `src/components/AISettingsPanel.tsx`
- Modify: `src/components/AISettingsPanel.test.tsx`
- Modify: `src/App.tsx`
- Modify: `src/App.test.tsx`

**Interfaces:**
- Consumes: `applyProfileTint`, `clearProfileTint` (`src/lib/diaTint.ts`), `isPathInsideDir` (`src/lib/workspaceFs.ts`), `useWorkspace` (`src/hooks/useWorkspace.ts`), `SidebarWorkspaceProps` (`src/components/Sidebar.tsx`).
- Produces:
  - `AISettingsPanelProps` optional Home Folder props: `homeFolderPath?: string`, `isCustomHomeFolder?: boolean`, `projectCount?: number`, `noteCount?: number`, `workspaceError?: string | null`, `onChooseHomeFolder?: () => void`, `onResetHomeFolder?: () => void`.
  - Complete Dia + `CapyEditHome` integration inside `App.tsx`.

- [ ] **Step 1: Write failing tests in `AISettingsPanel.test.tsx` and `App.test.tsx` (TDD)**

In `src/components/AISettingsPanel.test.tsx`, add tests inside `describe("AISettingsPanel General section", ...)`:
- Displays Workspace Home Folder path (`~/CapyEditHome` or custom path), project/note counts, calls `onChooseHomeFolder` when clicking `Choose Folder…`, and shows/calls `onResetHomeFolder` when `isCustomHomeFolder` is `true`.

In `src/App.test.tsx`, add `describe("Dia Workspace & Theme Dial integration", ...)`:
- Applies active profile tint CSS custom properties (`--accent`, `--dia-ambient-bg`) to `document.documentElement.style` while keeping `document.documentElement.className` strictly `"theme-light"`.
- Clicking `New file (Cmd+N)` creates a real note in the active project (`General`) and opens it cleanly in the editor (`Untitled.md` shown in TitleBar & active in ProjectTree).
- Renders ProfileBar and Theme Dial trigger inside the sidebar and switches tint live when selecting a mood preset (`Peach`).

- [ ] **Step 2: Run tests to verify RED failure**

Run:
```bash
npx vitest run src/components/AISettingsPanel.test.tsx src/App.test.tsx
```
Expected: FAIL (Home Folder UI in Settings and workspace wiring in `App.tsx` not yet implemented).

- [ ] **Step 3: Implement Settings Home Folder picker in `AISettingsPanel.tsx` and full wiring in `App.tsx`**

In `src/components/AISettingsPanel.tsx`:
- Add optional props: `homeFolderPath`, `isCustomHomeFolder`, `projectCount`, `noteCount`, `workspaceError`, `onChooseHomeFolder`, `onResetHomeFolder`.
- At the top of General Settings card (when `homeFolderPath !== undefined`), add **Workspace Home Folder** section:
  - Folder icon + title `Workspace Home Folder` + description `Local folder storing project folders and Markdown notes (CapyEditHome/[project]/note.md).`
  - Monospace path readout pill (`title={homeFolderPath}`) + summary (`${projectCount} ${projectCount === 1 ? "project" : "projects"} · ${noteCount} ${noteCount === 1 ? "note" : "notes"}`).
  - `Choose Folder…` button (`onClick={onChooseHomeFolder}`) and conditional `Reset Default` button (when `isCustomHomeFolder && onResetHomeFolder`).
  - Error banner (`bg-red-500/10 border-red-500/25 text-red-500`) if `workspaceError` is present.

In `src/App.tsx`:
- Pull `homeFolder`, `setHomeFolder` from `useGeneralSettings()`, and `openCreatedFile`, `updateFileLocation`, `markSaved` from `useFileOps()`.
- Initialize `const workspace = useWorkspace({ customHomeFolder: homeFolder });`.
- Sync Dia tint via `useEffect`:
  ```ts
  useEffect(() => {
    if (workspace.activeProfile) {
      applyProfileTint(workspace.activeProfile.tint, theme);
    } else {
      clearProfileTint();
    }
  }, [workspace.activeProfile, theme]);
  ```
- Root container class: `h-screen flex flex-col dia-chrome-backdrop text-text-primary` (Zen Mode renders its own fixed `.zen-mode-layout` overlay unaffected).
- `handleNewWindow` (multi-window `WebviewWindow` creation) bound to `Cmd+Shift+N` and `"menu-new-window"` Tauri listener.
- `handleNewFile` (`+` / `Cmd+N` / `"menu-new"`): creates a new note in `workspace.activeProjectName` via `workspace.createNote()` and opens it via `openCreatedFile(created.path, created.name, created.content)` (focusing editor cleanly; if workspace isn't ready yet, falls back cleanly to `newFile()`).
- Gentle `800ms` debounced auto-save `useEffect`: when `fileState.path && fileState.isDirty && workspace.homePath && isPathInsideDir(fileState.path, workspace.homePath)`, writes via `workspace.writeNote(fileState.path, fileState.content)` and calls `markSaved(fileState.content)` (guarded against stale closures using a ref for latest path/content).
- `handleSaveFile`: if `fileState.path` is inside `workspace.homePath` and outside Tauri runtime, writes via `workspace.writeNote` + `markSaved`; otherwise uses existing `saveFile({ skipGC })`.
- Note open/rename/delete/move handlers:
  - Opening a workspace note reads via `workspace.readNote(note.path)` and calls `openCreatedFile(note.path, note.name, content)` (prompting only if an external non-workspace file is dirty; auto-flushing current workspace note before switching).
  - Renaming or moving a note calls `updateFileLocation(res.newPath, res.newName)` if `fileState.path === oldPath`, and moving shows a snappy `.animate-toast-in` Dia confirmation toast (`Moved "${stripExtension(note.name)}" to ${targetProject}`).
  - Deleting the currently open note resets cleanly to the next note in the project or `newFile()`.
- `handleChooseHomeFolder`: calls Tauri dialog `open({ directory: true, multiple: false, defaultPath: workspace.homePath || undefined })`; if a folder string is returned, calls `setHomeFolder(selected)`.
- Pass `workspace={sidebarWorkspaceProps}` to `<Sidebar />` and Home Folder props to `<AISettingsPanel />`.
- Upgrade notification toast to `.glass-pop rounded-full animate-toast-in` with profile-tinted accent dot (and crimson dot on errors).

- [ ] **Step 4: Run complete verification suite**

Run:
```bash
npm run test:unit && npm run build && npx oxlint src && (cd src-tauri && cargo check)
```
Expected:
- All Vitest test suites pass (0 failures).
- `tsc -b && vite build` succeeds cleanly (0 errors).
- `npx oxlint src` reports 0 errors and 0 warnings in all touched/new files.
- `cargo check` succeeds cleanly in `src-tauri` (0 warnings/errors).

- [ ] **Step 5: Commit Task 7**

```bash
git add src/components/AISettingsPanel.tsx src/components/AISettingsPanel.test.tsx src/App.tsx src/App.test.tsx
git commit -m "feat(dia): integrate CapyEditHome workspace, auto-save, ambient tinting, and Home Folder picker"
```
