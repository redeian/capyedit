import { useState, useEffect, useCallback } from "react";
import {
  skyrimAudioEngine,
  type SkyrimSoundscapePreset,
  SKYRIM_PRESETS,
} from "../lib/skyrimAudio";

const AUDIO_ENABLED_KEY = "capyedit_skyrim_audio_enabled";
const SOUNDSCAPE_KEY = "capyedit_skyrim_soundscape";
const VOLUME_KEY = "capyedit_skyrim_volume";

export function useSkyrimAudio(zenActive: boolean) {
  const [skyrimAudioEnabled, setSkyrimAudioEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem(AUDIO_ENABLED_KEY);
    return saved !== null ? saved === "true" : true; // Default ON
  });

  const [soundscape, setSoundscape] = useState<SkyrimSoundscapePreset>(() => {
    const saved = localStorage.getItem(SOUNDSCAPE_KEY) as SkyrimSoundscapePreset | null;
    if (saved && SKYRIM_PRESETS.some((p) => p.id === saved)) {
      return saved;
    }
    return "throat-of-the-world";
  });

  const [volume, setVolume] = useState<number>(() => {
    const saved = localStorage.getItem(VOLUME_KEY);
    return saved !== null ? parseFloat(saved) : 0.35;
  });

  const toggleSkyrimAudio = useCallback(() => {
    setSkyrimAudioEnabled((prev) => {
      const next = !prev;
      localStorage.setItem(AUDIO_ENABLED_KEY, String(next));
      return next;
    });
  }, []);

  const updateSoundscape = useCallback((preset: SkyrimSoundscapePreset) => {
    setSoundscape(preset);
    localStorage.setItem(SOUNDSCAPE_KEY, preset);
    skyrimAudioEngine.setPreset(preset);
  }, []);

  const cycleSoundscape = useCallback(() => {
    setSoundscape((curr) => {
      const idx = SKYRIM_PRESETS.findIndex((p) => p.id === curr);
      const nextPreset = SKYRIM_PRESETS[(idx + 1) % SKYRIM_PRESETS.length].id;
      localStorage.setItem(SOUNDSCAPE_KEY, nextPreset);
      skyrimAudioEngine.setPreset(nextPreset);
      return nextPreset;
    });
  }, []);

  const updateVolume = useCallback((vol: number) => {
    setVolume(vol);
    localStorage.setItem(VOLUME_KEY, String(vol));
    skyrimAudioEngine.setVolume(vol);
  }, []);

  // Synchronize audio engine with Zen Mode status and soundscape settings
  useEffect(() => {
    if (zenActive && skyrimAudioEnabled) {
      skyrimAudioEngine.start({ preset: soundscape, volume });
    } else {
      skyrimAudioEngine.stop();
    }
  }, [zenActive, skyrimAudioEnabled, soundscape, volume]);

  return {
    skyrimAudioEnabled,
    toggleSkyrimAudio,
    soundscape,
    updateSoundscape,
    cycleSoundscape,
    volume,
    updateVolume,
  };
}
