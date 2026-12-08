// ---------------------------------------------------------------------------
// Controls component (playback controls)
// ---------------------------------------------------------------------------

"use client";

import { useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { PrimaryButton } from "@/components/ui/primary-button";
import { SecondaryButton } from "@/components/ui/secondary-button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronsRight,
  RotateCcw,
  Volume2,
  VolumeX,
  AudioLines,
  Repeat,
} from "lucide-react";
import { SPEEDS } from "@/lib/constants";

interface ControlsProps {
  stepIdx: number;
  steps: any[];
  atEnd: boolean;
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  speedMs: number;
  setSpeedMs: (v: number) => void;
  narrate: boolean;
  setNarrate: (v: boolean) => void;
  sfxOn: boolean;
  setSfxOn: (v: boolean) => void;
  loop: boolean;
  setLoop: (v: boolean) => void;
  predictMode: boolean;
  setPredictMode: (v: boolean) => void;
  predScore: { correct: number; wrong: number; streak: number; best: number };
  pendingQ: any;
  stop: () => void;
  requestNext: () => void;
  setStepIdx: (idx: number) => void;
  setPausedByBreakpoint: (v: boolean) => void;
  pausedByBreakpoint: boolean;
  setPredictMode: (v: boolean) => void;
  setPendingQ: (q: any) => void;
  predScore: { correct: number; wrong: number; streak: number; best: number };
  setPredScore: (s: { correct: number; wrong: number; streak: number; best: number }) => void;
  setStepIdx: (idx: number) => void;
  steps: any[];
  flow: any;
}

