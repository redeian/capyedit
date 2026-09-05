# Elder Scrolls V: Skyrim Zen Mode Experience Specification

## 1. Overview
Transform the CapyEdit Zen Mode into an immersive, authentic Elder Scrolls V: Skyrim writing experience. This overhaul provides Skyrim-themed visual styling, an ancient Nordic tome writing surface, authentic Skyrim Compass HUD elements, and a completely procedural Web Audio soundscape engine (mountain winds, ancient crypt drones, hearth fire, and parchment quill keystroke sounds).

## 2. Audio Engine (`src/lib/skyrimAudio.ts` & `src/hooks/useSkyrimAudio.ts`)
### 2.1 Atmospheric Soundscapes
All sounds are 100% procedurally synthesized using the Web Audio API without external file downloads:
1. **Throat of the World**:
   - Filtered brown & pink noise modulated with dual low-frequency oscillators (LFOs) to recreate gusting arctic mountain winds and whistling drafts.
2. **Sovngarde / Ancient Crypt**:
   - Subterranean drone (45–60 Hz fundamental with soft harmonic overtones) evoking mystical ancient Nordic tomb resonances, plus sporadic subtle metallic chime reverberations.
3. **Tavern Hearth & Pine**:
   - Randomized crackling wood impulses and low gentle crackle combined with warm room wind ambience.
4. **Aurora Borealis (Skyrim Tundra)**:
   - High-register crystalline shimmering pads utilizing slow sine-wave chorus and subtle ethereal resonance.

### 2.2 UI Audio Accents
- **Zen Mode Enter Sound**: Resonant Nordic war drum thud accompanied by a brass/metallic swell.
- **Zen Mode Exit Sound**: Parchment page slide / dagger sheath swoosh.
- **Quill & Parchment Typing Sound Style**:
  - Integrated into typing sound engine as `"quill"` mode.
  - Generates realistic nib scratch textures on paper fiber, with heavier ink scrape on spacebar and enter.

## 3. Visual Interface & Skyrim UI
### 3.1 Ancient Tome Parchment Editor
- **Parchment Surface**: Antique vellum background (`#f3ebd7` / `#e5dac1`), dark ink typography (`#221a12`), decorative iron-filigree Nordic corner brackets (`svg`).
- **Heading & Header Styles**: Classic small-caps, wide letter-spacing (`tracking-widest`), and Elder Scrolls style horizontal rule ornaments (`◇─── ◆ ───◇`).
- **Adjust Controls**: Adjustable parchment opacity, background darkness, and candle glow vignette.

### 3.2 Top HUD: Skyrim Compass & Location Discovery
- **Compass Header**: Centered Skyrim navigation compass bar with degree markers and cardinal points (N, NE, E, SE, S, SW, W, NW).
- **Location / Quest Banner**: Centered quest marker icon and subtle discovery text upon entering Zen mode (e.g. document title or Skyrim realm name).

### 3.3 Bottom HUD: Skyrim Menu Bar
- Minimalist dark slate bar with thin silver geometric border lines and diamond accents.
- Controls:
  - Wallpaper / Scene selector.
  - Soundscape preset selector (`Throat of the World`, `Sovngarde`, `Tavern Hearth`, `Aurora`).
  - Audio volume & Quill typing sound toggle.
  - Exit button styled as Skyrim menu key (`[ESC] Journal / Back`).

## 4. Background Scenery
Skyrim Nordic scenes with aurora skies, misty pine mountains, snowy summits, and ancient ruin vistas, configured in `src/lib/zenScenes.ts` with atmospheric color grading.

## 5. Testing & Verification
- Unit tests for Web Audio synthesizers (`skyrimAudio.test.ts`).
- Regression tests ensuring standard editor, shortcut keys, and existing Zen Mode exit behavior remain reliable and smooth.
