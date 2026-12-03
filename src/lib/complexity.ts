// ---------------------------------------------------------------------------
// Time-complexity (Big-O) heuristic analyzer.
//
// Given the source code, the parsed program AST (JS subset), the call tree
// produced by the trace, and the execution steps, it classifies the program
// into one of: O(1), O(log n), O(n), O(n log n), O(n^2), O(n^3), O(2^n).
//
// Loop nesting depth is detected textually:
//   - C-like (JavaScript / C++): brace-based — track `{` `}` depth around
//     `for(` / `while(` headers.
//   - Python: indentation-based — `for ` / `while ` headers, nested by indent.
//
// Function-call count and recursion come from the trace's CallNode tree.
// Hot lines come from per-line hit counts in the step trace.
// ---------------------------------------------------------------------------

export type BigOClass =
  | "O(1)"
  | "O(log n)"
  | "O(n)"
  | "O(n log n)"
  | "O(n^2)"
  | "O(n^3)"
  | "O(2^n)"
  | "O(?)";

export interface ComplexityHotSpot {
  line: number;
  hits: number;
  reason: string;
}

export interface ComplexityResult {
  bigO: BigOClass;
  reasoning: string;
  dominantOperations: string[];
  confidence: number; // 0..1
  loopDepth: number;
  callCount: number;
  recursive: boolean;
  hotSpots: ComplexityHotSpot[];
}

/* ------------------------------------------------------------------ */
/* helpers                                                            */
/* ------------------------------------------------------------------ */

