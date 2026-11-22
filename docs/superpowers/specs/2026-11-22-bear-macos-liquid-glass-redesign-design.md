# Bear + macOS Native Liquid Glass UI Redesign

**Date:** 2026-11-22  
**Topic:** Full Workspace Visual & Native macOS Shell Redesign (Bear Editorial × macOS Tahoe Liquid Glass)  
**Status:** Approved  

---

## 1. Context & Design Philosophy

CapyEdit is a fast, native Tauri v2 Markdown editor for macOS. Currently, its UI uses a standard OS titlebar stacked above a flat 40px web toolbar, edge-to-edge border-divided panes, a full-width editor canvas, and only two themes (`light` with generic blue accents and `green`).

This redesign elevates CapyEdit to feel unmistakably **macOS-native and Bear-inspired**: **strong, solid, and clean** — using macOS Tahoe Liquid Glass for navigation chrome and floating controls while keeping the writing surface rock-solid and razor-legible.

**Core principle:** *Solid where you read and write; Liquid Glass where you navigate and act.*

### Scope Boundaries
- **In Scope:**
  - Native macOS unified overlay titlebar (`TitleBarStyle::Overlay`) via Tauri public APIs (no `macos-private-api`).
  - Expanded 3-theme system: **Light** (macOS Monochrome + System Blue), **Dark** (Obsidian Graphite + Dark System Blue), and **Sage Green** (upgraded botanical architectural palette).
  - Semantic CSS material & color tokens (Liquid Glass chrome, solid paper canvas, hover/active state tokens).
  - Unified 52px `TitleBar` with grouped Liquid Glass pill capsules.
  - Floating rounded Tahoe Liquid Glass left `Sidebar` (Recent Files + Outline) and right `AIChatSidebar`.
  - Solid rounded paper sheet editor container with a centered 740px Bear editorial writing column, Bear-inspired typography, subtle left-margin `H1`/`H2`/`H3` cues, and polished rich blocks (task lists, blockquotes, inline code, obsidian code blocks, tables, Mermaid Dark/Light/Green diagrams, image overlays).
  - Chrome-integrated slim `StatusBar`, unified Liquid Glass popovers (`FindReplaceBar`, `AIEditToolbar`, `SlashCommandMenu`, `LinkMenu`, `TableContextMenu`, `TableToolbar`, toasts, drag-drop overlay), macOS System Settings–style `AISettingsPanel` sheet, `ShortcutsHelp`, and `AboutDialog`.
- **Explicitly Preserved (Unchanged Visually):**
  - **Skyrim Zen Mode** (`.zen-mode-layout`, `SkyrimCompass`, `SkyrimFiligreeCorner`, Zen HUD, `AIEditToolbar` when `isZenMode={true}`).
  - **Present Mode** (`PresentMode.tsx` — only widens its `theme` prop type to `"light" | "dark" | "green"` so TypeScript compiles cleanly with Dark Mode).

---

## 2. Visual System, Themes & Material Tokens (`src/index.css`, `src/hooks/useTheme.ts`)

### 2.1 Theme Expansion (`useTheme.ts`)
- Change `Theme` type from `"light" | "green"` to `"light" | "dark" | "green"` (exported as `export type Theme = "light" | "dark" | "green"`).
- Default remains `"light"`; persistence key remains `"capyedit-theme"`.
- Add `setTheme(theme: Theme)` alongside `toggleTheme()` (which cycles `light -> dark -> green -> light`).
- On theme change:
  1. Preserve existing `document.documentElement.className` convention (`theme-light`, `theme-dark`, `theme-green`) while keeping macOS platform detection on `data-platform="macos-tauri"` on `<html>`, so `document.documentElement.className` remains strictly `theme-${theme}` for full compatibility with existing tests (`expect(document.documentElement.className).toBe("theme-light")`).
  2. Set `document.documentElement.style.colorScheme = theme === "dark" ? "dark" : "light"` so native scrollbars and form widgets match.
  3. Best-effort sync native Tauri window appearance via `getCurrentWebviewWindow().setTheme(theme === "dark" ? "dark" : "light").catch(() => {})` (requires `core:window:allow-set-theme` in `src-tauri/capabilities/default.json`).

