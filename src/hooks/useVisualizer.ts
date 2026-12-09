// ---------------------------------------------------------------------------
// Visualizer hook: main application state and logic
// Encapsulates all state, effects, and callbacks previously in page.tsx
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { compileAndTrace, CompileResult } from "@/lib/interpreter";
import { sqlToCompileResult, SqlRunResult } from "@/lib/sql-engine";
import { aiTraceToResult } from "@/lib/ai-trace";
import { SAMPLES, LANGUAGES, type Language } from "@/lib/samples";
import { detectLanguage, confidenceLabel } from "@/lib/detect-language";
import { makePrediction, PredictQuestion } from "@/lib/predict";
import { buildShareUrl, decodeShare } from "@/lib/share";
import { buildReportMarkdown, downloadMarkdown } from "@/lib/report";
import { analyzeComplexity, ComplexityReport } from "@/lib/complexity";
import { buildAIHeaders } from "@/lib/ai-settings";
import { computeVisualState } from "@/lib/visual-state";
import { classifyStepSound, sfx } from "@/lib/sounds";
import { applyEvents, getDailyChallenge, levelForXp, loadLearning, saveLearning, todayISO, EMPTY_LEARNING, type LearningState, type XpEvent } from "@/lib/learning";
import { SPEEDS, SHORTCUTS, LANG_HINTS, KNOWN_LANGS, langLabel } from "@/lib/constants";
import { useBreakpointHistory } from "@/hooks/use-breakpoint-history";
import { useToast } from "@/hooks/use-toast";
import { getRuntimeRegistry } from "@/lib/runtime";

