// ---------------------------------------------------------------------------
// Complexity hook: computes time complexity report
// ---------------------------------------------------------------------------

import { useMemo } from "react";
import { analyzeComplexity } from "@/lib/complexity";
import type { CompileResult } from "@/lib/interpreter";

interface UseComplexityOptions {
  isSql: boolean;
  vizCode: string;
  result: CompileResult | null;
  steps: any[];
}

export function useComplexity({ isSql, vizCode, result, steps }: UseComplexityOptions) {
  return useMemo<ComplexityReport>(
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
        : analyzeComplexity(vizCode, result?.program, result?.calls, steps),
    [isSql, vizCode, result, steps],
  );
}