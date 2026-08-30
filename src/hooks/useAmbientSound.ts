import { useState, useEffect, useCallback } from "react";
import { ambientEngine, type AmbientSoundPreset, AMBIENT_PRESETS } from "../lib/ambientSound";

const AMBIENT_ENABLED_KEY = "capyedit_zen_ambient_sound_enabled";
const AMBIENT_PRESET_KEY = "capyedit_zen_ambient_sound_preset";
const AMBIENT_VOLUME_KEY = "capyedit_zen_ambient_sound_volume";

export function useAmbientSound(zenActive: boolean) {
  const [ambientEnabled, setAmbientEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem(AMBIENT_ENABLED_KEY);
    return saved !== null ? saved === "true" : true; // Default ON
  });

  const [ambientPreset, setAmbientPreset] = useState<AmbientSoundPreset>(() => {
    const saved = localStorage.getItem(AMBIENT_PRESET_KEY) as AmbientSoundPreset | null;
    if (saved && AMBIENT_PRESETS.some((p) => p.id === saved)) {
      return saved;
    }
    return "forest";
  });

  const [ambientVolume, setAmbientVolume] = useState<number>(() => {
    const saved = localStorage.getItem(AMBIENT_VOLUME_KEY);
    return saved !== null ? parseFloat(saved) : 0.22;
  });

  const toggleAmbient = useCallback(() => {
    setAmbientEnabled((prev) => {
      const next = !prev;
      localStorage.setItem(AMBIENT_ENABLED_KEY, String(next));
      return next;
    });
  }, []);

  const updateAmbientPreset = useCallback((preset: AmbientSoundPreset) => {
    setAmbientPreset(preset);
    localStorage.setItem(AMBIENT_PRESET_KEY, preset);
    ambientEngine.setPreset(preset);
  }, []);

  const cycleAmbientPreset = useCallback(() => {
    setAmbientPreset((curr) => {
      const idx = AMBIENT_PRESETS.findIndex((p) => p.id === curr);
      const nextPreset = AMBIENT_PRESETS[(idx + 1) % AMBIENT_PRESETS.length].id;
      localStorage.setItem(AMBIENT_PRESET_KEY, nextPreset);
      ambientEngine.setPreset(nextPreset);
      return nextPreset;
    });
  }, []);

  const updateAmbientVolume = useCallback((vol: number) => {
    setAmbientVolume(vol);
    localStorage.setItem(AMBIENT_VOLUME_KEY, String(vol));
    ambientEngine.setVolume(vol);
  }, []);

  // Sync ambient playback with Zen Mode state and Preset
  useEffect(() => {
    if (zenActive && ambientEnabled) {
      ambientEngine.start({ preset: ambientPreset, volume: ambientVolume });
    } else {
      ambientEngine.stop();
    }
  }, [zenActive, ambientEnabled, ambientPreset, ambientVolume]);

  return {
    ambientEnabled,
    toggleAmbient,
    ambientPreset,
    updateAmbientPreset,
    cycleAmbientPreset,
    ambientVolume,
    updateAmbientVolume,
  };
}
