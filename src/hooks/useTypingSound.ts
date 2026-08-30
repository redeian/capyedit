import { useState, useEffect, useCallback } from "react";
import { playKeystrokeSound, type TypingSoundStyle } from "../lib/typingSound";

const SOUND_ENABLED_KEY = "capyedit_typing_sound_enabled";
const SOUND_STYLE_KEY = "capyedit_typing_sound_style";
const SOUND_VOLUME_KEY = "capyedit_typing_sound_volume";

export function useTypingSound() {
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem(SOUND_ENABLED_KEY);
    return saved !== null ? saved === "true" : true; // Default ON
  });

  const [soundStyle, setSoundStyle] = useState<TypingSoundStyle>(() => {
    const saved = localStorage.getItem(SOUND_STYLE_KEY) as TypingSoundStyle | null;
    return saved || "typewriter";
  });

  const [volume, setVolume] = useState<number>(() => {
    const saved = localStorage.getItem(SOUND_VOLUME_KEY);
    return saved !== null ? parseFloat(saved) : 0.25;
  });

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      localStorage.setItem(SOUND_ENABLED_KEY, String(next));
      return next;
    });
  }, []);

  const updateSoundStyle = useCallback((style: TypingSoundStyle) => {
    setSoundStyle(style);
    localStorage.setItem(SOUND_STYLE_KEY, style);
  }, []);

  const updateVolume = useCallback((vol: number) => {
    setVolume(vol);
    localStorage.setItem(SOUND_VOLUME_KEY, String(vol));
  }, []);

  const playKey = useCallback(
    (key: string) => {
      if (!soundEnabled) return;
      playKeystrokeSound(key, { style: soundStyle, volume });
    },
    [soundEnabled, soundStyle, volume],
  );

  // Global keystroke listener for editing areas
  useEffect(() => {
    if (!soundEnabled) return;

    const handler = (e: KeyboardEvent) => {
      // Ignore modifier keys alone (Cmd, Shift, Ctrl, Alt, CapsLock)
      if (["Meta", "Control", "Alt", "Shift", "CapsLock", "Tab", "Escape"].includes(e.key)) {
        return;
      }
      // If user is doing Cmd+S, Cmd+Z, Cmd+C, etc. skip keystroke audio
      if (e.metaKey || e.ctrlKey) {
        return;
      }
      playKey(e.key);
    };

    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [soundEnabled, playKey]);

  return {
    soundEnabled,
    toggleSound,
    soundStyle,
    updateSoundStyle,
    volume,
    updateVolume,
    playKey,
  };
}
