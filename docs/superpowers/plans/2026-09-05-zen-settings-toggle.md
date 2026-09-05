# Zen Mode Settings Toggle & Clean Edit Bar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a dedicated Skyrim-styled Settings button in Zen mode so that the bottom Skyrim HUD bar and floating text selection edit toolbar only appear when explicitly toggled on.

**Architecture:** In `src/App.tsx`, introduce a `zenSettingsOpen` boolean state (default `false`). Render a top-right action button container containing a Skyrim-styled `Settings` button and the existing `[ESC] Journal` button. Pass `zenSettingsOpen` to govern the visibility of the bottom Skyrim HUD bar and the floating `AIEditToolbar`. Add styling in `src/index.css` and comprehensive tests in `src/App.test.tsx`.

**Tech Stack:** React 19, TypeScript, Tailwind CSS, Lucide Icons, Vitest, Testing Library.

## Global Constraints
- High-legibility typography with authentic Elder Scrolls V: Skyrim aesthetic.
- Zero audio or UI regressions; existing test suite must remain 100% green.
- Clean distraction-free view by default when entering Zen mode.

---

### Task 1: Implement Zen Settings Toggle & Edit Bar Guard

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/index.css`
- Test: `src/App.test.tsx`

**Interfaces:**
- `zenSettingsOpen`: `boolean`, initialized to `false` when entering Zen mode.
- `<button data-testid="zen-settings-toggle">`: toggles `zenSettingsOpen`.
- `data-testid="skyrim-hud-bar"`: visible only when `showZenExit && zenSettingsOpen`.
- `AIEditToolbar` `isVisible`: `aiToolbarVisible && (!zenMode || zenSettingsOpen)`.

- [ ] **Step 1: Write the failing tests in `src/App.test.tsx`**
  Add unit tests verifying:
  1. Bottom Skyrim HUD bar is NOT visible by default when entering Zen mode.
  2. Clicking `screen.getByTestId("zen-settings-toggle")` makes the Skyrim HUD bar visible.
  3. Clicking it again hides the HUD bar.

- [ ] **Step 2: Run test to verify it fails**
  Run `npx vitest run src/App.test.tsx` and verify the new tests fail.

- [ ] **Step 3: Implement in `src/App.tsx` & `src/index.css`**
  1. Add `const [zenSettingsOpen, setZenSettingsOpen] = useState(false);` in `App.tsx`.
  2. Reset `setZenSettingsOpen(false)` inside `handleToggleZenMode` and `handleExitZenMode`.
  3. In Zen Mode top-right controls, wrap in `.zen-top-actions` with both `zen-settings-toggle` and `zen-mode-exit-btn`.
  4. Condition `skyrim-hud-bar` visibility on `showZenExit && zenSettingsOpen`.
  5. Condition `AIEditToolbar` `isVisible` on `aiToolbarVisible && (!zenMode || zenSettingsOpen)`.
  6. Add `.zen-top-actions` styling in `src/index.css`.

- [ ] **Step 4: Run tests and verify they pass**
  Run `npx vitest run src/App.test.tsx`.

- [ ] **Step 5: Run full test suite & production build**
  Run `npm run test:unit && npm run build`.

- [ ] **Step 6: Commit changes**
  Commit with message `feat(zen): add settings toggle for Skyrim HUD and edit bars`.