interface UseVisualizerReturn {
  // State
  language: Language;
  setLanguage: (lang: Language) => void;
  code: string;
  setCode: (code: string | ((prev: string) => string)) => void;
  result: CompileResult | null;
  setResult: (result: CompileResult | null) => void;
  sqlRun: SqlRunResult | null;
  setSqlRun: (run: SqlRunResult | null) => void;
  vizCode: string;
  setVizCode: (code: string) => void;
  stepIdx: number;
  setStepIdx: (idx: number | ((prev: number) => number)) => void;
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  speedMs: number;
  setSpeedMs: (v: number) => void;
  selectedNodeId: string | null;
  setSelectedNodeId: (id: string | null) => void;
  analyzing: boolean;
  setAnalyzing: (v: boolean) => void;
  analyzeError: string;
  setAnalyzeError: (v: string) => void;
  isSql: boolean;
  runsLocally: boolean;
  predictMode: boolean;
  setPredictMode: (v: boolean) => void;
  pendingQ: PredictQuestion | null;
  setPendingQ: (q: PredictQuestion | null) => void;
  predScore: { correct: number; wrong: number; streak: number; best: number };
  setPredScore: (s: { correct: number; wrong: number; streak: number; best: number }) => void;
  breakpoints: Set<number>;
  toggleBreakpoint: (line: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  reset: () => void;
  pausedByBreakpoint: boolean;
  setPausedByBreakpoint: (v: boolean) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (v: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (v: boolean) => void;
  schemaOpen: boolean;
  setSchemaOpen: (v: boolean) => void;
  sideTab: string;
  setSideTab: (tab: string) => void;
  loop: boolean;
  setLoop: (v: boolean) => void;
  narrate: boolean;
  setNarrate: (v: boolean) => void;
  sfxOn: boolean;
  setSfxOn: (v: boolean) => void;
  restored: boolean;
  setRestored: (v: boolean) => void;
  learning: LearningState;
  award: (events: XpEvent[]) => void;

  // Derived
  steps: any[];
  flow: any;
  currentStep: any;
  activeNodeId: string | null;
  visitedIds: Set<string>;
  outputsSoFar: string[];
  allOutputs: string[];
  changedNames: Set<string>;
  activeLine: number | null;
  parseErrorLine: number | null;
  visual: any;
  langSamples: any[];
  dailyChallenge: any;
  dailyDone: boolean;
  challengeLoaded: boolean;
  insights: any;
  complexity: ComplexityReport;
  atEnd: boolean;

  // Actions
  visualize: (src: string, lang: Language) => void;
  handleToggleBreakpoint: (line: number) => void;
  jumpOutput: (dir: 1 | -1) => void;
  requestNext: () => void;
  resolvePrediction: (correct: boolean) => void;
  skipPrediction: () => void;
  handleNodeClick: (nodeId: string) => void;
  runVisualize: () => void;
  autoDetectLanguage: () => void;
  loadSample: (id: string) => void;
  changeLanguage: (lang: Language) => void;
  copyShareLink: () => void;
  exportReport: () => void;
  stop: () => void;
}

export function useVisualizer(): UseVisualizerReturn {
  // --------------------------- core state ---------------------------
  const [language, setLanguage] = useState<Language>("javascript");
  const [code, setCode] = useState<string>(SAMPLES[0].code);
  const [result, setResult] = useState<CompileResult | null>(() => compileAndTrace(SAMPLES[0].code));
  const [sqlRun, setSqlRun] = useState<SqlRunResult | null>(null);
  const [vizCode, setVizCode] = useState<string>(SAMPLES[0].code);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(420);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState("");
  const isSql = language === "sql";
  const runsLocally = language === "javascript" || isSql;
  const [predictMode, setPredictMode] = useState(false);
  const [pendingQ, setPendingQ] = useState<PredictQuestion | null>(null);
  const [predScore, setPredScore] = useState({ correct: 0, wrong: 0, streak: 0, best: 0 });
  const {
    breakpoints,
    toggleBreakpoint,
    canUndo,
    canRedo,
    undo,
    redo,
    reset,
  } = useBreakpointHistory();
  const [pausedByBreakpoint, setPausedByBreakpoint] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [schemaOpen, setSchemaOpen] = useState(false);
  const [sideTab, setSideTab] = useState("vars");
  const [loop, setLoop] = useState(false);
  const [narrate, setNarrate] = useState(false);
  const [sfxOn, setSfxOn] = useState(true);
  const [restored, setRestored] = useState(false);
  const outputRef = useRef<HTMLDivElement>(null);
  const analyzeAbortRef = useRef<AbortController | null>(null);
  const { toast } = useToast();

  // --------------------------- learning & engagement ---------------------------
  const [learning, setLearning] = useState<LearningState>(EMPTY_LEARNING);
  const learningRef = useRef(learning);
  learningRef.current = learning;

  const award = useCallback(
    (events: XpEvent[]) => {
      if (events.length === 0) return;
      const res = applyEvents(learningRef.current, events);
      learningRef.current = res.state;
      setLearning(res.state);
      saveLearning(res.state);
      if (res.unlockedAchievements.length > 0) {
        toast({
          title:
            res.unlockedAchievements.length === 1
              ? `Achievement unlocked: ${res.unlockedAchievements[0].title}`
              : `${res.unlockedAchievements.length} achievements unlocked!`,
          description: res.unlockedAchievements.map((a) => a.title).join(" · "),
        });
      } else if (res.leveledUpTo) {
        toast({
          title: `Level up — you are now level ${res.leveledUpTo}`,
          description: `+${res.gainedXp} XP earned. Keep exploring to level up again.`,
        });
      }
    },
    [toast],
  );

  useEffect(() => {
    setLearning(loadLearning());
  }, []);

  const dailyChallenge = useMemo(
    () =>
      getDailyChallenge(
        SAMPLES.map((s) => ({
          sampleId: s.id,
          title: s.name,
          language: s.language,
          code: s.code,
        })),
      ),
    [],
  );
  const dailyDone = learning.stats.dailyCompleted.includes(todayISO());
  const challengeLoaded =
    dailyChallenge !== undefined &&
    vizCode.trim() === dailyChallenge.code.trim() &&
    language === dailyChallenge.language;

  const completedRunRef = useRef("");

  // --------------------------- derived state ---------------------------
  const steps = useMemo(() => result?.steps ?? [], [result]);
  const flow = result?.flow;
  const currentStep = steps.length > 0 ? steps[Math.min(stepIdx, steps.length - 1)] : null;

  useEffect(() => {
    if (steps.length < 2) return;
    const last = Math.min(stepIdx, steps.length - 1);
    if (last !== steps.length - 1) return;
    if (completedRunRef.current === vizCode) return;
    completedRunRef.current = vizCode;
    const events: XpEvent[] = [{ type: "visualize", language }];
    if (challengeLoaded) events.push({ type: "daily-challenge" });
    award(events);
  }, [stepIdx, steps, vizCode, challengeLoaded, award]);

  const activeNodeId = useMemo(() => {
    if (!currentStep || !flow) return null;
    return currentStep.nodeId === "__end__" ? flow.mainEndId ?? null : currentStep.nodeId;
  }, [currentStep, flow]);

  const visitedIds = useMemo(() => {
    const s = new Set<string>();
    for (let i = 0; i <= Math.min(stepIdx, steps.length - 1); i++) {
      let id = steps[i]?.nodeId;
      if (!id) continue;
      if (id === "__end__" && flow) id = flow.mainEndId ?? id;
      s.add(id);
    }
    return s;
  }, [steps, stepIdx, flow]);

  const outputsSoFar = useMemo(() => {
    const out: string[] = [];
    for (let i = 0; i <= Math.min(stepIdx, steps.length - 1); i++) {
      if (steps[i]?.output) out.push(steps[i].output as string);
    }
    return out;
  }, [steps, stepIdx]);

  const allOutputs = useMemo(() => {
    const out: string[] = [];
    for (const s of steps) {
      if (s.output) out.push(s.output);
    }
    return out;
  }, [steps]);

  const changedNames = useMemo(() => {
    const clamped = Math.min(stepIdx, steps.length - 1);
    if (!currentStep || clamped <= 0) return new Set<string>();
    const prev = steps[clamped - 1]?.vars;
    if (!prev) return new Set<string>();
    const before = new Map(prev.map((v) => [v.name, v.value]));
    const changed = new Set<string>();
    for (const v of currentStep.vars) {
      if (before.get(v.name) !== v.value) changed.add(v.name);
    }
    return changed;
  }, [currentStep, steps, stepIdx]);

  const activeLine = currentStep && currentStep.line > 0 ? currentStep.line : null;
  const parseErrorLine = result?.parseError?.line ?? null;

  const visual = useMemo(
    () => computeVisualState(steps, Math.min(stepIdx, steps.length - 1), flow ?? undefined),
    [steps, stepIdx, flow],
  );

  const langSamples = useMemo(() => SAMPLES.filter((s) => s.language === language), [language]);

  const insights = useMemo(() => {
    const lineCounts = new Map<number, number>();
    for (const s of steps) {
      if (s.line > 0) lineCounts.set(s.line, (lineCounts.get(s.line) ?? 0) + 1);
    }
    const hot = [...lineCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return {
      total: steps.length,
      outputs: allOutputs.length,
      uniqueLines: lineCounts.size,
      calls: (result as any)?.calls?.length ?? 0,
      hot,
      maxHits: hot[0]?.[1] ?? 0,
    };
  }, [steps, allOutputs, result]);

  const complexity = useMemo<ComplexityReport>(
    () =>
      isSql
        ? {
            estimate: null,
            basis:
              "SQL runs statement by statement — the step count measures executed statements, not loop iterations.",
            maxLoopDepth: 0,
            recursion: null,
            measured: { steps: steps.length, calls: 0, maxCallDepth: 0, uniqueLines: 0 },
          }
        : analyzeComplexity(vizCode, (result as any)?.program, (result as any)?.calls, steps),
    [isSql, vizCode, result, steps],
  );

  const atEnd = steps.length > 0 && stepIdx >= steps.length - 1;

  // --------------------------- actions ---------------------------
  const visualize = useCallback(async (src: string, lang: Language) => {
    setAnalyzing(true);
    setAnalyzeError("");
    setStepIdx(0);
    setPlaying(false);
    setSelectedNodeId(null);
    setPendingQ(null);
    setPredScore({ correct: 0, wrong: 0, streak: 0, best: 0 });
    reset();
    setPausedByBreakpoint(false);
    setSqlRun(null);
    try {
      if (lang === "javascript") {
        setResult(compileAndTrace(src));
      } else if (lang === "sql") {
        const { result: sqlResult, run } = sqlToCompileResult(src);
        setSqlRun(run);
        setResult(sqlResult);
      } else {
        // Use new runtime system for Python, C++, Java, Go, Ruby
        const registry = getRuntimeRegistry();
        const executionResult = await registry.execute({
          language: lang,
          code: src,
        });

        if (!executionResult.success) {
          throw new Error(executionResult.error || "Execution failed");
        }

        // Convert ExecutionResult to CompileResult format
        setResult({
          steps: executionResult.steps.map((s, i) => ({
            id: s.nodeId,
            nodeId: s.nodeId,
            desc: s.description,
            line: s.line,
            vars: s.variables,
            output: s.output,
            error: s.error,
          })),
          flow: null, // Flow graph not generated by server runtimes yet
          calls: [],
          parseError: executionResult.error ? { line: 0, message: executionResult.error } : null,
        });
      }
      setVizCode(src);
      award([{ type: "visualize", language: lang }]);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setAnalyzeError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setAnalyzing(false);
      analyzeAbortRef.current = null;
    }
  }, [award, reset]);

  const handleToggleBreakpoint = useCallback(
    (line: number) => {
      if (!line || line <= 0) return;
      const had = breakpoints.has(line);
      toggleBreakpoint(line);
      if (!had) award([{ type: "breakpoint" }]);
    },
    [breakpoints, toggleBreakpoint, award],
  );

  const outputIdxs = useMemo(() => {
    const idxs: number[] = [];
    steps.forEach((s, i) => {
      if (s.output) idxs.push(i);
    });
    return idxs;
  }, [steps]);

  const jumpOutput = useCallback(
    (dir: 1 | -1) => {
      if (steps.length === 0) return;
      const cur = Math.min(stepIdx, steps.length - 1);
      if (dir === 1) {
        const next = outputIdxs.find((i) => i > cur);
        if (next !== undefined) {
          setStepIdx(next);
        }
      } else {
        const before = outputIdxs.filter((i) => i < cur);
        const prev = before[before.length - 1];
        if (prev !== undefined) {
          setStepIdx(prev);
        }
      }
    },
    [stepIdx, steps.length, outputIdxs],
  );

  const requestNext = useCallback(() => {
    if (steps.length === 0) return;
    const nextIdx = Math.min(stepIdx + 1, steps.length - 1);
    if (nextIdx === stepIdx) return;
    if (predictMode && !pendingQ) {
      const q = makePrediction(steps, stepIdx, flow ?? undefined);
      if (q) {
        setPendingQ(q);
        return;
      }
    }
    setStepIdx(nextIdx);
  }, [steps, stepIdx, flow, predictMode, pendingQ]);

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
      setStepIdx((i) => Math.min(i + 1, steps.length - 1));
    },
    [predScore, award, setPendingQ, setStepIdx],
  );

  const skipPrediction = useCallback(() => {
    setPendingQ(null);
    setPredScore((s) => ({ ...s, streak: 0 }));
    setStepIdx((i) => Math.min(i + 1, steps.length - 1));
  }, [setPendingQ, setPredScore, setStepIdx]);

  const handleNodeClick = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    const idx = steps.findIndex((st) => {
      const mapped = st.nodeId === "__end__" && flow ? flow.mainEndId : st.nodeId;
      return mapped === nodeId;
    });
    if (idx >= 0) {
      setStepIdx(idx);
    }
  };

