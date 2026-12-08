// ---------------------------------------------------------------------------
// Preferences hook: restores and saves user preferences
// ---------------------------------------------------------------------------

import { useEffect, useRef } from "react";

interface UsePreferencesOptions {
  speedMs: number;
  setSpeedMs: (v: number) => void;
  narrate: boolean;
  setNarrate: (v: boolean) => void;
  loop: boolean;
  setLoop: (v: boolean) => void;
  sfxOn: boolean;
  setSfxOn: (v: boolean) => void;
}

export function usePreferences({
  speedMs,
  setSpeedMs,
  narrate,
  setNarrate,
  loop,
  setLoop,
  sfxOn,
  setSfxOn,
}: UsePreferencesOptions) {
  const prefsRestoredRef = useRef(false);

  // restore saved playback preferences after mount
  useEffect(() => {
    try {
      const savedSpeed = Number(localStorage.getItem("cv-speed"));
      if (SPEEDS.some((s) => s.value === String(savedSpeed))) setSpeedMs(savedSpeed);
      setNarrate(localStorage.getItem("cv-narrate") === "1");
      setLoop(localStorage.getItem("cv-loop") === "1");
      setSfxOn(localStorage.getItem("cv-sfx") !== "0");
    } catch {
      /* storage unavailable (private mode) */
    }
    prefsRestoredRef.current = true;
  }, [setSpeedMs, setNarrate, setLoop, setSfxOn]);

  // remember playback preferences across refreshes
  useEffect(() => {
    if (!prefsRestoredRef.current) return;
    try {
      localStorage.setItem("cv-speed", String(speedMs));
      localStorage.setItem("cv-narrate", narrate ? "1" : "0");
      localStorage.setItem("cv-loop", loop ? "1" : "0");
    } catch {
      /* storage unavailable (private mode) */
    }
  }, [speedMs, narrate, loop]);

  // keep the sound engine in sync with the toggle
  useEffect(() => {
    // sfx.setEnabled(sfxOn); // handled by usePlayback
    if (!prefsRestoredRef.current) return;
    try {
      localStorage.setItem("cv-sfx", sfxOn ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  }, [sfxOn]);
}