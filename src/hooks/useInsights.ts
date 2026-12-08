// ---------------------------------------------------------------------------
// Insights hook: computes execution insights (hot lines, outputs, etc.)
// ---------------------------------------------------------------------------

import { useMemo } from "react";
import type { Step, CompileResult } from "@/lib/interpreter";

interface UseInsightsOptions {
  steps: Step[];
  allOutputs: string[];
  result: CompileResult | null;
}

export function useInsights({ steps, allOutputs, result }: UseInsightsOptions) {
  return useMemo(() => {
    const lineCounts = new Map<number, number>();
    for (const s of steps) {
      if (s.line > 0) lineCounts.set(s.line, (lineCounts.get(s.line) ?? 0) + 1);
    }
    const hot = [...lineCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return {
      total: steps.length,
      outputs: allOutputs.length,
      uniqueLines: lineCounts.size,
      calls: result?.calls?.length ?? 0,
      hot,
      maxHits: hot[0]?.[1] ?? 0,
    };
  }, [steps, allOutputs, result]);
}