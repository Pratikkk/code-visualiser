// ---------------------------------------------------------------------------
// Hook: undo/redo history for breakpoint toggles
// ---------------------------------------------------------------------------

import { useCallback, useMemo, useRef, useState } from "react";

export interface UseBreakpointHistoryResult {
  breakpoints: Set<number>;
  toggleBreakpoint: (line: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  setBreakpoints: (next: Set<number>) => void;
  reset: () => void;
}

/**
 * Manages breakpoint state with an undo/redo history stack.
 *
 * History is capped at 50 entries. Each toggle pushes a snapshot onto the
 * undo stack; undo/redo move between past and future states.
 */
export function useBreakpointHistory(initial: Set<number> = new Set()): UseBreakpointHistoryResult {
  const [breakpoints, setBreakpointsState] = useState<Set<number>>(new Set(initial));
  const historyRef = useRef<Set<number>[]>([]);
  const futureRef = useRef<Set<number>[]>([]);
  const MAX_HISTORY = 50;

  const pushHistory = useCallback((next: Set<number>) => {
    const prev = new Set(breakpoints);
    historyRef.current.push(prev);
    if (historyRef.current.length > MAX_HISTORY) {
      historyRef.current.shift();
    }
    futureRef.current = []; // clear future on new action
    setBreakpointsState(next);
  }, [breakpoints]);

  const toggleBreakpoint = useCallback(
    (line: number) => {
      const next = new Set(breakpoints);
      if (next.has(line)) next.delete(line);
      else next.add(line);
      pushHistory(next);
    },
    [breakpoints, pushHistory]
  );

  const undo = useCallback(() => {
    const prev = historyRef.current.pop();
    if (!prev) return;
    futureRef.current.push(new Set(breakpoints));
    setBreakpointsState(prev);
  }, [breakpoints]);

  const redo = useCallback(() => {
    const next = futureRef.current.pop();
    if (!next) return;
    historyRef.current.push(new Set(breakpoints));
    setBreakpointsState(next);
  }, [breakpoints]);

  const setBreakpoints = useCallback(
    (next: Set<number>) => {
      pushHistory(next);
    },
    [pushHistory]
  );

  const reset = useCallback(() => {
    historyRef.current = [];
    futureRef.current = [];
    setBreakpointsState(new Set(initial));
  }, [initial]);

  const canUndo = historyRef.current.length > 0;
  const canRedo = futureRef.current.length > 0;

  return useMemo(
    () => ({
      breakpoints,
      toggleBreakpoint,
      canUndo,
      canRedo,
      undo,
      redo,
      setBreakpoints,
      reset,
    }),
    [breakpoints, toggleBreakpoint, canUndo, canRedo, undo, redo, setBreakpoints, reset]
  );
}
