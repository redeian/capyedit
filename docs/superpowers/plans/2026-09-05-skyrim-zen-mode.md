# Elder Scrolls Skyrim Zen Mode Experience Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the Zen Mode in CapyEdit into an authentic Elder Scrolls V: Skyrim experience featuring procedural Web Audio soundscapes (mountain winds, ancient Nordic crypts, tavern hearth, and aurora borealis), parchment tome aesthetics with Nordic filigree and typography, Skyrim Compass & Quest HUD, and authentic UI sound accents (Nordic drum enter, dagger/parchment exit, quill keystrokes).

**Architecture:** 
- `src/lib/skyrimAudio.ts` & `src/hooks/useSkyrimAudio.ts`: Procedural Web Audio synthesis for 4 atmospheric Skyrim soundscapes, enter/exit sound cues, and volume controls.
- `src/lib/typingSound.ts` & `src/hooks/useTypingSound.ts`: Add `"quill"` sound style reproducing organic quill nib scratches on parchment fiber.
- `src/lib/zenScenes.ts`: Add Skyrim-themed scenes (Throat of the World, Sovngarde, Bleak Falls Barrow, Skyrim Aurora Tundra).
- `src/components/SkyrimCompass.tsx`: Skyrim compass navigation bar with degree markings, cardinal points, and quest markers.
- `src/App.tsx` & `src/index.css`: Connect Skyrim HUD, parchment vellum container, Nordic filigree ornaments, and Skyrim inventory/skills bottom menu.

**Tech Stack:** React 19, TypeScript, Web Audio API, Tailwind CSS, Vitest, Testing Library.

## Global Constraints
- Zero external MP3 or network audio dependencies; all Skyrim soundscapes and sound effects are synthesized 100% via Web Audio API.
- All existing Zen Mode keyboard shortcuts (Esc to exit, typing sound toggle) and core tests must remain passing.
- High-legibility typography with warm contrast on antique parchment.

---

### Task 1: Skyrim Procedural Audio Synthesizer Engine

**Files:**
- Create: `src/lib/skyrimAudio.ts`
- Test: `src/lib/skyrimAudio.test.ts`

**Interfaces:**
- Produces:
  - `type SkyrimSoundscapePreset = "throat-of-the-world" | "sovngarde" | "tavern-hearth" | "aurora";`
  - `const SKYRIM_PRESETS: Array<{ id: SkyrimSoundscapePreset; name: string; realm: string; description: string }>;`
  - `class SkyrimAudioEngine`:
    - `start(options?: { preset?: SkyrimSoundscapePreset; volume?: number }): void`
    - `stop(): void`
    - `setPreset(preset: SkyrimSoundscapePreset): void`
    - `setVolume(volume: number): void`
    - `playEnterChime(volume?: number): void`
    - `playExitSwoosh(volume?: number): void`
  - `const skyrimAudioEngine: SkyrimAudioEngine;`

- [ ] **Step 1: Write the failing tests in `src/lib/skyrimAudio.test.ts`**

```typescript
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { skyrimAudioEngine, SKYRIM_PRESETS, type SkyrimSoundscapePreset } from "./skyrimAudio";

describe("skyrimAudio", () => {
  beforeEach(() => {
    skyrimAudioEngine.stop();
  });

  afterEach(() => {
    skyrimAudioEngine.stop();
  });

  it("exports all 4 Skyrim soundscape presets", () => {
    const ids = SKYRIM_PRESETS.map((p) => p.id);
    expect(ids).toEqual(["throat-of-the-world", "sovngarde", "tavern-hearth", "aurora"]);
    expect(SKYRIM_PRESETS[0].realm).toBe("High Hrothgar");
  });

  it("starts and stops soundscapes safely without throwing in test environment", () => {
    expect(() => {
      skyrimAudioEngine.start({ preset: "throat-of-the-world", volume: 0.3 });
      skyrimAudioEngine.setPreset("sovngarde");
      skyrimAudioEngine.setVolume(0.4);
      skyrimAudioEngine.playEnterChime();
      skyrimAudioEngine.playExitSwoosh();
      skyrimAudioEngine.stop();
    }).not.toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/skyrimAudio.test.ts`
Expected: FAIL with module `./skyrimAudio` not found.

- [ ] **Step 3: Implement `src/lib/skyrimAudio.ts`**

Synthesize layered pink/brown noise for mountain winds, resonant sine pads for Sovngarde drone, crackle impulses for tavern hearth, and shimmering high choruses for aurora borealis, alongside `playEnterChime` (Nordic drum + bronze bell) and `playExitSwoosh` (parchment/blade slide).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/skyrimAudio.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/skyrimAudio.ts src/lib/skyrimAudio.test.ts
git commit -m "feat(audio): implement procedural Skyrim soundscape audio engine"
```

---

### Task 2: Quill Typing Sound Style & Skyrim Audio Hook

**Files:**
- Modify: `src/lib/typingSound.ts`
- Modify: `src/lib/typingSound.test.ts`
- Create: `src/hooks/useSkyrimAudio.ts`
- Test: `src/hooks/useSkyrimAudio.test.ts`

**Interfaces:**
- Consumes: `skyrimAudioEngine` from `src/lib/skyrimAudio.ts`
- Produces:
  - `TypingSoundStyle` extended with `"quill"`
  - `useSkyrimAudio(zenActive: boolean)` hook returning:
    `{ skyrimAudioEnabled, toggleSkyrimAudio, soundscape, updateSoundscape, cycleSoundscape, volume, updateVolume }`

- [ ] **Step 1: Write the failing tests for quill sound style and `useSkyrimAudio`**

Add test in `src/lib/typingSound.test.ts` verifying `"quill"` style works. Create `src/hooks/useSkyrimAudio.test.ts` verifying default soundscape, toggling, cycling, and localStorage persistence (`capyedit_skyrim_audio_enabled`, `capyedit_skyrim_soundscape`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/typingSound.test.ts src/hooks/useSkyrimAudio.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `"quill"` in `typingSound.ts` and create `useSkyrimAudio.ts`**

Add organic parchment nib scratch generator in `src/lib/typingSound.ts` for `"quill"`. Implement `useSkyrimAudio` hook in `src/hooks/useSkyrimAudio.ts`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/typingSound.test.ts src/hooks/useSkyrimAudio.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/typingSound.ts src/lib/typingSound.test.ts src/hooks/useSkyrimAudio.ts src/hooks/useSkyrimAudio.test.ts
git commit -m "feat(audio): add quill typing sound style and useSkyrimAudio hook"
```

