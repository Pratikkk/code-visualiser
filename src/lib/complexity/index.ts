// ---------------------------------------------------------------------------
// Big-O complexity estimation from AST + text heuristics.
// ---------------------------------------------------------------------------

export type ComplexityClass = "1" | "log n" | "n" | "n log n" | "n^2" | "2^n";
export type Tier = "fast" | "ok" | "slow" | "danger";

export interface ComplexityReport {
  estimate: string | null;
  basis: string;
  recursion: string | null;
  maxLoopDepth: number;
  measured: { steps: number; calls: number; maxCallDepth: number; uniqueLines: number };
}

const CLASS_LABELS: Record<ComplexityClass, string> = {
  "1": "O(1)", "log n": "O(log n)", n: "O(n)", "n log n": "O(n log n)", "n^2": "O(n²)", "2^n": "O(2ⁿ)",
};

export function complexityKey(estimate: string | null): ComplexityClass | null {
  if (!estimate) return null;
  const normalized = estimate.replace(/\s/g, "").toLowerCase();
  for (const key of Object.keys(CLASS_LABELS) as ComplexityClass[]) {
    if (CLASS_LABELS[key].replace(/\s/g, "").toLowerCase() === normalized) return key;
  }
  return null;
}

export function opsForClass(cls: ComplexityClass, n: number): number {
  switch (cls) {
    case "1": return 1;
    case "log n": return Math.max(1, Math.floor(Math.log2(n)));
    case "n": return n;
    case "n log n": return Math.max(1, Math.floor(n * Math.log2(n)));
    case "n^2": return n * n;
    case "2^n": return Math.min(2 ** n, 1e9);
  }
}

export function opsTier(ops: number): Tier {
  if (ops <= 100) return "fast";
  if (ops <= 10000) return "ok";
  if (ops <= 1000000) return "slow";
  return "danger";
}

export function formatOps(ops: number): string {
  if (ops >= 1e9) return `${(ops / 1e9).toFixed(1)}B`;
  if (ops >= 1e6) return `${(ops / 1e6).toFixed(1)}M`;
  if (ops >= 1e3) return `${(ops / 1e3).toFixed(1)}K`;
  return String(ops);
}

export function formatTime(ops: number): string {
  const secs = ops / 10_000_000;
  if (secs < 1) return "< 1s";
  if (secs < 60) return `${secs.toFixed(1)}s`;
  if (secs < 3600) return `${(secs / 60).toFixed(1)}m`;
  return `${(secs / 3600).toFixed(1)}h`;
}

export function analyzeComplexity(code: string, language: string): ComplexityReport {
  const lines = code.split("\n");
  let maxLoopDepth = 0;
  let currentDepth = 0;
  let recursion: string | null = null;
  const funcNames = new Set<string>();

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^\s*(for|while)\s*\(/.test(trimmed) || /^\s*for\s+\w+\s+in\s+/.test(trimmed)) {
      currentDepth++;
      maxLoopDepth = Math.max(maxLoopDepth, currentDepth);
    } else if (/^\s*\}\s*$/.test(trimmed) || /^\s*end\s*$/.test(trimmed)) {
      currentDepth = Math.max(0, currentDepth - 1);
    }
    const funcMatch = trimmed.match(/(?:function|def|func)\s+(\w+)/);
    if (funcMatch) funcNames.add(funcMatch[1]);
    for (const name of funcNames) {
      if (trimmed.includes(`${name}(`) && !trimmed.trim().startsWith("//")) {
        recursion = name;
        break;
      }
    }
  }

  let estimate: string | null = null;
  let basis = "No loops or recursion detected";

  if (recursion) {
    estimate = "2^n";
    basis = `Recursive function \`${recursion}\` detected (exponential worst-case)`;
  } else if (maxLoopDepth >= 2) {
    estimate = "n^2";
    basis = `Nested loops (depth ${maxLoopDepth}) → quadratic`;
  } else if (maxLoopDepth === 1) {
    estimate = "n";
    basis = "Single loop → linear";
  } else {
    estimate = "1";
    basis = "No loops or recursion → constant";
  }

  return {
    estimate,
    basis,
    recursion,
    maxLoopDepth,
    measured: { steps: 0, calls: 0, maxCallDepth: 0, uniqueLines: 0 },
  };
}