  const runVisualize = useCallback(() => {
    const det = detectLanguage(code);
    const useLang = det.confidence >= 0.45 ? det.language : language;
    if (useLang !== language) {
      setLanguage(useLang);
      toast({
        title: `Detected ${langLabel(useLang, LANGUAGES)}`,
        description: `Language auto-detected from your code (${confidenceLabel(det.confidence)} confidence).`,
      });
    }
    visualize(code, useLang);
  }, [code, language, visualize, toast]);

  const autoDetectLanguage = () => {
    if (!code.trim()) {
      toast({
        title: "Nothing to detect",
        description: "Type or paste some code first.",
      });
      return;
    }
    const det = detectLanguage(code);
    setLanguage(det.language);
    toast({
      title: `Looks like ${langLabel(det.language, LANGUAGES)}`,
      description: `${confidenceLabel(det.confidence)} confidence detection.`,
    });
  };

  const loadSample = (id: string) => {
    const sample = SAMPLES.find((s) => s.id === id);
    if (!sample) return;
    setCode(sample.code);
    if (sample.language !== language) setLanguage(sample.language);
    visualize(sample.code, sample.language);
  };

  const changeLanguage = (lang: Language) => {
    if (lang === language) return;
    setLanguage(lang);
    const sample = SAMPLES.find((s) => s.language === lang);
    if (sample) {
      setCode(sample.code);
      visualize(sample.code, lang);
    } else {
      setResult(null);
      setStepIdx(0);
    }
  };

