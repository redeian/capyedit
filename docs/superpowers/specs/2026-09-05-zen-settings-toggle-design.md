# Zen Mode Settings Toggle & Clean Edit Bar Design

**Date:** 2026-09-05  
**Topic:** Zen Mode Settings Button & Edit Toolbar Toggle  
**Status:** Approved

## 1. Context & Motivation
In CapyEdit's Elder Scrolls V: Skyrim Zen Mode, users requested an ultra-clean, immersive parchment writing environment. Currently:
- The bottom Skyrim HUD bar (`skyrim-hud-bar`) and floating text selection toolbar (`AIEditToolbar`) can appear automatically or during selection.
- The user wants the edit/HUD bars to appear **only when clicking on a Settings button** in Zen mode.

## 2. Requirements
1. **Default Clean View:** When Zen mode is entered, both the bottom Skyrim HUD bar and text selection formatting toolbar are hidden.
2. **Zen Settings Button:** A dedicated, Nordic-styled button placed in the top right corner beside the `[ESC] Journal` exit button.
3. **Toggle Interaction:**
   - Clicking "Settings" reveals the bottom Skyrim HUD bar and allows the selection edit toolbar to appear.
   - Clicking "Settings" again hides the HUD and suppresses the edit toolbar, returning to pure writing mode.
4. **Mouse Movement Auto-Fade:** The top controls group (Compass, Settings button, Exit button) gracefully fades in when the mouse moves and fades out during typing/inactivity.
5. **State Reset:** `zenSettingsOpen` resets to `false` when entering Zen mode.
6. **Zero Regressions:** All existing Zen Mode tests and editor functionality must pass.

## 3. Architecture & Changes
- **`src/App.tsx`:**
  - Introduce `zenSettingsOpen` state (`boolean`, defaults to `false`).
  - Render a top-right action button cluster containing `<button data-testid="zen-settings-toggle">` (with Lucide `Settings` icon + "Settings" text) and `<button data-testid="zen-mode-exit-btn">`.
  - Condition bottom HUD bar display on `zenSettingsOpen`:
    ```tsx
    className={`zen-ambient-bar ${showZenExit && zenSettingsOpen ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 translate-y-2 pointer-events-none"}`}
    ```
  - Guard `aiToolbarVisible` so floating text formatting toolbar only displays if `!zenMode || zenSettingsOpen`.
- **`src/index.css`:**
  - Style `.zen-top-actions` container to position the Settings and Exit buttons neatly in the top-right corner with Skyrim parchment/dark-metal aesthetic.
- **`src/App.test.tsx`:**
  - Update Zen mode tests to verify:
    - Entering Zen mode shows top Settings button and Exit button on mouse move.
    - Bottom Skyrim HUD is NOT shown by default.
    - Clicking the Settings button reveals the Skyrim HUD bar.
    - Clicking it again hides the Skyrim HUD bar.
