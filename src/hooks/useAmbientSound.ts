import { useState, useEffect, useCallback } from "react";
import { ambientEngine, type AmbientSoundPreset } from "../lib/ambientSound";

const AMBIENT_ENABLED_KEY = "capyedit_zen_ambient_sound_enabled";
const AMBIENT_VOLUME_KEY = "capyedit_zen_ambient_sound_volume";

export function useAmbientSound(zenActive: boolean, zenSceneId: string) {
  const [ambientEnabled, setAmbientEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem(AMBIENT_ENABLED_KEY);
    return saved !== null ? saved === "true" : true; // Default ON
  });

  const [ambientVolume, setAmbientVolume] = useState<number>(() => {
    const saved = localStorage.getItem(AMBIENT_VOLUME_KEY);
    return saved !== null ? parseFloat(saved) : 0.35;
  });

  const toggleAmbient = useCallback(() => {
    setAmbientEnabled((prev) => {
      const next = !prev;
      localStorage.setItem(AMBIENT_ENABLED_KEY, String(next));
      return next;
    });
  }, []);

  const updateAmbientVolume = useCallback((vol: number) => {
    setAmbientVolume(vol);
    localStorage.setItem(AMBIENT_VOLUME_KEY, String(vol));
    ambientEngine.setVolume(vol);
  }, []);

  // Sync ambient playback with Zen Mode state and Scene
  useEffect(() => {
    if (zenActive && ambientEnabled) {
      const preset: AmbientSoundPreset = zenSceneId === "river" ? "river" : "forest";
      ambientEngine.start({ preset, volume: ambientVolume });
    } else {
      ambientEngine.stop();
    }
  }, [zenActive, ambientEnabled, zenSceneId, ambientVolume]);

  return {
    ambientEnabled,
    toggleAmbient,
    ambientVolume,
    updateAmbientVolume,
  };
}
