# Dia Browser UX, Playful Theme Dial & Local `CapyEditHome` Workspace Design

**Date:** 2026-11-22  
**Topic:** Dia-Inspired Snappy Liquid Glass UX, Per-Profile Theme Dial Tinting, Profiles & Projects Sidebar, `CapyEditHome` Storage, Auto-Saved Project Notes & Pointer Drag-and-Drop  
**Status:** Approved  

---

## 1. Context & Design Philosophy

Building directly on the Bear + macOS Native Liquid Glass foundation (`feat/bear-macos-liquid-glass`), this feature transforms CapyEdit from a single-document editor with recent files into a **Dia Browser–inspired personal knowledge workspace**:
- **Clear, breathable layout** with Liquid Glass panels floating over a softly tinted ambient backdrop and a rock-solid untinted writing canvas.
- **Snappy, joyful motion** with spring physics transitions on profile switching, project disclosure, sidebar toggling, theme dial adjustments, drag-and-drop note moves, and stacked tinted toasts.
- **Playful per-profile Theme Dial customization** so each Profile (e.g. Personal, Work, Study) has its own living color mood.
- **Real, local Markdown folders on disk** (`CapyEditHome/[project]/note.md`) — portable, transparent, zero vendor lock-in, with instant project note creation, gentle auto-save, and smooth click-drag moving between projects.

