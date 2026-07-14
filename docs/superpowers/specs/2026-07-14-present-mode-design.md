# CapyEdit Present Mode — Design Document

**Date:** 2026-07-14
**Status:** Draft

---

## 1. Overview

Present Mode transforms CapyEdit into a full-screen presentation tool. Users can present their markdown documents as slides — split by `---` separators or auto-split by headings — with Google Slides-style navigation and transitions. The presentation renders all content types the editor supports (headings, lists, code blocks, images, tables, Mermaid diagrams) with projection-optimized styling.

---

## 2. Trigger

| Method | Action |
|--------|--------|
| Toolbar button | Click present icon in TitleBar |
| Keyboard shortcut | `Cmd+Shift+P` |
| Menu item | View → Present (via Tauri menu event `menu-present`) |

---

## 3. Architecture

### 3.1 Component

A single React component: `src/components/PresentMode.tsx`

```tsx
interface PresentModeProps {
  content: string;          // Raw markdown content from fileState
  theme: "light" | "green";
  onExit: () => void;
}
```

### 3.2 State in App.tsx

```tsx
const [presentMode, setPresentMode] = useState(false);
```

Rendered as a full-screen overlay:

```tsx
{presentMode && (
  <PresentMode
    content={fileState.content}
    theme={theme}
    onExit={() => setPresentMode(false)}
  />
)}
```

### 3.3 Internal State

- `currentSlide: number` — 0-indexed current slide
- `slides: Slide[]` — parsed slides (computed from content on mount)
- `transitionDirection: "left" | "right"` — animation direction
- `isTransitioning: boolean` — prevents rapid navigation during animation
- `showSlideNumber: boolean` — controls slide number indicator visibility

### 3.4 Data Flow

```
User presses Cmd+Shift+P
  → App sets presentMode = true
  → PresentMode mounts
  → Parses content into slides (computed on mount)
  → Requests Fullscreen API
  → Renders current slide

User presses ←/→
  → Updates currentSlide index
  → Triggers CSS transition
  → After 300ms, resets transition state

User presses Esc
  → Exits Fullscreen API
  → Calls onExit()
  → PresentMode unmounts
  → Editor visible again
```

---

## 4. Slide Parsing

### 4.1 Split by `---`

1. Split markdown string by lines matching `/^---\s*$/m`
2. Each segment becomes a slide
3. Trim whitespace, filter empty slides
4. If no `---` found, fall back to heading-based split

### 4.2 Fallback: Split by Headings

1. Split by H1 (`# `) or H2 (`## `) at the start of a line
2. Each heading + its following content becomes a slide
3. Content before the first heading becomes slide 0

### 4.3 Slide Type

```tsx
interface Slide {
  index: number;
  markdown: string;
  html: string;   // Rendered via markdownToHtml()
}
```

### 4.4 Edge Cases

| Case | Behavior |
|------|----------|
| Empty document | Single slide with "No content" message |
| `---` at start of file | Skip empty first slide |
| Consecutive `---` | Skip empty slides |
| No `---` and no headings | Single slide with all content |
| Content changes during presentation | Re-parse on content change (via useEffect) |

---

## 5. Rendering & Styling

### 5.1 Layout

- Full-screen overlay: `fixed inset-0 z-50`
- Background uses current theme's background color
- Slide container: centered, 16:9 aspect ratio, max 90vw × 90vh
- Content area: padded (4rem+), `overflow-y: auto` for long slides
- Slide number indicator: bottom-right, fades out after 3s

### 5.2 Theme Integration

Uses the same CSS variables as the editor theme:
- Light theme → white background, dark text
- Green theme → green-tinted background, dark text

### 5.3 Projection-Optimized Typography

| Element | Size |
|---------|------|
| H1 | 3rem |
| H2 | 2.25rem |
| H3 | 1.75rem |
| Body | 1.3rem |
| Code | 1rem monospace |
| Blockquote | 1.3rem, italic, left border |

### 5.4 Content Rendering

- Each slide's markdown is converted to HTML via `markdownToHtml()` (existing lib)
- HTML rendered via `dangerouslySetInnerHTML` in a styled container
- Images: `max-width: 100%`, `max-height: 60vh`, centered
- Tables: full-width, clean borders, alternating row colors
- Code blocks: themed background, monospace, rounded corners
- Mermaid diagrams: rendered at readable scale, centered

### 5.5 Slide Number Indicator

- Small text in bottom-right: "3 / 12"
- Semi-transparent (`opacity-50`)
- Visible on slide change, fades out after 3 seconds
- Reappears briefly on each navigation

---

## 6. Navigation

### 6.1 Keyboard Controls

| Key | Action |
|-----|--------|
| `ArrowRight` / `ArrowDown` | Next slide |
| `ArrowLeft` / `ArrowUp` | Previous slide |
| `Escape` | Exit presentation |
| `Cmd+Shift+P` | Exit presentation |
| `Home` | First slide |
| `End` | Last slide |

### 6.2 Wrap-Around

- Past last slide → first slide
- Past first slide → last slide

### 6.3 Long Slide Scrolling

- If slide content overflows, content area has `overflow-y: auto`
- ↓ scrolls slide content first, then advances to next slide when at bottom
- ↑ scrolls slide content up first, then goes to previous slide when at top
- Subtle gradient fade at bottom of long slides indicates more content

---

## 7. Transitions

### 7.1 Slide Animation

- Forward: current slide slides out left, next slide slides in from right
- Backward: current slide slides out right, previous slides in from left
- CSS `transform: translateX()` with `transition: transform 0.3s ease`
- Slides use `position: absolute` for overlap during transition
- `isTransitioning` flag prevents rapid key presses from breaking animation

### 7.2 Entry Animation

- First slide fades in over 200ms when presentation starts

### 7.3 Implementation

Three slide slots in DOM: previous, current, next.
On navigation, shift slots and trigger CSS transition.
After 300ms timeout, reset positions and re-enable input.

---

## 8. Entry/Exit Flow

### 8.1 Entering

1. User triggers via toolbar button, shortcut, or menu
2. `App.tsx` sets `presentMode = true`
3. `<PresentMode>` mounts, parses content into slides
4. Browser Fullscreen API requested (`element.requestFullscreen()`)
5. First slide displayed with fade-in animation

### 8.2 Exiting

1. User presses `Esc` or `Cmd+Shift+P`
2. Browser Fullscreen API exits (`document.exitFullscreen()`)
3. `<PresentMode>` unmounts
4. Editor visible, state unchanged

### 8.3 Error Handling

- Fullscreen API failure → overlay works without full-screen
- Empty content → "No content to present" message with exit button
- Content changes during presentation → re-parse via useEffect

---

## 9. Files Changed

| File | Change |
|------|--------|
| `src/components/PresentMode.tsx` | **New** — full presentation component |
| `src/components/TitleBar.tsx` | Add present button to toolbar |
| `src/App.tsx` | Add `presentMode` state, render PresentMode, add keyboard shortcut |
| `src-tauri/src/lib.rs` | Add `menu-present` event handler (optional, for menu bar) |

---

## 10. Out of Scope

- Speaker notes / presenter view
- Slide thumbnails / overview grid
- Custom slide backgrounds or themes
- Export to PDF slides
- Remote control / mobile companion
- Slide transitions other than slide-in (fade, zoom, etc.)
- Animations within slides (builds, reveals)
