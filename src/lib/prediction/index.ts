// ---------------------------------------------------------------------------
// Prediction system: "guess the next step" question generator.
// ---------------------------------------------------------------------------

import type { CompileResult, Step } from "@/lib/interpreter";

export interface PredictQuestion {
  type: "next-line" | "next-output" | "next-variable";
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export function makePrediction(result: CompileResult, stepIdx: number): PredictQuestion | null {
  const steps = result.steps;
  if (stepIdx >= steps.length - 1) return null;
  const current = steps[stepIdx];
  const next = steps[stepIdx + 1];

  const type = pickType(current, next);
  switch (type) {
    case "next-line": return makeNextLineQuestion(current, next);
    case "next-output": return makeNextOutputQuestion(current, next);
    case "next-variable": return makeNextVariableQuestion(current, next);
  }
}

function pickType(current: Step, next: Step): PredictQuestion["type"] {
  if (next.output) return "next-output";
  if (next.vars.length > 0) return "next-variable";
  return "next-line";
}

function makeNextLineQuestion(current: Step, next: Step): PredictQuestion {
  const lines = [next.line - 2, next.line - 1, next.line, next.line + 1, next.line + 2].filter(l => l > 0);
  const correct = lines.indexOf(next.line);
  const options = lines.slice(0, 4).map(l => `Line ${l}`);
  if (correct >= 4) options[3] = `Line ${next.line}`;
  return {
    type: "next-line",
    question: `After line ${current.line} (${current.desc}), which line executes next?`,
    options,
    correctIndex: Math.max(0, Math.min(correct, 3)),
    explanation: `The next step is line ${next.line}: ${next.desc}`,
  };
}

function makeNextOutputQuestion(current: Step, next: Step): PredictQuestion {
  const outputs = [next.output ?? "", "undefined", "null", "0", "1"].filter(Boolean);
  const correct = 0;
  const options = outputs.slice(0, 4);
  if (options.length < 4) options.push("error");
  return {
    type: "next-output",
    question: `What will be printed on the next step?`,
    options,
    correctIndex: correct,
    explanation: `The program prints: ${next.output}`,
  };
}

function makeNextVariableQuestion(current: Step, next: Step): PredictQuestion {
  const varName = next.vars[0]?.name ?? "x";
  const correctValue = next.vars[0]?.value ?? "0";
  const options = [correctValue, "undefined", "null", String(Number(correctValue) + 1), String(Number(correctValue) - 1)].filter(Boolean).slice(0, 4);
  const correct = options.indexOf(correctValue);
  return {
    type: "next-variable",
    question: `What will be the value of \`${varName}\` after the next step?`,
    options,
    correctIndex: Math.max(0, correct),
    explanation: `\`${varName}\` becomes ${correctValue}`,
  };
}