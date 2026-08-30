# Zen Mode Design Specification

## Overview
Zen Mode provides a distraction-free, full-screen writing and editing environment in CapyEdit. It hides all surrounding chrome (TitleBar, Sidebar, status indicators, menus), engages fullscreen, and adapts typography with larger font sizes, generous spacing, and centered layout to create a calm, peaceful typing experience while retaining all editing functionality and document state.

## Requirements & Scope

### 1. Entry & Exit Triggers
- **TitleBar Button:** A dedicated Zen Mode button placed in the TitleBar next to the Present mode button (`Focus` / `Maximize2` icon) with tooltip `"Zen mode (Cmd+Shift+Z)"`.
- **Keyboard Shortcuts:**
  - `Cmd+Shift+Z` (macOS) / `Ctrl+Shift+Z` (Windows/Linux) toggles Zen Mode on/off.
  - `Esc` exits Zen Mode when active.
  - Registered in `ShortcutsHelp.tsx` under the "View & Tools" section.
- **Top-Right Floating Exit Button:**
  - When in Zen Mode, a subtle exit button (`X` icon + tooltip `Exit Zen Mode (Esc)`) appears in the top-right corner.
  - Automatically fades in on mouse movement and fades out after 2.5 seconds of inactivity (matching the UX in `PresentMode`).

### 2. Fullscreen Management
- Upon entering Zen Mode, invokes HTML5 `document.documentElement.requestFullscreen()`.
- Upon exiting Zen Mode, invokes `document.exitFullscreen()` if `document.fullscreenElement` is active.
- Listens for `fullscreenchange` events to ensure `zenMode` state stays in sync if the user exits fullscreen using OS gestures or window manager controls.

### 3. Visual & Typography Design
- **Distraction-Free Layout:**
  - TitleBar and Sidebar are unmounted/hidden during Zen Mode.
  - Background maintains the active theme (`theme-light` or `theme-green`).
- **Typography & Margins (`.zen-mode` CSS):**
  - Content container centered with `max-w-3xl` (~768px).
  - Scaled base font size (~1.18rem / 19px) and comfortable line height (`line-height: 1.8`).
  - Headings, lists, code blocks, and blockquotes scale proportionally.
  - Generous top and bottom vertical padding (`py-16` / `px-6`) so typing is never cramped at the window edges.
  - Smooth scroll container without distracting scrollbar chrome.

### 4. Continuity & Editor Capabilities
- The active editor instance (`TipTapEditor`, `RawProseMirrorEditor`, or `SourceCodeEditor`) remains active without remounting or re-initializing.
- All cursor positions, selections, undo/redo stacks, and unsaved changes are fully preserved.
- Formatting shortcuts (`Cmd+B`, `Cmd+I`, etc.) and slash command menu (`/`) remain fully usable.

## Component Changes

1. **`src/App.tsx`:**
   - Add `zenMode: boolean` state.
   - Add `handleToggleZenMode` and `handleExitZenMode`.
   - Add `fullscreenchange` listener and `document.documentElement.requestFullscreen()` / `document.exitFullscreen()` management.
   - Wire `zenMode` to conditionally hide `TitleBar`, hide `Sidebar`, and apply `zen-mode` class to the editor wrapper.
   - Render the floating auto-fading exit button when `zenMode` is active.
   - Add `Cmd+Shift+Z` and `Esc` shortcut handlers in `useEffect`.

2. **`src/components/TitleBar.tsx`:**
   - Add `onToggleZenMode: () => void` prop.
   - Render Zen mode button in the left action group next to `onPresent`.

3. **`src/components/ShortcutsHelp.tsx`:**
   - Add `{ keys: "⌘⇧Z", label: "Toggle Zen mode" }` under the View & Tools group.

4. **`src/index.css`:**
   - Add `.zen-mode` styles adjusting max-width, font-size scaling, line-height, and padding for calm typing.

## Verification & Testing
- Unit & Component tests:
  - Test TitleBar renders Zen mode button and fires `onToggleZenMode`.
  - Test App enters and exits Zen mode via button, `Cmd+Shift+Z`, and `Esc`.
  - Test ShortcutsHelp lists the new shortcut.
- Manual test in desktop app:
  - Verify fullscreen transition, typography scaling, cursor retention, typing feel, and top-right auto-hiding exit button.
