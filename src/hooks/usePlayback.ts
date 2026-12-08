// ---------------------------------------------------------------------------
// Playback hook: handles step-by-step execution, loop, narration, sound effects
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useRef, useState } from "react";
import { classifyStepSound, sfx } from "@/lib/sounds";
import type { Step, FlowGraph } from "@/lib/interpreter";

interface UsePlaybackOptions {
  steps: Step[];
  stepIdx: number;
  setStepIdx: (idx: number | ((prev: number) => number)) => void;
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  loop: boolean;
  narrate: boolean;
  sfxOn: boolean;
  speedMs: number;
  flow: FlowGraph | null;
  breakpoints: Set<number>;
  predictMode: boolean;
  pendingQ: any;
  stop: () => void;
  requestNext: () => void;
}

export function usePlayback({
  steps,
  stepIdx,
  setStepIdx,
  playing,
  setPlaying,
  loop,
  narrate,
  sfxOn,
  speedMs,
  flow,
  breakpoints,
  predictMode,
  pendingQ,
  stop,
  requestNext,
}: UsePlaybackOptions) {
  const prevSfxStepRef = useRef(-1);
  const prefsRestoredRef = useRef(false);

  // playback effect
  useEffect(() => {
    if (!playing || predictMode || steps.length === 0) return;
    const t = setTimeout(() => {
      let next = stepIdx + 1;
      if (next > steps.length - 1) {
        if (loop) {
          next = 0;
        } else {
          setPlaying(false);
          return;
        }
      }
      setStepIdx(next);
      if (breakpoints.has(steps[next].line)) {
        setPlaying(false);
      }
    }, speedMs);
    return () => clearTimeout(t);
  }, [playing, stepIdx, steps, speedMs, breakpoints, predictMode, loop, setPlaying, setStepIdx]);

  // voice narration
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (!narrate) {
      window.speechSynthesis.cancel();
      return;
    }
    const s = steps[Math.min(stepIdx, steps.length - 1)];
    if (!s) return;
    window.speechSynthesis.cancel();
    const text = s.output ? `${s.desc}. Output: ${s.output}` : s.desc;
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  }, [narrate, stepIdx, steps]);

  // sound effects
  const prevSfxStepRef = useRef(-1);
  useEffect(() => {
    const prev = prevSfxStepRef.current;
    prevSfxStepRef.current = stepIdx;
    if (!sfxOn || steps.length === 0 || stepIdx < 0) return;
    const cur = steps[stepIdx];
    if (!cur) return;
    const delta = stepIdx - prev;
    if (delta === -1) {
      sfx.play("back");
      return;
    }
    const landedOnEnd = cur.nodeId === "__end__";
    if (delta !== 1 && !landedOnEnd) return;
    const prevStep = delta === 1 && prev >= 0 && prev < steps.length ? steps[prev] : null;
    const nodeKind = flow?.nodes.get(cur.nodeId)?.kind;
    sfx.play(classifyStepSound(prevStep, cur, nodeKind));
  }, [stepIdx, steps, sfxOn, flow]);

  // restore playback preferences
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

  // sound engine sync
  useEffect(() => {
    sfx.setEnabled(sfxOn);
    if (!prefsRestoredRef.current) return;
    try {
      localStorage.setItem("cv-sfx", sfxOn ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  }, [sfxOn]);

  // restore preferences on mount
  useEffect(() => {
    try {
      const savedSpeed = Number(localStorage.getItem("cv-speed"));
      if (savedSpeed && [900, 420, 180, 70].includes(savedSpeed)) {
        // speed will be set by parent
      }
    } catch {
      /* storage unavailable (private mode) */
    }
    prefsRestoredRef.current = true;
  }, []);
}