  const copyShareLink = useCallback(() => {
    const url = buildShareUrl(language, code);
    const done = () => {
      award([{ type: "share" }]);
      toast({
        title: "Share link copied",
        description: "Anyone with this link sees your exact code on this visualizer.",
      });
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(url)
        .then(done)
        .catch(() => {
          window.location.hash = `s=${url.split("#s=")[1]}`;
          done();
        });
    } else {
      window.location.hash = `s=${url.split("#s=")[1]}`;
      done();
    }
  }, [language, code, toast, award]);

  const exportReport = useCallback(() => {
    if (steps.length === 0) return;
    const md = buildReportMarkdown({
      language,
      code: vizCode,
      steps,
      outputs: allOutputs,
      callCount: (result as any)?.calls?.length ?? 0,
      breakpoints: [...breakpoints].sort((a, b) => a - b),
    });
    downloadMarkdown("execution-report.md", md);
    toast({
      title: "Report downloaded",
      description: "execution-report.md contains the summary, step log and console output.",
    });
  }, [language, vizCode, steps, allOutputs, result, breakpoints, toast]);

  // --------------------------- effects ---------------------------
  // restore a shared link (#s=...) or the locally saved draft on first mount
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash.startsWith("s=")) {
      const payload = decodeShare(hash.slice(2));
      if (payload?.c) {
        const lang =
          (typeof payload.l === "string" && KNOWN_LANGS.has(payload.l) ? payload.l : "javascript") as Language;
        setLanguage(lang);
        setCode(payload.c);
        visualize(payload.c, lang);
        toast({
          title: "Shared program loaded",
          description: "The code from your share link is ready to visualize.",
        });
        setRestored(true);
        return;
      }
    }
    try {
      const saved = localStorage.getItem("cv-draft");
      if (saved) {
        const payload = JSON.parse(saved) as { l?: string; c?: string };
        if (payload.c && typeof payload.c === "string") {
          const lang =
            (typeof payload.l === "string" && KNOWN_LANGS.has(payload.l) ? payload.l : "javascript") as Language;
          setLanguage(lang);
          setCode(payload.c);
          if (lang === "javascript" || lang === "sql") {
            visualize(payload.c, lang);
          }
        }
      }
    } catch {
      // ignore malformed drafts
    }
    setRestored(true);
  }, []);

  // autosave the editor draft so a refresh never loses work
  useEffect(() => {
    if (!restored) return;
    try {
      localStorage.setItem("cv-draft", JSON.stringify({ l: language, c: code }));
    } catch {
      // storage may be unavailable (private mode)
    }
  }, [code, language, restored]);

  // restore saved playback preferences after mount
  const prefsRestoredRef = useRef(false);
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
  }, []);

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
        setPausedByBreakpoint(true);
      }
    }, speedMs);
    return () => clearTimeout(t);
  }, [playing, stepIdx, steps, speedMs, breakpoints, predictMode, loop]);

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

  // sound effects for each executed step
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

  // auto-scroll console output
  useEffect(() => {
    const el = outputRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [outputsSoFar.length]);

  const stop = useCallback(() => {
    setPlaying(false);
    setPausedByBreakpoint(false);
  }, []);

  return {
    // State
    language,
    setLanguage,
    code,
    setCode,
    result,
    setResult,
    sqlRun,
    setSqlRun,
    vizCode,
    setVizCode,
    stepIdx,
    setStepIdx,
    playing,
    setPlaying,
    speedMs,
    setSpeedMs,
    selectedNodeId,
    setSelectedNodeId,
    analyzing,
    setAnalyzing,
    analyzeError,
    setAnalyzeError,
    isSql,
    runsLocally,
    predictMode,
    setPredictMode,
    pendingQ,
    setPendingQ,
    predScore,
    setPredScore,
    breakpoints,
    toggleBreakpoint,
    canUndo,
    canRedo,
    undo,
    redo,
    reset,
    pausedByBreakpoint,
    setPausedByBreakpoint,
    shortcutsOpen,
    setShortcutsOpen,
    settingsOpen,
    setSettingsOpen,
    schemaOpen,
    setSchemaOpen,
    sideTab,
    setSideTab,
    loop,
    setLoop,
    narrate,
    setNarrate,
    sfxOn,
    setSfxOn,
    restored,
    setRestored,
    learning,
    award,

  // Derived
    steps,
    flow,
    currentStep,
    activeNodeId,
    visitedIds,
    outputsSoFar,
    allOutputs,
    changedNames,
    activeLine,
    parseErrorLine,
    visual,
    langSamples,
    dailyChallenge,
    dailyDone,
    challengeLoaded,
    insights,
    complexity,
    atEnd,

    // Actions
    visualize,
    handleToggleBreakpoint,
    jumpOutput,
    requestNext,
    resolvePrediction,
    skipPrediction,
    handleNodeClick,
    runVisualize,
    autoDetectLanguage,
    loadSample,
    changeLanguage,
    copyShareLink,
    exportReport,
    stop,
  };
}