### 2.2 Semantic Color & Liquid Glass Token Matrix
All themes define consistent tokens in `src/index.css` and expose them via Tailwind `@theme`:

| Token | Light (Default) | Dark (Obsidian Graphite) | Sage Green (Upgraded) |
|---|---|---|---|
| `--bg-chrome` (window backdrop) | `#ECEEF1` | `#141416` | `#E4EDE5` |
| `--bg-primary` (base UI fill) | `#F5F6F8` | `#1C1C1F` | `#EDF4EE` |
| `--bg-editor` (solid paper canvas) | `#FFFFFF` | `#1C1C1F` | `#F7FBF7` |
| `--bg-sidebar` (sidebar base) | `rgba(255,255,255,0.78)` | `rgba(36,36,40,0.74)` | `rgba(247,252,247,0.80)` |
| `--surface` (elevated solid card/thumb) | `#FFFFFF` | `#28282D` | `#FFFFFF` |
| `--surface-subtle` (inset field/card) | `#F2F4F7` | `#232327` | `#EAF2EB` |
| `--text-primary` | `#1D1D1F` | `#F2F2F5` | `#1B2A1E` |
| `--text-secondary` | `#48484D` | `#C7C7CE` | `#394D3E` |
| `--text-muted` | `#6E6E73` | `#92929A` | `#536857` |
| `--accent` | `#007AFF` | `#0A84FF` | `#2D8A4E` |
| `--accent-soft` | `rgba(0,122,255,0.12)` | `rgba(10,132,255,0.20)` | `rgba(45,138,78,0.13)` |
| `--border` | `rgba(15,23,42,0.09)` | `rgba(255,255,255,0.10)` | `rgba(27,42,30,0.11)` |
| `--border-strong` | `rgba(15,23,42,0.14)` | `rgba(255,255,255,0.16)` | `rgba(27,42,30,0.18)` |
| `--hover-bg` | `rgba(15,23,42,0.045)` | `rgba(255,255,255,0.07)` | `rgba(27,42,30,0.055)` |
| `--active-bg` | `rgba(15,23,42,0.08)` | `rgba(255,255,255,0.12)` | `rgba(27,42,30,0.095)` |
| `--hermes` | `#7C3AED` | `#A78BFA` | `#7C3AED` |

### 2.3 Liquid Glass Surface Utility Classes (`src/index.css`)
- **`.liquid-glass-capsule`**: Pill toolbar groups (`rounded-full`, `backdrop-filter: blur(24px) saturate(180%)`, translucent tinted fill, `1px solid var(--glass-border)`, `box-shadow: inset 0 1px 0 var(--glass-specular), 0 1px 2px rgba(0,0,0,0.05), 0 4px 12px rgba(0,0,0,0.04)`).
- **`.liquid-glass-panel`**: Floating inset sidebars (`rounded-[16px]`, `backdrop-filter: blur(28px) saturate(180%)`, crisp refractive rim border, inset specular top highlight, ambient elevation shadow).
- **`.glass-pop`** (upgraded): Floating menus, Find/Replace bar, AI Edit toolbar, Slash menu, and dialogs (`backdrop-filter: blur(28px) saturate(190%)`, higher opacity for crisp legibility over prose, specular top edge, layered shadow).
- **`.editor-sheet`**: Solid elevated paper container (`bg-bg-editor`, `rounded-[16px]`, `border border-border`, subtle elevation shadow) so text never sits on top of blurred chrome.
- Replace hardcoded `hover:bg-black/5`, `bg-black/5`, `bg-black/[0.03]` utilities across redesigned components with theme-aware `hover:bg-hover-bg`, `bg-hover-bg`, `active:bg-active-bg` so Dark Mode has zero muddy/invisible hover states.

---

## 3. Native macOS Window Shell & Navigation Chrome

