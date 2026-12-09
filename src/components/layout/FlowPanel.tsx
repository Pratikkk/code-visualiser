// ---------------------------------------------------------------------------
// Flow Panel component (center panel)
// ---------------------------------------------------------------------------

"use client";

import { useCallback, useMemo } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PrimaryButton } from "@/components/ui/primary-button";
import { SecondaryButton } from "@/components/ui/secondary-button";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FlowChartCanvas } from "@/components/visualizer/FlowChartCanvas";
import { SqlTablesView } from "@/components/visualizer/SqlTablesView";
import { TimelineScrubber } from "@/components/visualizer/TimelineScrubber";
import { SchemaDesigner } from "@/components/visualizer/SchemaDesigner";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronsRight,
  RotateCcw,
  Workflow,
  Sparkles,
  MousePointerClick,
  AudioLines,
  Undo2,
  Redo2,
  Code2,
  Loader2,
  Target,
  Check,
  X,
  Flame,
  CircleDot,
  HelpCircle,
  Keyboard,
  Share2,
  BarChart3,
  FileDown,
  Repeat,
  Layers,
  Volume2,
  VolumeX,
  Gauge,
  Wand2,
  Table2,
  Flag,
  Settings,
} from "lucide-react";
import { SPEEDS } from "@/lib/constants";

interface FlowPanelProps {
  flow: any;
  isSql: boolean;
  sqlRun: any;
  steps: any[];
  stepIdx: number;
  setStepIdx: (val: any) => void;
  activeNodeId: string | null;
  visitedIds: Set<string>;
  selectedNodeId: string | null;
  onSelect: (id: string) => void;
  visual: any;
  analyzing: boolean;
  atEnd: boolean;
  playing: boolean;
  setPlaying: (val: any) => void;
  speedMs: number;
  setSpeedMs: (v: number) => void;
  narrate: boolean;
  setNarrate: (val: any) => void;
  sfxOn: boolean;
  setSfxOn: (val: any) => void;
  loop: boolean;
  setLoop: (val: any) => void;
  predictMode: boolean;
  setPredictMode: (val: any) => void;
  predScore: { correct: number; wrong: number; streak: number; best: number };
  pendingQ: any;
  stop: () => void;
  requestNext: () => void;
  currentStep: any;
  pausedByBreakpoint: boolean;
  language: string;
  langLabel: (id: string) => string;
  copyShareLink: () => void;
  exportReport: () => void;
  setSchemaOpen: (open: boolean) => void;
  learning: any;
  levelForXp: (xp: number) => { level: number; title: string };
  sideTab: string | null;
  setSideTab: (tab: string) => void;
  complexity: any;
  insights: any;
  handleNodeClick: (id: string) => void;
  breakpoints: Set<number>;
  setPausedByBreakpoint: (val: any) => void;
  setPendingQ: (val: any) => void;
  runsLocally: boolean;
  runVisualize: () => void;
  langSamples: Record<string, any>;
  dailyChallenge: any;
  dailyDone: boolean;
  challengeLoaded: boolean;
  loadSample: (id: string) => void;
  onPredictModeToggle: () => void;
  onLoadChallenge: () => void;
}