const LANG_BY_EXT_OR_CONTENT = (code: string): "python" | "c-like" => {
  const hasDef = /^\s*(def\s|\bprint\(|\bimport\s)/m.test(code);
  const hasBrace = /\{/.test(code) || /while\s*\(|for\s*\(/.test(code);
  if (hasDef && !hasBrace) return "python";
  return "c-like";
};

/** Strip line and block comments so they don't fake brace/indent structure. */
function stripComments(code: string): string {
  return code
    .replace(/\/\/[^\n]*/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/#[^\n]*/g, "");
}

/**
 * Count maximum loop-nesting depth for C-like code by walking braces.
 * Each `for(` / `while(` header opens a loop level; nested braces increase it.
 */
function cLikeLoopDepth(code: string): { depth: number; loopLines: number[] } {
  const lines = code.split("\n");
  let depth = 0;
  let maxDepth = 0;
  const loopLines: number[] = [];
  let braceDepth = 0;
  let inLoopHeader = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // detect a loop header
    const isLoop = /^\s*(for\s*\(|while\s*\(|do\s*)/.test(line);
    if (isLoop) {
      loopLines.push(i + 1);
      inLoopHeader = true;
      // the loop's body depth starts at the current brace depth + 1
      depth = braceDepth + 1;
      maxDepth = Math.max(maxDepth, depth);
    }

    // count braces on this line (ignore those inside strings crudely)
    for (const ch of line) {
      if (ch === "{") {
        braceDepth++;
        if (inLoopHeader) {
          inLoopHeader = false;
          depth = braceDepth;
          maxDepth = Math.max(maxDepth, depth);
        }
      } else if (ch === "}") {
        braceDepth = Math.max(0, braceDepth - 1);
        depth = Math.max(0, braceDepth);
      }
    }
  }

  return { depth: maxDepth, loopLines };
}

/**
 * Count maximum loop-nesting depth for Python by indentation.
 */
function pythonLoopDepth(code: string): { depth: number; loopLines: number[] } {
  const lines = code.split("\n");
  let maxDepth = 0;
  const loopLines: number[] = [];
  // stack of (indent, isLoop)
  const stack: { indent: number; isLoop: boolean }[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "" || line.trimStart().startsWith("#")) continue;
    const indent = line.length - line.trimStart().length;
    const isLoop = /^\s*(for\s+.+\s+in\s|while\s+.+):\s*$/.test(line);

    // pop stack entries with indent >= current
    while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
      stack.pop();
    }

    if (isLoop) {
      loopLines.push(i + 1);
      const depth = stack.length + 1;
      maxDepth = Math.max(maxDepth, depth);
      stack.push({ indent, isLoop: true });
    } else {
      stack.push({ indent, isLoop: false });
    }
  }

  return { depth: maxDepth, loopLines };
}

/** Detect loop-based halving (e.g. i /= 2, i *= 2, low/high binary search). */
function hasHalving(code: string, loopLines: number[]): boolean {
  const lines = code.split("\n");
  const halvingRe = /(\b\w+\s*[*/]=?\s*2|\b\w+\s*=\s*.*\/\s*2|mid|low\s*=|\bhigh\s*=|binary|bisect)/;
  for (const ln of loopLines) {
    const line = lines[ln - 1] ?? "";
    if (halvingRe.test(line)) return true;
    // also scan a small window around the loop body
    for (let k = Math.max(0, ln - 1); k < Math.min(lines.length, ln + 8); k++) {
      if (/\/\s*2\b|\*\s*2\b|mid\b|binary/.test(lines[k])) return true;
    }
  }
  return false;
}

/** Detect exponential recursion branching (e.g. fib(n-1) + fib(n-2)). */
function hasBranchingRecursion(code: string, calls: { fn: string }[]): boolean {
  const fns = [...new Set(calls.map((c) => c.fn))];
  for (const fn of fns) {
    const re = new RegExp(`\\b${fn}\\s*\\(`);
    const matches = code.match(re);
    if (matches && matches.length >= 2) return true;
  }
  return /\(n\s*-\s*1\)\s*[+\-]\s*.*\(n\s*-\s*2\)/i.test(code) || /fib/i.test(code);
}

/** Collect per-line hit counts from steps, returning the hottest lines. */
function hotSpots(steps: { line: number; desc: string }[]): ComplexityHotSpot[] {
  const counts = new Map<number, number>();
  for (const s of steps) {
    if (s.line > 0) counts.set(s.line, (counts.get(s.line) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([line, hits]) => ({
      line,
      hits,
      reason: hits > 1 ? "executed on every iteration" : "loop/header line",
    }));
}

/* ------------------------------------------------------------------ */
/* public API                                                         */
/* ------------------------------------------------------------------ */

export function analyzeComplexity(
  code: string,
  program: { body: unknown[] } | undefined,
  calls: { fn: string }[] | undefined,
  steps: { line: number; desc: string }[] | undefined,
): ComplexityResult {
  const lang = LANG_BY_EXT_OR_CONTENT(code);
  const clean = stripComments(code);

  const { depth: loopDepth, loopLines } =
    lang === "python" ? pythonLoopDepth(clean) : cLikeLoopDepth(clean);

  const callCount = calls ? calls.length : 0;
  const recursive = hasBranchingRecursion(clean, calls ?? []);
  const halving = hasHalving(clean, loopLines);
  const hot = hotSpots(steps ?? []);

  const dominantOps: string[] = [];
  const reasoning: string[] = [];
  let bigO: BigOClass = "O(1)";
  let confidence = 0.9;

  if (recursive) {
    bigO = "O(2^n)";
    dominantOps.push("recursive calls");
    reasoning.push(
      "The program calls itself (branching recursion such as fib(n) = fib(n-1) + fib(n-2)), " +
        "which doubles the work at each level — characteristic of O(2^n).",
    );
    confidence = 0.7;
  } else if (loopDepth === 0) {
    bigO = "O(1)";
    dominantOps.push("constant-time statements");
    reasoning.push("No loops or recursive calls detected — the program runs a fixed number of statements.");
  } else if (loopDepth === 1) {
    if (halving) {
      bigO = "O(log n)";
      dominantOps.push("loop iteration (halving)");
      reasoning.push(
        "A single loop that reduces its input by a constant factor each iteration (e.g. i /= 2 or binary search) " +
          "runs logarithmically — O(log n).",
      );
    } else {
      bigO = "O(n)";
      dominantOps.push("single loop iteration");
      reasoning.push(
        "A single loop whose body runs a constant amount of work per iteration scales linearly — O(n).",
      );
    }
  } else if (loopDepth === 2) {
    if (halving) {
      bigO = "O(n log n)";
      dominantOps.push("nested loops (one halving)");
      reasoning.push(
        "An outer linear loop containing an inner halving loop (or divide-and-conquer over a linear scan) " +
          "gives O(n log n).",
      );
    } else {
      bigO = "O(n^2)";
      dominantOps.push("nested loop iteration");
      reasoning.push(
        "Two nested loops, each running up to n times, produce n · n = n^2 work — O(n^2).",
      );
    }
  } else if (loopDepth === 3) {
    bigO = "O(n^3)";
    dominantOps.push("triply nested loop iteration");
    reasoning.push(
      "Three nested loops each running up to n times produce n · n · n = n^3 work — O(n^3).",
    );
  } else {
    bigO = "O(?)";
    dominantOps.push(`nested loops (depth ${loopDepth})`);
    reasoning.push(
      `Loop nesting depth of ${loopDepth} exceeds the classified range; the complexity is roughly O(n^${loopDepth}).`,
    );
    confidence = 0.5;
  }

  // Adjust confidence when the trace contradicts (very few steps for a loop).
  const maxSteps = steps ? steps.length : 0;
  if (loopDepth >= 1 && maxSteps > 0 && maxSteps < loopDepth * 2 + 2) {
    confidence = Math.max(0.4, confidence - 0.2);
    reasoning.push(
      `Only ${maxSteps} trace steps were recorded, which is short for a depth-${loopDepth} loop — the estimate is heuristic.`,
    );
  }

  if (callCount > 0 && !recursive) {
    dominantOps.push(`${callCount} function call${callCount === 1 ? "" : "s"}`);
    reasoning.push(
      `The trace recorded ${callCount} function call${callCount === 1 ? "" : "s"}; calls add constant-factor overhead, not a Big-O change unless recursive.`,
    );
  }

  return {
    bigO,
    reasoning: reasoning.join(" ") || "Classified from loop nesting and call structure.",
    dominantOperations: dominantOps,
    confidence,
    loopDepth,
    callCount,
    recursive,
    hotSpots: hot,
  };
}

export const BIGO_LABELS: Record<BigOClass, string> = {
  "O(1)": "Constant",
  "O(log n)": "Logarithmic",
  "O(n)": "Linear",
  "O(n log n)": "Linearithmic",
  "O(n^2)": "Quadratic",
  "O(n^3)": "Cubic",
  "O(2^n)": "Exponential",
  "O(?)": "Unknown / deep",
};

export const BIGO_COLORS: Record<BigOClass, string> = {
  "O(1)": "bg-emerald-100 text-emerald-700 border-emerald-200",
  "O(log n)": "bg-emerald-50 text-emerald-800 border-emerald-100",
  "O(n)": "bg-blue-50 text-blue-800 border-blue-100",
  "O(n log n)": "bg-amber-50 text-amber-800 border-amber-100",
  "O(n^2)": "bg-orange-50 text-orange-800 border-orange-100",
  "O(n^3)": "bg-rose-50 text-rose-800 border-rose-100",
  "O(2^n)": "bg-red-50 text-red-800 border-red-100",
  "O(?)": "bg-zinc-100 text-zinc-600 border-zinc-200",
};