### 3.1 Tauri Native macOS Overlay Window (`src-tauri/src/lib.rs`, `src-tauri/capabilities/default.json`, `src/App.tsx`)
- In `src-tauri/src/lib.rs`, introduce a helper `configure_window_builder` used by both `create_blank_window` and `open_file`:
  - `#[cfg(target_os = "macos")]` apply:
    - `.title_bar_style(tauri::TitleBarStyle::Overlay)`
    - `.hidden_title(true)`
    - `.traffic_light_position(tauri::LogicalPosition::new(16.0, 20.0))`
- In `src/App.tsx` (`handleNewFile`), pass the matching macOS options to `new WebviewWindow(...)`:
  - `titleBarStyle: "Overlay"`, `hiddenTitle: true`, `trafficLightPosition: { x: 16, y: 20 }`.
- In `src-tauri/capabilities/default.json`, add `"core:window:allow-start-dragging"` and `"core:window:allow-set-theme"`.
- In `src/main.tsx` (or `App.tsx` mount effect), detect macOS Tauri runtime (`typeof window !== "undefined" && "__TAURI_INTERNALS__" in window && /Mac/i.test(navigator.platform || navigator.userAgent)`) and set `document.documentElement.dataset.platform = "macos-tauri"`.
- CSS selector `[data-platform="macos-tauri"] .macos-traffic-inset` adds `padding-left: 82px` to the TitleBar left group so macOS traffic lights sit cleanly inside the 52px unified bar without adding dead empty space in browser/Playwright environments.

### 3.2 Unified 52px `TitleBar.tsx`
- Height `h-[52px]`, sits directly on `--bg-chrome`, carries `data-tauri-drag-region` on the outer bar and center spacer so users can drag or double-click to zoom the window anywhere between capsules.
- **Left Group** (with `.macos-traffic-inset` spacing):
  - **Capsule 1 (`.liquid-glass-capsule`, `h-8 px-1`):** Sidebar toggle (`PanelLeft`, System Blue active pill when open), subtle hairline divider, New (`Plus`), Open (`FolderOpen`), Save (`Save`), Export dropdown (`FileDown` -> Liquid Glass menu for PDF / Word / PowerPoint).
  - **Capsule 2 (`.liquid-glass-capsule`, `h-8 px-1`):** Present (`Presentation`), Zen Mode (`Focus`).
- **Center Title** (draggable, `pointer-events-none` on wrapper so dragging works across it):
  - Clean Bear-style document title: subtle `FileText` icon (`13px`), crisp `13px` semibold filename (`tracking-[-0.01em]`), dirty indicator dot `●` in System Blue (`text-accent`).
- **Right Group:**
  - **Segmented Visual | Source Pill** (`.liquid-glass-capsule`, `h-8 p-0.5`, shown when `canToggleSource`): Elevated active thumb retains `bg-surface` class (preserving `TitleBar.test.tsx` assertions) with crisp shadow and `text-text-primary font-medium`.
  - **Tools Capsule** (`.liquid-glass-capsule`, `h-8 px-1`): AI Assistant toggle (`Sparkles`, `text-accent bg-accent-soft` when `aiPanelOpen`), hairline divider, Settings popover button (`Settings`).
  - **Settings Dropdown Menu** (`.glass-pop rounded-2xl`): Includes a compact 3-button **Light / Dark / Sage** quick theme switcher row at the top, divider, **Settings** (`⌘,`), and **Keyboard Shortcuts** (`⌘?`). All existing `title` attributes and menu labels are preserved for tests and accessibility.

### 3.3 Floating Tahoe Liquid Glass `Sidebar.tsx`
- Rendered inside `App.tsx` as a floating inset `<aside>` (`w-[244px] my-0 mb-2 ml-2.5 rounded-[16px] liquid-glass-panel overflow-hidden flex flex-col shrink-0`).
- **Recent Files Section:**
  - Crisp `11px` uppercase/tracked section header (`Recent`) with hover-revealed `Clear all` / `Clear?` confirmation pill.
  - Rows (`rounded-[10px] mx-2 px-2.5 py-2`): Bear-style subtle file icon badge, `13px` medium-semibold filename (extension stripped), `11px` muted relative timestamp, active highlight pill (`bg-accent-soft text-accent`) when `file.path === currentFilePath` (pass `currentFilePath={fileState.path}` from `App.tsx`), and smooth hover-reveal remove `×` button.
  - Preserves `Show all (N more)` / `Show less` behavior and `maxVisibleRecent`.