export function FlowPanel({
  flow,
  isSql,
  sqlRun,
  steps,
  stepIdx,
  setStepIdx,
  activeNodeId,
  visitedIds,
  selectedNodeId,
  onSelect,
  visual,
  analyzing,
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
  currentStep,
  pausedByBreakpoint,
  language,
  langLabel,
  copyShareLink,
  exportReport,
  setSchemaOpen,
  learning,
  levelForXp,
  sideTab,
  setSideTab,
  complexity,
  insights,
  handleNodeClick,
  breakpoints,
  setPausedByBreakpoint,
  setPendingQ,
  runsLocally,
  runVisualize,
  langSamples,
  dailyChallenge,
  dailyDone,
  challengeLoaded,
  loadSample,
  onLoadChallenge,
}: FlowPanelProps) {
  return (
    <Card className="flex flex-col border-zinc-200 shadow-sm xl:h-[calc(100vh-8.5rem)] h-full w-full">
      <CardHeader className="flex-row items-center justify-between px-4 pt-4 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm text-zinc-700">
          <Workflow className="h-4 w-4 text-emerald-600" />
          {isSql ? "Database visualizer" : "Execution flow"}
        </CardTitle>
        <div className="flex items-center gap-3">
          {!isSql && (
            <div className="hidden items-center gap-3 text-[11px] text-zinc-500 sm:flex">
              <span className="flex items-center gap-1">
                <span className="inline-block h-3 w-4 rounded-sm border border-zinc-400 bg-white" /> step
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-3 w-3 rotate-45 border border-amber-500 bg-amber-50" /> decision
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-3 w-4 -skew-x-12 rounded-sm border border-emerald-500 bg-emerald-50" /> output
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-amber-500" /> loop
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-3 w-4 rounded-full bg-emerald-300" /> trail
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block rounded-full bg-slate-600 px-1.5 text-[9px] font-bold leading-4 text-slate-100">7</span> value
              </span>
            </div>
          )}
          {isSql && (
            <div className="hidden items-center gap-3 text-[11px] text-zinc-500 sm:flex">
              <span className="flex items-center gap-1">
                <span className="inline-block h-3 w-3 rounded-sm bg-emerald-200" /> added
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-3 w-3 rounded-sm bg-amber-200" /> updated
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-3 w-3 rounded-sm bg-rose-200" /> deleted
              </span>
            </div>
          )}
          <div className="flex items-center gap-1 border-l border-zinc-200 pl-3">
            <button
              onClick={() => setSideTab("progress")}
              className="flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-emerald-700"
              aria-label="Open learning progress"
              title={`Learning progress — level ${levelForXp(learning.xp).level} (${levelForXp(learning.xp).title}), ${learning.streakDays}-day streak`}
            >
              <Flame
                className={`h-3.5 w-3.5 ${learning.streakDays > 0 ? "text-amber-500" : "text-zinc-400"}`}
                aria-hidden
              />
              <span className="font-mono">LVL {levelForXp(learning.xp).level}</span>
            </button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-zinc-500 hover:text-emerald-700"
              onClick={copyShareLink}
              aria-label="Copy share link"
              title="Copy a link that reopens this exact program"
            >
              <Share2 className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-zinc-500 hover:text-emerald-700"
              onClick={exportReport}
              disabled={steps.length === 0}
              aria-label="Export execution report as Markdown"
              title="Export execution report (.md)"
            >
              <FileDown className="h-4 w-4" />
            </Button>
            {isSql && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-zinc-500 hover:text-emerald-700"
                onClick={() => setSchemaOpen(true)}
                aria-label="Open schema designer"
                title="Schema designer — generate sample data from CREATE TABLE DDL"
              >
                <Table2 className="h-4 w-4" />
              </Button>
            )}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-zinc-500 hover:text-emerald-700"
                  aria-label="Execution insights"
                  title="Execution insights"
                >
                  <BarChart3 className="h-4 w-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72">
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-700">
                  <Layers className="h-4 w-4 text-emerald-600" />
                  Execution insights
                </div>
                {steps.length === 0 ? (
                  <p className="mt-2 text-sm text-zinc-400">
                    Visualize a program to see step counts, output stats and the hottest lines.
                  </p>
                ) : (
                  <>
                    {complexity.estimate && (
                      <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5">
                        <div className="flex items-center gap-2">
                          <Gauge className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span className="font-mono text-sm font-bold text-emerald-800">{complexity.estimate}</span>
                          <span className="text-[11px] font-medium text-emerald-700">estimated time</span>
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-emerald-800/80">{complexity.basis}.</p>
                        {complexity.recursion && (
                          <p className="mt-0.5 text-[11px] leading-snug text-emerald-800/80">
                            Recursion: {complexity.recursion}.
                          </p>
                        )}
                      </div>
                    )}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-zinc-100 bg-zinc-50 p-2 text-center">
                        <div className="font-mono text-lg font-semibold text-zinc-800">{insights.total}</div>
                        <div className="text-[11px] text-zinc-500">steps</div>
                      </div>
                      <div className="rounded-lg border border-zinc-100 bg-zinc-50 p-2 text-center">
                        <div className="font-mono text-lg font-semibold text-zinc-800">{insights.outputs}</div>
                        <div className="text-[11px] text-zinc-500">output lines</div>
                      </div>
                      <div className="rounded-lg border border-zinc-100 bg-zinc-50 p-2 text-center">
                        <div className="font-mono text-lg font-semibold text-zinc-800">{insights.uniqueLines}</div>
                        <div className="text-[11px] text-zinc-500">lines executed</div>
                      </div>
                      <div className="rounded-lg border border-zinc-100 bg-zinc-50 p-2 text-center">
                        <div className="font-mono text-lg font-semibold text-zinc-800">{insights.calls}</div>
                        <div className="text-[11px] text-zinc-500">function calls</div>
                      </div>
                    </div>
                    {insights.hot.length > 0 && (
                      <div className="mt-3">
                        <p className="mb-1.5 text-xs font-medium text-zinc-500">Hottest lines</p>
                        <ul className="space-y-1.5">
                          {insights.hot.map(([line, hits]) => (
                            <li key={line} className="flex items-center gap-2 text-xs">
                              <span className="w-10 shrink-0 font-mono text-zinc-500">L{line}</span>
                              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-zinc-100">
                                <div
                                  className="h-full rounded-full bg-emerald-500"
                                  style={{ width: `${Math.max((hits / insights.maxHits) * 100, 6)}%` }}
                                />
                              </div>
                              <span className="w-8 shrink-0 text-right font-mono text-zinc-400">{hits}×</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </PopoverContent>
            </Popover>
          </div>
        </div>
      </CardHeader>
      <CardContent className="relative flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4">
        {analyzing ? (
          <div
            className="flex min-h-[420px] flex-1 flex-col items-center justify-center gap-5 rounded-lg border border-zinc-200 bg-white"
            aria-live="polite"
            aria-busy="true"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <Loader2 className="h-7 w-7 animate-spin" />
            </div>
            <p className="text-sm font-medium text-zinc-600">
              Analyzing your {langLabel(language)}…
            </p>
            <div className="w-full max-w-sm space-y-2.5" aria-hidden="true">
              <div className="h-3 w-3/4 animate-pulse rounded-full bg-zinc-200" />
              <div className="h-3 w-full animate-pulse rounded-full bg-zinc-100" />
              <div className="h-3 w-2/3 animate-pulse rounded-full bg-zinc-100" />
              <div className="h-3 w-1/2 animate-pulse rounded-full bg-zinc-200" />
            </div>
          </div>
        ) : (flow || isSql) && steps.length > 0 ? (
          <>
            <div className="min-h-[420px] flex-1 overflow-hidden rounded-lg border border-zinc-200 bg-white xl:h-auto">
              {isSql && sqlRun ? (
                <SqlTablesView
                  run={sqlRun}
                  stepIdx={Math.min(stepIdx, steps.length - 1)}
                  onJump={(i) => {
                    stop();
                    setStepIdx(i);
                  }}
                />
              ) : flow ? (
                <FlowChartCanvas
                  flow={flow}
                  activeNodeId={activeNodeId}
                  visitedIds={visitedIds}
                  selectedNodeId={selectedNodeId}
                  onSelect={handleNodeClick}
                  visual={visual}
                />
              ) : null}
            </div>

            {/* current step strip */}
            <div
              className={`rounded-lg border px-3 py-2 text-sm ${
                currentStep?.error
                  ? "border-rose-300 bg-rose-50 text-rose-700"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
              role="status"
              aria-live="polite"
            >
              {currentStep?.error ? (
                <span className="font-medium">Runtime error: {currentStep.error}</span>
              ) : (
                <span className="flex items-center gap-2">
                  <MousePointerClick className="h-4 w-4 shrink-0 text-emerald-600" />
                  <code key={stepIdx} className="strip-in truncate font-mono font-medium">{currentStep?.desc ?? "Ready"}</code>
                  {pausedByBreakpoint && !playing && (
                    <span
                      className="flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800"
                      role="status"
                    >
                      <CircleDot className="h-3 w-3" />
                      breakpoint
                    </span>
                  )}
                  {atEnd && !currentStep?.error && steps.length > 1 && !pausedByBreakpoint && (
                    <span
                      className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white"
                      role="status"
                    >
                      <Flag className="h-3 w-3" />
                      finished
                    </span>
                  )}
                  {currentStep && currentStep.line > 0 && (
                    <span className="ml-auto shrink-0 text-xs text-emerald-600/70">line {currentStep.line}</span>
                  )}
                </span>
              )}
            </div>

            {/* controls */}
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
          </>
        ) : (
          <div className="flex min-h-[420px] flex-1 flex-col items-center justify-center gap-5 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-6 py-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 shadow-inner">
              {isSql ? (
                <Table2 className="h-8 w-8" />
              ) : (
                <Workflow className="h-8 w-8 soft-pulse" />
              )}
            </div>
            <div className="max-w-md">
              <h2 className="text-base font-semibold text-zinc-700">
                {isSql ? "Your database canvas awaits" : "Nothing on the canvas yet"}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-zinc-500">
                {isSql
                  ? "Run a query to watch rows appear, change and disappear table by table — with every step explained."
                  : "Visualize your code to get a step-by-step flowchart with live variables, memory, call stack and console output."}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                size="sm"
                onClick={runVisualize}
                className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
                aria-label={runsLocally ? "Visualize code" : "Analyze code with AI"}
              >
                <Sparkles className="mr-2 h-4 w-4" />
                {runsLocally ? "Visualize now" : "Visualize with AI"}
              </Button>
              {langSamples[0] && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-9"
                  onClick={() => loadSample(langSamples[0].id)}
                  aria-label="Load an example program"
                >
                  Load an example
                </Button>
              )}
            </div>
            <p className="text-xs text-zinc-400">
              Tip: press{" "}
              <kbd className="rounded border border-zinc-300 bg-white px-1 py-0.5 font-mono">
                Ctrl/⌘ + Enter
              </kbd>{" "}
              to visualize, or{" "}
              <kbd className="rounded border border-zinc-300 bg-white px-1 py-0.5 font-mono">?</kbd>{" "}
              for shortcuts
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}