### Scope Boundaries
- **In Scope:**
  - Per-profile Dia Ambient Tint engine (`src/lib/diaTint.ts`) + interactive **Theme Dial** popover (`src/components/ThemeDialPopover.tsx`).
  - Local filesystem workspace engine (`src/lib/workspaceFs.ts`) + React hook (`src/hooks/useWorkspace.ts`) storing projects as real folders under a configurable Home Folder (default `~/CapyEditHome`) and profile/tint metadata in `CapyEditHome/.capyedit.json`.
  - Tauri `plugin-fs` capabilities for directory scanning, creating, renaming, moving, copying assets, and removing notes/projects.
  - Modular Dia unified left sidebar: `ProjectTree.tsx` (collapsible projects, draggable notes, inline create/rename/delete), collapsible `Outline` & external `Recent` drawer, and pinned bottom `ProfileBar.tsx` (profile switcher, profile creator/editor, glowing Theme Dial orb).
  - Pointer-event drag-and-drop (`pointerdown` / `pointermove` / `pointerup`) with a floating Liquid Glass drag chip and glowing drop-target project rings (zero conflict with Tauri's external Finder file-drop listener).
  - Instant project note creation (`+` / `Cmd+N`), gentle debounced auto-save (~800ms) for workspace notes, `Cmd+Shift+N` / File → New Window preserved for multi-window users, and **Settings → General → Workspace Home Folder** picker.
  - Snappy Dia motion tokens (`--ease-spring`, `--ease-bounce`, profile cross-slide, tinted stacked toasts, `prefers-reduced-motion` support).
- **Explicitly Preserved:**
  - **Skyrim Zen Mode** (`.zen-mode-layout` keeps its parchment overrides so Dia tints never bleed into Zen Mode) and **Present Mode**.
  - Existing external file workflows (`Cmd+O`, `Cmd+Shift+S`, drag-drop files/images from Finder via `useFileDrop.ts`).
  - Existing DOM/test invariants (`document.documentElement.className === "theme-${theme}"`, `data-platform="macos-tauri"`, `TitleBar` / `StatusBar` / `AIChatSidebar` / `Sidebar` backward-compatible props & selectors, and empty initial editor state on cold mount so existing tests never break).

---

## 2. Dia Ambient Tint Engine & Playful Theme Dial

### 2.1 Profile Tint Model & CSS Computation (`src/lib/diaTint.ts`)
Each Profile stores:
```ts
export interface ProfileTint {
  hue: number;        // 0..360 degrees
  saturation: number; // 0..100 (default 74)
  intensity: number;  // 0..100 (0 = crisp neutral monochrome, 45 = calm Dia wash, 85+ = bold painterly wash)
}
```

Curated Dia Mood Presets exported from `src/lib/diaTint.ts`:
| Preset | Hue | Saturation | Intensity | Character |
|---|---|---|---|---|
| `Neutral` | 212 | 0 | 0 | Pure monochrome macOS System Blue |
| `Skyline` | 212 | 82 | 48 | Crisp Dia electric sky |
| `Peach` | 22 | 84 | 50 | Warm sunlit apricot |
| `Matcha` | 146 | 56 | 46 | Calm botanical sage-mint |
| `Lavender` | 264 | 74 | 48 | Playful soft violet |
| `Rose` | 342 | 78 | 48 | Expressive coral-rose |
| `Sunbeam` | 42 | 84 | 48 | Warm golden amber |

`computeDiaThemeVars(tint: ProfileTint, baseTheme: Theme)` computes inline CSS variables applied to `document.documentElement.style` (never mutating `className`):
- When `intensity <= 0`: clears custom overrides so the active base theme (`light`, `dark`, or `green`) renders its default monochrome/sage tokens untouched.
- When `intensity > 0`:
  - `--accent`: HSL color derived from `(hue, clamp(saturation, 42, 90), L)` where `L` is tuned per base theme for strong readability (`46%` in Light, `64%` in Dark, `40%` in Sage).
  - `--accent-soft`: translucent accent tint (`0.13` alpha Light/Sage, `0.22` alpha Dark).
  - `--selection-bg`: translucent selection highlight (`0.22` alpha Light/Sage, `0.32` alpha Dark).
  - `--dia-ambient-bg`: multi-stop soft radial + linear ambient wash layered onto the window backdrop (`.dia-chrome-backdrop`), scaling alpha smoothly with `intensity` (Light: subtle pastel radiance over `#ECEEF1`; Dark: deep atmospheric obsidian glow over `#141416`; Sage: blended botanical glow).
  - `--glass-bg`, `--glass-bg-strong`, `--glass-border`: subtle tint infusion via `color-mix(in srgb, ...)` so the floating Liquid Glass sidebar, TitleBar capsules, and popovers subtly reflect the active profile's mood, while `--bg-editor` stays **100% solid and untinted**.

### 2.2 Interactive `ThemeDialPopover.tsx`
- Triggered from the glowing color orb in `ProfileBar.tsx`, positioned cleanly above the bottom profile dock using `.glass-pop rounded-[22px]`.
- **Interactive Circular Hue Ring (148px SVG):**
  - Renders a smooth 360° hue spectrum ring (SVG / conic-gradient ring) with a floating tactile glass puck positioned at angle `hue`.
  - Pointer drag (`onPointerDown` / `onPointerMove` / `onPointerUp` with pointer capture) computes `atan2(dy, dx)` in real time to update `hue` smoothly at 60fps; keyboard ArrowLeft/ArrowRight adjusts hue by `5°` for accessibility (`role="slider"`, `aria-label="Profile tint hue"`).
  - Center medallion shows the active profile's emoji glowing softly with the selected tint.
- **Tint Wash Slider:** `.macos-range` slider (`0`–`100%`, `aria-label="Tint wash intensity"`) controlling ambient wash strength.
- **Preset Chips:** 7 tactile mood pills (`Neutral`, `Skyline`, `Peach`, `Matcha`, `Lavender`, `Rose`, `Sunbeam`) that snap hue/saturation/intensity cleanly.
- **Base Appearance Row:** Compact `Light / Dark / Sage` segmented control (`aria-pressed`) so users can pair any tint with Light, Dark, or Sage mode from the same popover.

---

## 3. Local `CapyEditHome` Storage Engine (`src/lib/workspaceFs.ts`, `src/hooks/useWorkspace.ts`)

### 3.1 Home Folder Setting & Tauri Capabilities
- **`src/hooks/useGeneralSettings.ts`:**
  - Adds `homeFolder: string | null` (`null` means use default `~/CapyEditHome`) persisted to `localStorage` key `"capyedit-home-folder"`, plus `setHomeFolder(path: string | null)`.
- **`src-tauri/capabilities/default.json`:**
  - Add `"fs:allow-read-dir"`, `"fs:allow-rename"`, `"fs:allow-exists"`, `"fs:allow-remove"`, `"fs:allow-stat"`, `"fs:allow-copy-file"` alongside existing `fs:allow-mkdir`, `fs:allow-read-text-file`, `fs:allow-write-text-file`, and `fs:scope-home-recursive`.
- **`src/test/setup.ts`:**
  - Add mocks for `readDir`, `mkdir`, `rename`, `exists`, `remove`, `stat`, `copyFile` in `@tauri-apps/plugin-fs` and `homeDir` / `join` in `@tauri-apps/api/path`.

### 3.2 On-Disk Structure & `.capyedit.json` Metadata
```text
<HomeFolder>/                    # Default: ~/CapyEditHome
  .capyedit.json                 # Workspace metadata
  General/                       # Starter project created automatically if home is empty
    Welcome.md                   # Friendly welcome note created only when initializing a brand-new empty home
  <ProjectName>/
    <NoteName>.md
    assets/                      # Local pasted/dropped images per project
```

Metadata schema (`.capyedit.json`):
```ts
export interface WorkspaceProfile {
  id: string;
  name: string;
  emoji: string;
  tint: ProfileTint;
  projectNames: string[];        // Ordered folder names belonging to this profile
}

export interface WorkspaceMetadata {
  version: 1;
  activeProfileId: string;
  activeProjectName: string;
  collapsedProjects: string[];
  profiles: WorkspaceProfile[];
}
```
- **Auto-discovery & reconciliation:** On load and window focus, `workspaceFs.ts` scans `<HomeFolder>` for non-hidden subdirectories (`!name.startsWith(".")`). Any discovered directory not listed in any profile is automatically appended to the default (first) profile's `projectNames`. Any directory removed externally in Finder is pruned from `projectNames`.
- **Sanitization & collision safety:**
  - `sanitizeEntryName(raw: string)` strips `/`, `\`, `:`, control characters, leading dots, and `..` segments, collapsing whitespace and falling back cleanly when empty.
  - `generateUniqueFileName(existingNames, baseName)` produces `Untitled.md`, `Untitled 2.md`, `Untitled 3.md`, or `<name> (2).md` on move collisions — never silently overwriting an existing note.
- **Cross-project move (`moveNoteToProject`):**
  1. Validates source exists and destination project differs from source project.
  2. Resolves collision-free destination filename inside `<HomeFolder>/<targetProject>/`.
  3. Scans the note markdown for relative `assets/<file>` references; if any exist in `<sourceProject>/assets/`, ensures `<targetProject>/assets/` exists and copies those referenced images over (safe copy so other notes in the source project referencing the same image aren't broken).
  4. Renames `<sourceProject>/<file>.md` → `<targetProject>/<destFile>.md`.
  5. Returns `{ oldPath, newPath, newName, sourceProject, targetProject }` so the hook updates the tree AND updates `fileState.path`/`fileState.name` seamlessly if that note is currently open!
- **Virtual Fallback Backend:** When `"__TAURI_INTERNALS__" in window` is false (browser preview / non-Tauri environments), `workspaceFs.ts` transparently uses a `localStorage`-backed virtual FS (`capyedit-virtual-fs-v1`) implementing the exact same async interface, so profiles, projects, notes, renames, and drag-moves work seamlessly everywhere.

### 3.3 Instant Project Notes & Gentle Auto-Save (`src/hooks/useWorkspace.ts`, `src/hooks/useFileOps.ts`, `src/App.tsx`)
- **`useFileOps.ts` additions:**
  - `openCreatedFile(path: string, name: string, content: string)`: loads a newly created project note cleanly into `fileState` (resets plain-text history, increments `docSessionId`, `isDirty: false`).
  - `updateFileLocation(path: string, name: string)`: updates `fileState.path` and `fileState.name` **in-place without resetting `docSessionId` or ProseMirror undo history** when the currently open note is moved or renamed in the sidebar!
- **New Note (`+` / `Cmd+N` / `File → New`):**
  - When a workspace is ready, creates a fresh `.md` file inside `activeProjectName` (e.g. `Untitled.md` / `Untitled 2.md`), writes empty starter content to disk, refreshes the project's note list, and opens it immediately in the current window.
  - Preserves multi-window creation under **`Cmd+Shift+N`** (and adds `New Window` to the macOS File menu in `src-tauri/src/lib.rs`).
- **Gentle Auto-Save:**
  - When `fileState.path` is inside the active `homeFolder` and `fileState.isDirty` is true, `App.tsx` schedules a debounced `800ms` auto-save via `writeTextFile` (skipping image GC during typing auto-saves; explicit `Cmd+S` runs immediate save + image GC).
  - External files opened via `Cmd+O` from outside `homeFolder` do NOT auto-save; they keep explicit `Cmd+S` manual save and dirty-close prompts.
- **Cold Mount Invariant:** On initial mount, `useWorkspace` loads/initializes `CapyEditHome` into the sidebar without overwriting the initial blank `"Untitled"` editor buffer — preserving fast startup and existing `App.test.tsx` / `basic.spec.ts` startup invariants.

---

## 4. Dia Unified Left Sidebar, Pointer Drag & Drop & Snappy Motion

### 4.1 Component Decomposition
1. **`src/components/ProjectTree.tsx`:**
   - Top bar: active profile emoji + name, `+` New Note button (`title="New note in current project"`), and FolderPlus New Project button (`title="New project"`).
   - Inline **New Project** creator row: opens smoothly in place with text input + Enter/Escape handling.
   - **Project Folders:** Collapsible sections with rotating spring chevron, tinted dot indicator, project name, note count pill, hover `+` (new note directly in that project), and hover rename/delete actions (confirming before deleting a non-empty project).
   - **Note Rows:** Clean rounded pills showing stripped title (`Welcome`, `Meeting Notes`), active tinted fill (`bg-accent-soft text-accent font-medium`) when `note.path === currentFilePath`, double-click inline rename (updates filename on disk + updates open `fileState`), and hover delete button with two-step confirm.
   - **Pointer-Event Drag & Drop:**
     - `onPointerDown` on a note records pointer start `(x, y)` and note info.
     - Moving `> 5px` enters drag mode: renders a fixed portal/overlay **Liquid Glass drag chip** (`glass-pop rounded-xl px-3 py-1.5 shadow-xl pointer-events-none`) following `(clientX + 12, clientY - 12)` with playful spring tilt (`rotate(-1.5deg) scale(1.03)`).
     - Hit-tests `[data-project-drop-target]` elements under `(clientX, clientY)` using bounding rects (`getBoundingClientRect`), illuminating the hovered target project with `ring-2 ring-accent bg-accent-soft/70 scale-[1.01]` and auto-expanding collapsed target projects after `400ms` hover.
     - `onPointerUp` over a different project invokes `onMoveNote(note, targetProject)` and shows a Dia confirmation toast (`Moved "Note" to TargetProject`). Releasing elsewhere or pressing `Escape` cancels cleanly.
2. **`src/components/ProfileBar.tsx`:**
   - Pinned at the bottom of the left Liquid Glass sidebar with a crisp hairline top divider.
   - Displays interactive profile pills/dots (active profile expanded with emoji + name; sibling profiles as compact tinted emoji dots with tooltip) — clicking switches profiles smoothly.
   - `+` button opens a compact Liquid Glass **New / Edit Profile** popover (name input, curated emoji picker row, initial tint preset picker, delete profile option when >1 profile exists).
   - Glowing circular **Theme Dial** orb button (`aria-label="Customize profile tint"`, styled with a subtle conic/radial glow matching the active profile tint) toggles `ThemeDialPopover`.
3. **`src/components/Sidebar.tsx` (Unified Container):**
   - When `workspace` props are provided (from `App.tsx`):
     - Top/middle (`flex-1 min-h-0 overflow-y-auto`): `ProjectTree` wrapped in a keyed `animate-profile-switch` container so switching profiles triggers Dia's crisp spring cross-slide!
     - Collapsible compact **Outline & Recent** drawer right above `ProfileBar`: toggleable header pill (`Outline` count badge + `Recent` external files when present) — defaults open cleanly or compact so headings remain effortlessly accessible.
     - Bottom pinned: `ProfileBar`.
   - When `workspace` props are omitted (existing standalone tests like `Sidebar.test.tsx`): renders the existing Recent Files + Outline view seamlessly so zero existing tests break.

### 4.2 Snappy Dia Motion System (`src/index.css`)
- Spring timing tokens:
  - `--ease-spring: cubic-bezier(0.22, 1, 0.36, 1)`
  - `--ease-bounce: cubic-bezier(0.34, 1.56, 0.64, 1)`
- Animations:
  - `.dia-chrome-backdrop`: `background: var(--dia-ambient-bg, var(--bg-chrome)); transition: background 420ms var(--ease-spring);`
  - `@keyframes profile-switch-in`: crisp `180ms` translate + scale + opacity settle when switching profiles.
  - `@keyframes toast-slide-in`: snappy upward spring entry for Dia tinted toast notifications.
  - `@keyframes drag-chip-pop`: subtle playful lift (`scale(0.95) -> scale(1.03) rotate(-1.5deg)`) when picking up a note.
  - Smooth sidebar presence transitions (`transition-all duration-200` with `var(--ease-spring)`).
  - `@media (prefers-reduced-motion: reduce)` disables transform/spring animations cleanly.

---

## 5. Settings Home Folder Picker (`src/components/AISettingsPanel.tsx`)

- In **Settings → General**, add a **Workspace Home Folder** row right at the top of the General card:
  - Displays the resolved Home Folder path (monospace subtle pill, truncated with full path in `title`) and live summary (`N projects · M notes`).
  - **Choose Folder…** button (calls Tauri `open({ directory: true, multiple: false })` via callback `onChooseHomeFolder`) to pick a custom folder.
  - **Reset Default** button (shown when a custom path is active) returning to `~/CapyEditHome`.
  - Inline error notice if workspace initialization fails for an inaccessible directory.

---

## 6. Testing & Verification Strategy

1. **New Unit Tests:**
   - `src/lib/diaTint.test.ts`: preset definitions, `intensity === 0` clearing overrides, Light/Dark/Sage contrast-tuned `--accent` & `--dia-ambient-bg` outputs, `applyProfileTint` DOM style updates without touching `className`.
   - `src/lib/workspaceFs.test.ts`: `sanitizeEntryName`, `generateUniqueFileName` collision handling, initializing empty home folder (`General/Welcome.md` + `.capyedit.json`), auto-discovering Finder folders, creating/renaming/deleting projects & notes, cross-project `moveNoteToProject` (collision suffixing + copying referenced `assets/`), virtual fallback FS.
   - `src/hooks/useWorkspace.test.ts`: profile CRUD & tint persistence, project CRUD, active project switching, instant note creation, cross-project move returning updated path, Home Folder switching.
   - `src/components/ThemeDialPopover.test.tsx`: hue slider/dial keyboard & pointer updates, intensity slider, mood preset buttons, Light/Dark/Sage base switcher.
   - `src/components/ProjectTree.test.tsx`: creating projects inline, creating notes in specific project, clicking notes, double-click inline rename, pointer-event drag & drop moving a note from Project A to Project B (and cancelling on Escape / same project).
   - `src/components/ProfileBar.test.tsx`: switching profiles, creating a new profile with emoji, opening Theme Dial.
2. **Updated Existing Tests:**
   - `src/components/AISettingsPanel.test.tsx`: Workspace Home Folder path display, Choose Folder & Reset Default callbacks.
   - `src/hooks/useFileOps.test.ts`: `openCreatedFile` and `updateFileLocation` preserving session ID / updating path in place.
   - `src/App.test.tsx` & `src/components/Sidebar.test.tsx`: verify all existing tests continue passing + add integration coverage for workspace note creation and profile tint application.
3. **Full Verification Gates:**
   - `npm run test:unit` (all Vitest test suites passing)
   - `npm run build` (`tsc -b && vite build`, zero TypeScript errors)
   - `npx oxlint src` (zero errors / zero warnings in touched files)
   - `cd src-tauri && cargo check` (zero Rust warnings/errors)