- **Outline Section:**
  - Clean hairline divider, `Outline` section header, scrollable heading tree.
  - Visual level hierarchy: `H1` (`font-semibold text-text-primary`), `H2` (`font-medium text-text-secondary`), `H3–H6` (`text-text-muted text-[12.5px]`) with crisp indentation (`10 + (level - 1) * 12` px) and subtle vertical left guide line for nested levels.
  - Clicking a heading scrolls smoothly within the editor scroll container (`scrollRef` or `.overflow-y-auto` ancestor) instead of `window.scrollTo`, so outline jumps work reliably inside the inset sheet.

---

## 4. Bear Editorial Canvas, Typography & Prose Blocks

### 4.1 Solid Rounded Paper Sheet & Measure (`App.tsx`, `Editor.tsx`, `useWysiwygEditor.ts`, `RawProseMirrorEditor.tsx`, `SourceCodeEditor.tsx`)
- In normal mode (`!zenMode`), `<main>` is a solid rounded sheet (`flex-1 flex overflow-hidden min-w-0 mx-2.5 mb-2 rounded-[16px] editor-sheet relative`).
- **WYSIWYG (`useWysiwygEditor.ts` + `Editor.tsx`):**
  - Centered Bear reading/writing measure via ProseMirror root class: `prose prose-sm max-w-[740px] mx-auto w-full focus:outline-none min-h-full px-12 pt-10 pb-24 bear-prose` (note: keep non-`font-mono` class invariant checked by `App.test.tsx`).
- **Raw Markdown (`RawProseMirrorEditor.tsx`):**
  - Centered monospace column: `prose prose-sm max-w-[820px] mx-auto w-full focus:outline-none min-h-full px-10 pt-8 pb-24 font-mono text-[13.5px] leading-[1.7] whitespace-pre` (horizontal scroll enabled on outer wrapper so unwrapped lines never clip).
- **Code/Data Source (`SourceCodeEditor.tsx`):**
  - Remains full-width inside the solid rounded sheet with refined padding (`p-6`), plus full Light, Dark (Xcode Dark–inspired), and Sage Green `.hljs-*` syntax palettes in `src/index.css`.

### 4.2 Bear-Inspired Typography & Rich Blocks (`src/index.css`, `CodeBlockView.tsx`, `MermaidNodeView.tsx`, `ImageView.tsx`, `src/lib/mermaid.ts`)
- **Typography Stack:**
  - Body: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", sans-serif`, `15.5px` (`0.96875rem`), line-height `1.75`, color `var(--text-primary)`.
  - Headings: `-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", sans-serif` with tight optical tracking:
    - `h1`: `2rem`, `font-weight: 700`, `letter-spacing: -0.03em`, `line-height: 1.2`, `margin: 1.75rem 0 0.75rem`.
    - `h2`: `1.45rem`, `font-weight: 650`, `letter-spacing: -0.02em`, `line-height: 1.28`, `margin: 1.5rem 0 0.6rem`.
    - `h3`: `1.18rem`, `font-weight: 600`, `letter-spacing: -0.015em`, `line-height: 1.35`, `margin: 1.25rem 0 0.5rem`.
    - `h4`–`h6`: crisp weight progression down to uppercase tracked `h6`.
- **Signature Bear Margin Heading Markers:**
  - On `.bear-prose h1`, `h2`, `h3` (scoped outside `.zen-mode-layout` and hidden below `760px` container width via media query), render subtle monospaced `H1` / `H2` / `H3` margin cues via `::before` (`position: absolute; left: -2.1rem; font-size: 0.65rem; font-weight: 600; font-family: "SF Mono", ui-monospace, monospace; color: var(--text-muted); opacity: 0.35; transition: opacity 0.15s;`), brightening to `opacity: 0.75; color: var(--accent)` on heading hover.
