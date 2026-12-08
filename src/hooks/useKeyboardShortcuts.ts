// ---------------------------------------------------------------------------
// Keyboard shortcuts hook
// ---------------------------------------------------------------------------

import { useCallback, useEffect } from "react";
import type { Step, FlowGraph } from "@/lib/interpreter";

interface UseKeyboardShortcutsOptions {
  steps: Step[];
  stepIdx: number;
  setStepIdx: (idx: number | ((prev: number) => number)) => void;
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  predictMode: boolean;
  pendingQ: any;
  stop: () => void;
  requestNext: () => void;
  jumpOutput: (dir: 1 | -1) => void;
  handleToggleBreakpoint: (line: number) => void;
  undo: () => void;
  redo: () => void;
  setLoop: (v: boolean | ((prev: boolean) => boolean)) => void;
  setNarrate: (v: boolean | ((prev: boolean) => boolean)) => void;
  setSfxOn: (v: boolean | ((prev: boolean) => boolean)) => void;
  setPredictMode: (v: boolean | ((prev: boolean) => boolean)) => void;
  setShortcutsOpen: (v: boolean | ((prev: boolean) => boolean)) => void;
  flow: FlowGraph | null;
  steps: any[];
  stepIdx: number;
  narrate: boolean;
}

export function useKeyboardShortcuts({
  steps,
  stepIdx,
  setStepIdx,
  playing,
  setPlaying,
  predictMode,
  pendingQ,
  stop,
  requestNext,
  jumpOutput,
  handleToggleBreakpoint,
  undo,
  redo,
  setLoop,
  setNarrate,
  setSfxOn,
  setPredictMode,
  setShortcutsOpen,
  flow,
  narrate,
}: UseKeyboardShortcutsOptions) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT") return;

      if (e.key === "ArrowRight") {
        e.preventDefault();
        requestNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        stop();
        setStepIdx((i) => Math.max(i - 1, 0));
      } else if (e.key === " ") {
        e.preventDefault();
        if (predictMode) return;
        setPlaying((p) => !p);
      } else if (e.key === "Home") {
        e.preventDefault();
        stop();
        setStepIdx(0);
      } else if (e.key === "End") {
        e.preventDefault();
        stop();
        setStepIdx(Math.max(steps.length - 1, 0));
      } else if (e.key === "[") {
        e.preventDefault();
        jumpOutput(-1);
      } else if (e.key === "]") {
        e.preventDefault();
        jumpOutput(1);
      } else if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
      } else if (e.key.toLowerCase() === "b") {
        const ln = steps[Math.min(stepIdx, steps.length - 1)]?.line;
        if (ln && ln > 0) handleToggleBreakpoint(ln);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && e.shiftKey) {
        e.preventDefault();
        redo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (e.key.toLowerCase() === "l") {
        e.preventDefault();
        setLoop((l) => !l);
      } else if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        setNarrate((v) => !v);
      } else if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        setSfxOn((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    requestNext,
    predictMode,
    stop,
    jumpOutput,
    handleToggleBreakpoint,
    undo,
    redo,
    steps,
    stepIdx,
    narrate,
  ]);
}