export function Controls({
  stepIdx,
  steps,
  atEnd,
  playing,
  setPlaying,
  speedMs,
  setSpeedMs,
  narrate,
  setNarrate,
  sfxOn,
  setSfxOn,
  loop,
  setLoop,
  predictMode,
  setPredictMode,
  predScore,
  pendingQ,
  stop,
  requestNext,
  setStepIdx,
  setPausedByBreakpoint,
  pausedByBreakpoint,
  setPredictMode,
  setPendingQ,
  predScore,
  setPredScore,
  setStepIdx,
  steps: stepsProp,
  flow,
}: ControlsProps) {
  const resolvePrediction = useCallback(
    (correct: boolean) => {
      const streak = correct ? predScore.streak + 1 : 0;
      setPredScore((s) => ({
        correct: s.correct + (correct ? 1 : 0),
        wrong: s.wrong + (correct ? 0 : 1),
        streak,
        best: Math.max(s.best, streak),
      }));
      // award([{ type: "predict", correct, streak }]); // handled by parent
      setPendingQ(null);
      stop();
      setStepIdx((i) => Math.min(i + 1, steps.length - 1));
    },
    [predScore, setPredScore, setPendingQ, stop, setStepIdx, steps]
  );

  const skipPrediction = useCallback(() => {
    setPendingQ(null);
    setPredScore((s) => ({ ...s, streak: 0 }));
    stop();
    setStepIdx((i) => Math.min(i + 1, steps.length - 1));
  }, [setPendingQ, setPredScore, stop, setStepIdx]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon"
          className="h-11 w-11"
          onClick={() => {
            stop();
            setStepIdx(0);
          }}
          aria-label="Reset to first step"
        >
          <RotateCcw className="h-4 w-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="h-11 w-11"
          onClick={() => {
            stop();
            setStepIdx((i) => Math.max(i - 1, 0));
          }}
          disabled={stepIdx <= 0}
          aria-label="Previous step"
        >
          <SkipBack className="h-4 w-4" />
        </Button>
        <Button
          onClick={() => {
            if (predictMode) return;
            if (atEnd) {
              setStepIdx(0);
              setPausedByBreakpoint(false);
              setPlaying(true);
            } else {
              setPausedByBreakpoint(false);
              setPlaying((p) => !p);
            }
          }}
          className="h-11 w-14 bg-emerald-600 text-white hover:bg-emerald-700"
          aria-label={predictMode ? "Play disabled in predict mode" : playing ? "Pause" : "Play"}
          title={predictMode ? "Playback is disabled while Predict mode is on" : undefined}
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="h-11 w-11"
          onClick={requestNext}
          disabled={atEnd}
          aria-label="Next step"
        >
          <SkipForward className="h-4 w-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="h-11 w-11"
          onClick={() => {
            stop();
            setStepIdx(Math.max(steps.length - 1, 0));
          }}
          disabled={atEnd}
          aria-label="Jump to last step"
          title="Jump to last step (End)"
        >
          <ChevronsRight className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex min-w-[180px] flex-1 flex-col gap-1">
        <div className="flex items-center gap-3">
          <TimelineScrubber
            steps={steps}
            stepIdx={Math.min(stepIdx, steps.length - 1)}
            breakpoints={breakpoints}
            nodeKind={
              flow
                ? (id: string) => flow.nodes.get(id)?.kind
                : undefined
            }
            onJump={(i) => {
              stop();
              setStepIdx(i);
            }}
          />
          <span className="w-20 shrink-0 text-center font-mono text-xs text-zinc-500">
            {Math.min(stepIdx, steps.length - 1)}/{steps.length - 1}
          </span>
        </div>
      </div>

      <Select
        value={String(speedMs)}
        onValueChange={(v) => setSpeedMs(Number(v))}
      >
        <SelectTrigger className="h-11 w-[92px]" aria-label="Playback speed">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SPEEDS.map((s) => (
            <SelectItem key={s.value} value={s.value}>
              {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* narration toggle */}
      <Button
        variant={narrate ? "default" : "outline"}
        size="icon"
        onClick={() => setNarrate((v) => !v)}
        className={`h-11 w-11 ${narrate ? "bg-emerald-600 text-white hover:bg-emerald-700" : ""}`}
        aria-pressed={narrate}
        aria-label="Narrate steps aloud"
        title="Narrate each step aloud (N) — uses your browser's speech synthesis"
      >
        {narrate ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
      </Button>

      {/* sound effects toggle */}
      <Button
        variant={sfxOn ? "default" : "outline"}
        size="icon"
        onClick={() => setSfxOn((v) => !v)}
        className={`h-11 w-11 ${sfxOn ? "bg-emerald-600 text-white hover:bg-emerald-700" : ""}`}
        aria-pressed={sfxOn}
        aria-label="Toggle sound effects"
        title="Sound effects (S) — blips for value changes, loop breaks, prints, calls and finish"
      >
        <AudioLines
          className={`h-4 w-4 transition-opacity ${sfxOn ? "" : "opacity-40"}`}
        />
      </Button>

      {/* loop playback toggle */}
      <Button
        variant={loop ? "default" : "outline"}
        size="icon"
        onClick={() => setLoop((v) => !v)}
        className={`h-11 w-11 ${loop ? "bg-emerald-600 text-white hover:bg-emerald-700" : ""}`}
        aria-pressed={loop}
        aria-label="Loop playback"
        title="Loop playback (L) — restart from step 1 when the end is reached"
      >
        <Repeat className="h-4 w-4" />
      </Button>

      {/* predict mode toggle + score */}
      <div className="flex items-center gap-2">
        <Button
          variant={predictMode ? "default" : "outline"}
          onClick={() => {
            setPredictMode((m) => !m);
            setPendingQ(null);
          }}
          className={`h-11 ${predictMode ? "bg-violet-600 text-white hover:bg-violet-700" : ""}`}
          aria-pressed={predictMode}
          title="Guess what happens next before each step"
        >
          <Target className="h-4 w-4" />
          <span className="ml-1.5 hidden sm:inline">Predict</span>
        </Button>
        {predictMode && (predScore.correct > 0 || predScore.wrong > 0) && (
          <div className="flex items-center gap-1.5 text-xs text-zinc-500" aria-label="Prediction score">
            <span className="flex items-center gap-0.5 text-emerald-600">
              <Check className="h-3.5 w-3.5" />
              {predScore.correct}
            </span>
            <span className="flex items-center gap-0.5 text-rose-500">
              <X className="h-3.5 w-3.5" />
              {predScore.wrong}
            </span>
            {predScore.streak >= 2 && (
              <span className="flex items-center gap-0.5 text-amber-600">
                <Flame className="h-3.5 w-3.5" />
                {predScore.streak}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}