- **Task Checkboxes:**
  - Styled macOS rounded checkboxes (`appearance: none`, `17px × 17px`, `border-radius: 5px`, `1.5px solid var(--border-strong)`, smooth checked state filled with `var(--accent)` + crisp SVG checkmark data-URI), keeping alignment with first line of nested lists.
- **Blockquotes:**
  - `border-left: 3px solid var(--accent)`, subtle `background: var(--surface-subtle)`, `border-radius: 0 10px 10px 0`, `padding: 0.65rem 1rem`, crisp secondary ink (`var(--text-secondary)`).
- **Inline Code:**
  - `background: var(--surface-subtle)`, `border: 1px solid var(--border)`, `border-radius: 6px`, `padding: 0.12rem 0.4rem`, `font-size: 0.86em`.
- **Code Blocks (`CodeBlockView.tsx` + `src/index.css`):**
  - Elevated obsidian card (`rounded-[12px]`, `#141519` with hairline rim `rgba(255,255,255,0.08)` in all themes so syntax contrast stays strong), compact header bar (`bg-white/[0.03]`), pill language selector, tactile copy button with green check state.
- **Tables:**
  - Clean `border-radius: 10px` appearance (via outer cell corner rounding + `border-collapse: separate; border-spacing: 0; border: 1px solid var(--border)`), subtle header fill (`var(--surface-subtle)`), crisp inner dividers, System Blue translucent `.selectedCell`.
- **Mermaid (`src/lib/mermaid.ts` + `MermaidNodeView.tsx`):**
  - Add `dark` palette to `THEME_VARIABLES` in `src/lib/mermaid.ts` (dark obsidian canvas `#1C1C1F`, slate-blue nodes `#1E2B3C`, crisp `#0A84FF`/muted borders, light `#F2F2F5` labels).
  - Update `MermaidNodeView.tsx`'s `getTheme()` to detect `theme-dark` -> `"dark"`, `theme-green` -> `"green"`, else `"light"`.
  - Upgrade Mermaid card header, copy/download pills, and Diagram/Source segmented toggle to semantic tokens (`bg-hover-bg`, `bg-surface`, `border-border`).
- **Images (`ImageView.tsx`):**
  - Crisp `12px` radius, hairline border, upgraded Liquid Glass `.image-size-selector` pill.
- **Scrollbars:**
  - Slim `7px` rounded translucent scrollbar thumbs outside `.zen-mode-layout`.

---

## 5. Secondary Surfaces: AI Sidebar, StatusBar, Overlays & Settings

### 5.1 Floating Liquid Glass `AIChatSidebar.tsx`
- Container in `App.tsx` floats inset on the right mirroring the left sidebar: `w-80 lg:w-96 mr-2.5 mb-2 rounded-[16px] liquid-glass-panel border-l border-border flex flex-col shrink-0 overflow-hidden` (preserves `data-testid="ai-chat-sidebar-container"`, `tagName === "aside"`, `w-80`, and `border-l` asserted in `App.test.tsx`).
- Clean frosted header with glass segmented `Ollama | Hermes` pill, native-styled model select, connection status dot, and action icons using `hover:bg-hover-bg`.
- Message thread: System Blue solid user bubbles (`rounded-2xl rounded-br-md`), solid elevated assistant cards (`bg-surface border border-border rounded-2xl rounded-bl-md shadow-2xs`), crisp action bar (`Insert`, `Replace`, `Copy`, `Retry`, `Delete`).
- Context pills (`Selection`, `Full Document`), quick-transform pills, glass autocomplete popover (`.glass-pop rounded-2xl`), and rounded inset composer box with smooth System Blue focus ring.

### 5.2 Chrome-Integrated `StatusBar.tsx`
- Slim `h-7` (`28px`) footer sitting directly on `--bg-chrome` (no harsh border line), `px-4`, `text-[11px]` tabular monospaced stats on the left and a refined macOS fine-track zoom control (`−`, styled custom range track/thumb, `+`, `100%` pill button) on the right. Preserves all `data-testid`s and ARIA labels.

