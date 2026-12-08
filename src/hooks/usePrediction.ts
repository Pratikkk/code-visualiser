// ---------------------------------------------------------------------------
// Prediction hook: handles guess-the-next-step prediction mode
// ---------------------------------------------------------------------------

import { useCallback, useState } from "react";
import { makePrediction, PredictQuestion } from "@/lib/predict";
import { award } from "@/lib/learning";
import type { Step, FlowGraph } from "@/lib/interpreter";

interface UsePredictionOptions {
  steps: any[];
  stepIdx: number;
  flow: any;
  predictMode: boolean;
  setPredictMode: (v: boolean) => void;
  pendingQ: PredictQuestion | null;
  setPendingQ: (q: PredictQuestion | null) => void;
  predScore: { correct: number; wrong: number; streak: number; best: number };
  setPredScore: (s: { correct: number; wrong: number; streak: number; best: number }) => void;
  stop: () => void;
  setStepIdx: (idx: number | ((prev: number) => number)) => void;
  award: (events: any[]) => void;
}

export function usePrediction({
  steps,
  stepIdx,
  flow,
  predictMode,
  setPredictMode,
  pendingQ,
  setPendingQ,
  predScore,
  setPredScore,
  stop,
  setStepIdx,
  award,
}: UsePredictionOptions) {
  const requestNext = useCallback(() => {
    if (steps.length === 0) return;
    const nextIdx = Math.min(stepIdx + 1, steps.length - 1);
    if (nextIdx === stepIdx) return;
    if (predictMode && !pendingQ) {
      const q = makePrediction(steps, stepIdx, flow);
      if (q) {
        stop();
        setPendingQ(q);
        return;
      }
    }
    stop();
    setStepIdx(nextIdx);
  }, [steps, stepIdx, flow, predictMode, pendingQ, stop, setPendingQ, setStepIdx]);

  const resolvePrediction = useCallback(
    (correct: boolean) => {
      const streak = correct ? predScore.streak + 1 : 0;
      setPredScore((s) => ({
        correct: s.correct + (correct ? 1 : 0),
        wrong: s.wrong + (correct ? 0 : 1),
        streak,
        best: Math.max(s.best, streak),
      }));
      award([{ type: "predict", correct, streak }]);
      setPendingQ(null);
      stop();
      setStepIdx((i) => Math.min(i + 1, steps.length - 1));
    },
    [predScore, setPredScore, setPendingQ, stop, setStepIdx, award, steps]
  );

  const skipPrediction = useCallback(() => {
    setPendingQ(null);
    setPredScore((s) => ({ ...s, streak: 0 }));
    stop();
    setStepIdx((i) => Math.min(i + 1, steps.length - 1));
  }, [setPendingQ, setPredScore, stop, setStepIdx]);

  return { requestNext, resolvePrediction, skipPrediction };
}