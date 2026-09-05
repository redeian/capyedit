import { describe, it, expect } from "vitest";
import {
  ZEN_SCENES,
  DEFAULT_ZEN_SCENE_ID,
  LEGACY_ZEN_SCENE_MAP,
  getZenScene,
} from "./zenScenes";

describe("Skyrim Zen Scenes", () => {
  it("defines default zen scene as throat-of-the-world", () => {
    expect(DEFAULT_ZEN_SCENE_ID).toBe("throat-of-the-world");
    expect(ZEN_SCENES[0].id).toBe("throat-of-the-world");
  });

  it("contains all 5 authentic Skyrim scenes with required properties", () => {
    expect(ZEN_SCENES).toHaveLength(5);

    const expectedScenes = [
      {
        id: "throat-of-the-world",
        name: "Throat of the World",
        realm: "High Hrothgar",
        imageSrc: "/assets/wallpaper-mist-peaks.jpg",
      },
      {
        id: "sovngarde",
        name: "Sovngarde",
        realm: "Aetherius",
        imageSrc: "/assets/wallpaper-starry-mountains.jpg",
      },
      {
        id: "skyrim-aurora",
        name: "Skyrim Aurora",
        realm: "Winterhold",
        imageSrc: "/assets/wallpaper-forest.jpg",
      },
      {
        id: "whiterun-tundra",
        name: "Whiterun Tundra",
        realm: "Whiterun Hold",
        imageSrc: "/assets/wallpaper-meadow.jpg",
      },
      {
        id: "bleak-falls",
        name: "Bleak Falls",
        realm: "Falkreath",
        imageSrc: "/assets/wallpaper-mountain-lake.jpg",
      },
    ];

    expectedScenes.forEach((expected) => {
      const scene = ZEN_SCENES.find((s) => s.id === expected.id);
      expect(scene).toBeDefined();
      expect(scene?.name).toBe(expected.name);
      expect(scene?.realm).toBe(expected.realm);
      expect(scene?.imageSrc).toBe(expected.imageSrc);
      expect(typeof scene?.description).toBe("string");
      expect(scene?.description.length).toBeGreaterThan(10);
    });
  });

  it("resolves scenes via getZenScene including legacy migrations", () => {
    // Direct matches
    expect(getZenScene("sovngarde").id).toBe("sovngarde");
    expect(getZenScene("sovngarde").realm).toBe("Aetherius");

    // Legacy migrations
    expect(getZenScene("forest").id).toBe("skyrim-aurora");
    expect(getZenScene("mist-peaks").id).toBe("throat-of-the-world");
    expect(getZenScene("starry-mountains").id).toBe("sovngarde");
    expect(getZenScene("meadow").id).toBe("whiterun-tundra");
    expect(getZenScene("mountain-lake").id).toBe("bleak-falls");

    // Default fallback for unknown or null/empty
    expect(getZenScene("unknown-scene").id).toBe("throat-of-the-world");
    expect(getZenScene(null).id).toBe("throat-of-the-world");
    expect(getZenScene(undefined).id).toBe("throat-of-the-world");
  });

  it("has valid legacy migration map entries", () => {
    Object.entries(LEGACY_ZEN_SCENE_MAP).forEach(([, newId]) => {
      expect(ZEN_SCENES.some((s) => s.id === newId)).toBe(true);
    });
  });
});