### 5.3 Floating Liquid Glass Popovers & Toasts
- **`FindReplaceBar.tsx`:** Floating centered Tahoe Liquid Glass pill (`top-[58px]`, `rounded-2xl`, `.glass-pop`, crisp `bg-surface-subtle` inputs, pill match badge, tactile buttons).
- **`AIEditToolbar.tsx`:**
  - Collapsed formatting toolbar (`!isZenMode`): `.glass-pop rounded-xl px-1.5 py-1` with System Blue active states and semantic `hover:bg-hover-bg`.
  - Expanded AI Edit dialog (`!isZenMode`): `.glass-pop rounded-2xl` with frosted header, pill quick-actions, crisp inputs, and semantic dark-mode-safe result preview box.
  - All `isZenMode` classes remain untouched.
- **`SlashCommandMenu.tsx`, `LinkMenu.tsx`, `TableContextMenu.tsx`, `TableToolbar.tsx`:** Unified onto upgraded `.glass-pop`, `rounded-2xl` / `rounded-xl`, `hover:bg-hover-bg`, and System Blue active highlights.
- **Drag-over overlay & Toasts (`App.tsx`):** Upgraded to Liquid Glass capsules (`rounded-full` / `rounded-2xl`) with crisp shadows.

### 5.4 macOS System Settings Sheet (`AISettingsPanel.tsx`), `ShortcutsHelp.tsx`, `AboutDialog.tsx`
- **`AISettingsPanel.tsx`:**
  - Centered floating macOS System Settings window (`max-w-[920px] w-[92vw] h-[min(78vh,700px)] rounded-[20px] liquid-glass-panel shadow-2xl overflow-hidden`) over a subtle `bg-black/25 backdrop-blur-sm` backdrop (clicking backdrop or pressing `Esc` closes).
  - Left `w-56` frosted sidebar rail with search field and pill category items (`General`, `Ollama`, `Hermes Agent`, `Export`).
  - Right solid content area (`bg-bg-primary`) with crisp macOS grouped preference cards (`rounded-2xl bg-surface border border-border`).
  - **Appearance Picker in General:** Segmented 3-way **Light / Dark / Sage** picker wired to `onSelectTheme` (plus keeping `onToggleTheme` prop supported for backward compatibility).
- **`ShortcutsHelp.tsx` & `AboutDialog.tsx`:**
  - Unified onto `.glass-pop rounded-[20px]` with crisp bordered `<kbd>` keycaps (`bg-surface-subtle border-border`), balanced spacing, and full Dark Mode legibility.

---

## 6. Testing & Verification Strategy

1. **Theme & Component Unit Tests (`npm run test:unit`):**
   - Update `src/hooks/useTheme.test.ts` to cover `light`, `dark`, `green`, `setTheme`, `toggleTheme` cycling, and `colorScheme` sync.
   - Update `src/components/ThemeToggle.test.tsx` and `src/components/AISettingsPanel.test.tsx` for the 3-theme Light / Dark / Sage selector.
   - Add Dark Mode Mermaid palette test coverage in `src/lib/mermaid.test.ts` (and verify `MermaidNodeView.test.tsx`).
   - Ensure all existing tests (`App.test.tsx`, `TitleBar.test.tsx`, `Sidebar.test.tsx`, `StatusBar.test.tsx`, `AIChatSidebar.test.tsx`, `AIEditToolbar.test.tsx`, `FindReplaceBar.test.tsx`, `Editor.test.tsx`, `PresentMode.test.tsx`, `ShortcutsHelp.test.tsx`, `AboutDialog.test.tsx`, etc.) pass with zero regressions.
2. **TypeScript & Production Bundle (`npm run build`):**
   - Verify `tsc -b && vite build` succeeds cleanly across all updated prop types (`Theme` across `App`, `TitleBar`, `AISettingsPanel`, `PresentMode`, `ThemeToggle`, `mermaid.ts`).
3. **Rust / Tauri Native Compilation (`cargo check` in `src-tauri`):**
   - Verify `TitleBarStyle::Overlay`, `hidden_title(true)`, `traffic_light_position(...)`, and updated `capabilities/default.json` compile cleanly on macOS.
