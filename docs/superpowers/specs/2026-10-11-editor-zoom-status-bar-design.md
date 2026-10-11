# Editor Zoom Slider & Bottom Status Bar Design

**Date:** 2026-10-11  
**Topic:** Editor Zoom / Font Size Adjustment with MS Word-Style Bottom Status Bar  
**Status:** Approved  

## 1. Context & Motivation
Users need the ability to adjust the editor's visual scale and font size to improve readability on high-DPI displays or when presenting/reviewing text. In applications like Microsoft Word, this is cleanly solved with an unobtrusive zoom slider in the bottom status bar (`[-] ────●──── [+] 100%`) alongside live document statistics.

Currently in CapyEdit:
- There is no editor zoom or font scale adjustment.
- There is no bottom status bar in standard editing mode.
- Document metrics (word count, character count) are not displayed in real time.

## 2. Requirements & User Experience

### 2.1 Bottom Status Bar Layout
- Positioned pinned at the bottom of the window below the editor, matching CapyEdit's active theme (light, dark, green, parchment).
- **Left section — Document Metrics**:
  - Live words and characters count for Markdown/text documents (e.g., `350 words · 2,140 characters`).
  - Lines and characters count for code files (e.g., `85 lines · 1,420 characters`).
  - Updates reactively as the user types without causing input lag.
- **Right section — MS Word-Style Zoom Controls**:
  - Zoom Out button (`-` icon or button) decrements zoom by 10% (min 50%).
  - Range slider control (`input[type="range"]`) with min `50`, max `200`, step `5` (or `10`), default `100`.
  - Zoom In button (`+` icon or button) increments zoom by 10% (max 200%).
  - Percentage indicator label (e.g. `100%`):
    - Clicking the percentage label resets zoom back to `100%`.
- **Hidden in Zen Mode**:
  - In Zen mode, the bottom status bar is hidden to preserve maximum immersion (the Skyrim HUD bar manages its own ambient controls).

### 2.2 Zoom Behavior & Scope
- **Scope**: Scales the editor content view (TipTap WYSIWYG, Raw Markdown ProseMirror, and SourceCodeEditor).
- Does **not** scale navigation chrome, sidebars, modals, or title bar.
- Scales headings, body text, tables, images, checklists, code blocks, and diagrams proportionally.
- Preserves native window scroll container behavior.
- **Persistence**: Persisted to `localStorage` key `capyedit-editor-zoom` so user preferences survive application reloads.

### 2.3 Keyboard Shortcuts
- `⌘=` / `⌘+` (or `Ctrl+=`): Zoom In (+10%, up to 200%).
- `⌘-` (or `Ctrl+-`): Zoom Out (-10%, down to 50%).
- `⌘0` (or `Ctrl+0`): Reset Zoom to 100%.
- Documented in the Shortcuts Help dialog (`ShortcutsHelp.tsx`).

### 2.4 Status Bar Visibility Preference
- Add setting in General Settings (`useGeneralSettings`): `showStatusBar` (boolean, default `true`).
- When toggled off in Settings, the bottom status bar is hidden.

## 3. Architecture & Components

### 3.1 New Hook: `useEditorZoom.ts`
- Encapsulates:
  - `zoom: number` (clamped 50–200, default 100).
  - `setZoom(value: number): void`.
  - `zoomIn(): void` (+10%, clamped to 200).
  - `zoomOut(): void` (-10%, clamped to 50).
  - `resetZoom(): void` (sets to 100).
- Reads initial value from `localStorage.getItem("capyedit-editor-zoom")`.
- Syncs state changes to `localStorage`.

### 3.2 New Component: `StatusBar.tsx`
- Props:
  - `content: string`: Document text for word/char/line calculation.
  - `isMarkdown: boolean`: Whether currently viewing markdown vs source code.
  - `zoom: number`: Current zoom percentage.
  - `onZoomChange: (value: number) => void`.
  - `onZoomIn: () => void`.
  - `onZoomOut: () => void`.
  - `onResetZoom: () => void`.
- Includes accessible test IDs:
  - `data-testid="status-bar"`
  - `data-testid="status-bar-stats"`
  - `data-testid="zoom-out-btn"`
  - `data-testid="zoom-slider"`
  - `data-testid="zoom-in-btn"`
  - `data-testid="zoom-reset-btn"`

### 3.3 Editor Scaling Integration
- In `TipTapEditor.tsx`, `RawProseMirrorEditor.tsx`, and `SourceCodeEditor.tsx`:
  - Pass `zoom` or apply `style={{ zoom: zoom / 100 }}` to the inner content wrapper so that scrollbars remain native on the outer scroll container while content scales cleanly.

### 3.4 Integration in `App.tsx`
- Wire `useEditorZoom()` hook.
- Handle keyboard shortcuts in main `keydown` listener (`⌘+`, `⌘-`, `⌘0`).
- Render `<StatusBar />` below `<main>` editor container when `!zenMode && showStatusBar`.
- Pass `zoom` into editors.

## 4. Testing Strategy
- Unit tests for `useEditorZoom` hook (`useEditorZoom.test.ts`):
  - Initial load from localStorage and default 100%.
  - Clamping between 50% and 200%.
  - `zoomIn()`, `zoomOut()`, `resetZoom()`.
- Unit tests for `StatusBar.tsx` (`StatusBar.test.tsx`):
  - Correct rendering of word/char count and line count.
  - Zoom slider interactions, button clicks, and reset trigger.
- Integration test in `App.test.tsx`:
  - Verify status bar renders in normal mode and hides in Zen mode.
  - Verify keyboard shortcuts trigger zoom changes.
