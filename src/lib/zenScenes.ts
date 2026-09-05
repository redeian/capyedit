export interface ZenScene {
  id: string;
  name: string;
  realm?: string;
  imageSrc: string;
  description: string;
}

export const DEFAULT_ZEN_SCENE_ID = "throat-of-the-world";

export const ZEN_SCENES: ZenScene[] = [
  {
    id: "throat-of-the-world",
    name: "Throat of the World",
    realm: "High Hrothgar",
    imageSrc: "/assets/skyrim/throat-of-the-world.png",
    description: "Highest peak in Skyrim shrouded in eternal mountain snow and ancient dragon whisper",
  },
  {
    id: "sovngarde",
    name: "Sovngarde",
    realm: "Aetherius",
    imageSrc: "/assets/skyrim/sovngarde.png",
    description: "The celestial hall of the honored dead beneath dazzling cosmic northern auroras",
  },
  {
    id: "skyrim-aurora",
    name: "Skyrim Aurora",
    realm: "Winterhold",
    imageSrc: "/assets/skyrim/skyrim-aurora.png",
    description: "Luminous emerald auroral veil shimmering over northern boreal evergreen forests",
  },
  {
    id: "whiterun-tundra",
    name: "Whiterun Tundra",
    realm: "Whiterun Hold",
    imageSrc: "/assets/skyrim/whiterun-tundra.png",
    description: "Golden autumn plains and rolling tundra beneath the vast expansive Nordic sky",
  },
  {
    id: "bleak-falls",
    name: "Bleak Falls",
    realm: "Falkreath",
    imageSrc: "/assets/skyrim/bleak-falls.png",
    description: "Misty pine ridges and secluded glacial waters near ancient dragon barrows",
  },
];

/**
 * Legacy scene ID migration map for backwards compatibility.
 * Older saved preferences or localstorage entries are mapped seamlessly to Skyrim scenes.
 */
export const LEGACY_ZEN_SCENE_MAP: Record<string, string> = {
  forest: "skyrim-aurora",
  "mist-peaks": "throat-of-the-world",
  "starry-mountains": "sovngarde",
  meadow: "whiterun-tundra",
  "mountain-lake": "bleak-falls",
};

/**
 * Resolves a scene by ID with graceful fallback:
 * 1. Exact match in ZEN_SCENES
 * 2. Legacy scene ID migration
 * 3. Default fallback to "throat-of-the-world"
 */
export function getZenScene(id?: string | null): ZenScene {
  if (!id) {
    return ZEN_SCENES[0];
  }
  const directMatch = ZEN_SCENES.find((s) => s.id === id);
  if (directMatch) {
    return directMatch;
  }
  const migratedId = LEGACY_ZEN_SCENE_MAP[id];
  if (migratedId) {
    const migratedMatch = ZEN_SCENES.find((s) => s.id === migratedId);
    if (migratedMatch) {
      return migratedMatch;
    }
  }
  return ZEN_SCENES[0];
}