---

### Task 3: Skyrim Compass & Location HUD Component

**Files:**
- Create: `src/components/SkyrimCompass.tsx`
- Test: `src/components/SkyrimCompass.test.tsx`

**Interfaces:**
- Produces:
  - `<SkyrimCompass documentTitle={string} locationName={string} />`
  - Renders authentic horizontal Skyrim compass with ticks, cardinal headings (N, NE, E, SE, S, SW, W, NW), and diamond quest objective marker representing the active quest / document.
  - Displays discovery location title banner with classic Elder Scrolls formatting.

- [ ] **Step 1: Write the failing test for `SkyrimCompass`**

Test component renders cardinal markers (N, E, S, W), quest marker with `title` or `aria-label`, and the location name banner.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/SkyrimCompass.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `src/components/SkyrimCompass.tsx`**

Build SVG/CSS driven Skyrim compass bar with geometric marks, diamond indicators, and location discovery text banner.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/SkyrimCompass.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/SkyrimCompass.tsx src/components/SkyrimCompass.test.tsx
git commit -m "feat(ui): create Skyrim Compass and Quest HUD component"
```

---

### Task 4: Skyrim Nordic Wallpapers & Scene Definitions

**Files:**
- Modify: `src/lib/zenScenes.ts`
- Modify: `src/App.test.tsx`

**Interfaces:**
- Produces:
  - Skyrim scenes:
    - `"throat-of-the-world"`: Mountain peaks in snow mist
    - `"sovngarde"`: Starry cosmic northern lights over peaks
    - `"skyrim-aurora"`: Luminous emerald aurora over boreal pine forest
    - `"whiterun-tundra"`: Golden autumn meadow under northern sky
    - `"bleak-falls"`: Misty pine mountain ridges

- [ ] **Step 1: Write test or verify existing scene tests in `zenScenes`**

Add tests ensuring all Skyrim scenes have required fields (`id`, `name`, `realm`, `imageSrc`, `description`).

- [ ] **Step 2: Update `src/lib/zenScenes.ts`**

Map existing scenic photographic wallpapers to authentic Skyrim Elder Scrolls locations and realms, providing atmospheric Skyrim titles and descriptions.

- [ ] **Step 3: Run tests to verify scene lookups work**

Run: `npx vitest run src/App.test.tsx`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/lib/zenScenes.ts
git commit -m "feat(zen): define Elder Scrolls Skyrim scenes and locations"
```

---

### Task 5: Skyrim Parchment UI Styling & Elder Scrolls Layout

**Files:**
- Modify: `src/index.css`
- Modify: `src/App.tsx`
- Modify: `src/App.test.tsx`

**Interfaces:**
- Consumes:
  - `SkyrimCompass` from `src/components/SkyrimCompass.tsx`
  - `useSkyrimAudio` from `src/hooks/useSkyrimAudio.ts`
  - `skyrimAudioEngine` from `src/lib/skyrimAudio.ts`
- Produces:
  - Full Skyrim Elder Scrolls experience in Zen Mode:
    - Ancient parchment vellum editor surface with Nordic iron-filigree corner ornaments and warm aged ink.
    - Top Skyrim Compass and Location banner.
    - Bottom Skyrim HUD skills/inventory bar with soundscape switcher, quill toggle, volume controls, and `[TAB] / [ESC] Back` exit trigger.
    - Entry war drum / bell chime and exit swoosh audio cues.

- [ ] **Step 1: Update `App.test.tsx` for Skyrim Zen Mode controls and exit flow**

Verify that clicking Zen mode triggers entry chime, renders Skyrim compass, and displays the Skyrim HUD controls.

- [ ] **Step 2: Run test to observe expectations**

Run: `npx vitest run src/App.test.tsx`

- [ ] **Step 3: Update `src/index.css` and `src/App.tsx`**

Add the Skyrim parchment scroll styles, Nordic corner ornaments, and the Skyrim bottom menu bar. Wire in audio triggers for entry and exit.

- [ ] **Step 4: Run test suite to verify full integration passes**

Run: `npm run test:unit`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/index.css src/App.tsx src/App.test.tsx
git commit -m "feat(zen): transform Zen Mode into authentic Elder Scrolls Skyrim experience"
```

---

### Task 6: End-to-End Verification & Verification Gate

**Files:**
- Run: `npm run test:unit`
- Run: `npm run build`

- [ ] **Step 1: Execute full unit test suite**

Run: `npm run test:unit`
Expected: 46+ test suites passing with 0 errors.

- [ ] **Step 2: Execute TypeScript compilation & production build**

Run: `npm run build`
Expected: Zero TypeScript or bundling errors.

- [ ] **Step 3: Final verification commit if needed**

```bash
git status
```
