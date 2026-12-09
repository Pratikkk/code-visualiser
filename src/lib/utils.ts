// ---------------------------------------------------------------------------
// Utility functions
// ---------------------------------------------------------------------------

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

import { buildShareUrl, decodeShare } from "@/lib/share";
import { buildReportMarkdown, downloadMarkdown } from "@/lib/report";
import { SAMPLES, type Language } from "@/lib/samples";
import { detectLanguage, confidenceLabel } from "@/lib/detect-language";
import { makePrediction, PredictQuestion } from "@/lib/predict";
import { toast } from "@/hooks/use-toast";
import { award } from "@/lib/learning";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function copyShareLink(language: Language, code: string, toast: any, award: (events: any[]) => void) {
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
}

export function exportReport(
  language: Language,
  vizCode: string,
  steps: any[],
  allOutputs: string[],
  result: any,
  breakpoints: Set<number>,
  toast: any
) {
  if (steps.length === 0) return;
  const md = buildReportMarkdown({
    language,
    code: vizCode,
    steps,
    outputs: allOutputs,
    callCount: result?.calls?.length ?? 0,
    breakpoints: [...breakpoints].sort((a, b) => a - b),
  });
  downloadMarkdown("execution-report.md", md);
  toast({
    title: "Report downloaded",
    description: "execution-report.md contains the summary, step log and console output.",
  });
}

export function loadSample(
  id: string,
  language: Language,
  setLanguage: (lang: Language) => void,
  setCode: (code: string) => void,
  visualize: (code: string, lang: Language) => void
) {
  const sample = SAMPLES.find((s) => s.id === id);
  if (!sample) return;
  setCode(sample.code);
  if (sample.language !== language) setLanguage(sample.language);
  visualize(sample.code, sample.language);
}

export function changeLanguage(
  lang: Language,
  language: Language,
  setLanguage: (lang: Language) => void,
  setCode: (code: string) => void,
  visualize: (code: string, lang: Language) => void
) {
  if (lang === language) return;
  setLanguage(lang);
  const sample = SAMPLES.find((s) => s.language === lang);
  if (sample) {
    setCode(sample.code);
    visualize(sample.code, lang);
  } else {
    // reset result will be handled by parent
  }
}

export function autoDetectLanguage(
  code: string,
  setLanguage: (lang: Language) => void,
  visualize: (code: string, lang: Language) => void,
  toast: any
) {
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
    title: `Looks like ${langLabel(det.language)}`,
    description: `${confidenceLabel(det.confidence)} confidence detection.`,
  });
}

export function runVisualize(
  code: string,
  language: Language,
  setLanguage: (lang: Language) => void,
  visualize: (code: string, lang: Language) => void,
  toast: any
) {
  const det = detectLanguage(code);
  const useLang = (det.confidence >= 0.45 ? det.language : language) as Language;
  if (useLang !== language) {
    setLanguage(useLang);
    toast({
      title: `Detected ${langLabel(useLang)}`,
      description: `Language auto-detected from your code (${confidenceLabel(det.confidence)} confidence).`,
    });
  }
  visualize(code, useLang);
}

export function handleNodeClick(
  nodeId: string,
  steps: any[],
  flow: any,
  stop: () => void,
  setStepIdx: (idx: number) => void
) {
  const idx = steps.findIndex((st) => {
    const mapped = st.nodeId === "__end__" && flow ? flow.mainEndId : st.nodeId;
    return mapped === nodeId;
  });
  if (idx >= 0) {
    stop();
    setStepIdx(idx);
  }
}

export function jumpOutput(
  dir: 1 | -1,
  steps: any[],
  stepIdx: number,
  outputIdxs: number[],
  stop: () => void,
  setStepIdx: (idx: number) => void
) {
  if (steps.length === 0) return;
  const cur = Math.min(stepIdx, steps.length - 1);
  if (dir === 1) {
    const next = outputIdxs.find((i) => i > cur);
    if (next !== undefined) {
      stop();
      setStepIdx(next);
    }
  } else {
    const before = outputIdxs.filter((i) => i < cur);
    const prev = before[before.length - 1];
    if (prev !== undefined) {
      stop();
      setStepIdx(prev);
    }
  }
}

export function requestNext(
  steps: any[],
  stepIdx: number,
  flow: any,
  predictMode: boolean,
  pendingQ: any,
  stop: () => void,
  setStepIdx: (idx: number) => void,
  setPendingQ: (q: any) => void,
  makePrediction: (steps: any[], stepIdx: number, flow: any) => any
) {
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
}

export function resolvePrediction(
  correct: boolean,
  predScore: { correct: number; wrong: number; streak: number; best: number },
  setPredScore: (s: { correct: number; wrong: number; streak: number; best: number }) => void,
  setPendingQ: (q: any) => void,
  stop: () => void,
  setStepIdx: (idx: number) => void,
  steps: any[],
  award: (events: any[]) => void
) {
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
}

export function skipPrediction(
  setPendingQ: (q: any) => void,
  setPredScore: (s: { correct: number; wrong: number; streak: number; best: number }) => void,
  stop: () => void,
  setStepIdx: (idx: number) => void,
  steps: any[]
) {
  setPendingQ(null);
  setPredScore((s) => ({ ...s, streak: 0 }));
  stop();
  setStepIdx((i) => Math.min(i + 1, steps.length - 1));
}