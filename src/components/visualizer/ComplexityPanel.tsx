"use client";

import { useEffect, useMemo, useState } from "react";
import {
  analyzeComplexity,
  BIGO_COLORS,
  BIGO_LABELS,
  type ComplexityResult,
} from "@/lib/complexity";
import { BigOClass } from "@/lib/complexity";
import { AlertTriangle, Code, Flame, Layers, Play, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

interface Props {
  code: string;
  language: string;
  steps: { line: number; desc: string }[] | undefined;
  calls: { fn: string; args: string }[] | undefined;
}

export function ComplexityPanel({ code, language, steps, calls }: Props) {
  const [result, setResult] = useState<ComplexityResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const runAnalysis = useMemo(() => {
    if (!code) return null;
    return analyzeComplexity(code, undefined, calls, steps);
  }, [code, calls, steps]);

  useEffect(() => {
    if (!runAnalysis) return;
    setResult(runAnalysis);
    setError("");

    const fetchRefined = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/complexity", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, language, program: undefined, calls, steps }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Complexity analysis failed");
        }
        const data = await res.json();
        setResult((prev) => ({
          ...(prev ?? runAnalysis),
          bigO: data.bigO ?? prev?.bigO ?? runAnalysis.bigO,
          reasoning: data.reasoning ?? prev?.reasoning ?? runAnalysis.reasoning,
          dominantOperations:
            data.dominantOperations?.length > 0
              ? data.dominantOperations
              : prev?.dominantOperations ?? runAnalysis.dominantOperations,
        }));
      } catch (e) {
        // Heuristic result is still shown; just note the LLM refinement failed.
        setError("LLM refinement unavailable — showing heuristic estimate.");
        console.error("complexity refine failed:", e);
      } finally {
        setLoading(false);
      }
    };

    fetchRefined();
  }, [code, language, calls, steps, runAnalysis]);

  const badgeClass = (result?.bigO ?? "O(?)") as BigOClass;

  if (!result) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center">
        <Zap className="h-5 w-5 text-zinc-400" />
        <p className="text-sm text-zinc-500">No complexity data yet.</p>
        <p className="text-xs text-zinc-400">Visualize a program to see its Big-O class.</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-[200px] w-full flex-col rounded-lg border border-zinc-200 xl:h-full">
      <Card className="flex min-h-0 flex-1 flex-col border-zinc-200">
        <CardHeader className="px-4 pt-4 pb-2 flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-sm text-zinc-700">
            <Layers className="h-4 w-4 text-amber-600" />
            Big-O Analysis
          </CardTitle>
          {loading && (
            <Button size="icon" className="h-7 w-7" disabled>
              <Play className="h-4 w-4 animate-spin" />
            </Button>
          )}
        </CardHeader>
        <CardContent className="min-h-0 flex-1 flex-col gap-3 p-4">
          {/* class badge + call count */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-zinc-500 uppercase tracking-wider">
                Time complexity
              </span>
              <Badge
                className={`text-lg font-mono font-bold px-3 py-1.5 ${BIGO_COLORS[badgeClass]}`}
              >
                {result.bigO}
              </Badge>
              <span className="text-xs text-zinc-500">{BIGO_LABELS[badgeClass]}</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Flame className="h-4 w-4 text-amber-500 shrink-0" />
              <span className="font-mono text-zinc-700">
                {result.callCount} call{result.callCount === 1 ? "" : "s"}
              </span>
              {result.recursive && (
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-medium text-rose-700">
                  recursive
                </span>
              )}
            </div>
          </div>

          <Separator className="my-2" />

          {/* explanation */}
          <div className="flex items-start gap-2">
            <Code className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-zinc-700 leading-relaxed">
                {result.reasoning}
              </p>
              {error && (
                <p className="mt-1 text-xs text-amber-600">{error}</p>
              )}
            </div>
          </div>

          {/* dominant operations */}
          <div className="flex items-start gap-2 pt-1">
            <span className="mt-0.5 text-xs font-medium text-zinc-500 shrink-0">
              Dominant ops:
            </span>
            <div className="flex flex-wrap gap-1.5 min-w-0">
              {result.dominantOperations.map((op, i) => (
                <span
                  key={i}
                  className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs text-zinc-600"
                >
                  {op}
                </span>
              ))}
            </div>
          </div>

          {/* hot spots */}
          {result.hotSpots.length > 0 && (
            <div className="border-t border-zinc-100 pt-3">
              <p className="mb-2 text-xs font-medium text-zinc-500 uppercase tracking-wider">
                Hot spots (most-executed lines)
              </p>
              <div className="space-y-1.5">
                {result.hotSpots.map((s) => (
                  <div key={s.line} className="flex items-center gap-2">
                    <span className="w-10 shrink-0 font-mono text-xs text-zinc-500">L{s.line}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-100">
                      <div
                        className="h-full rounded-full bg-amber-500"
                        style={{ width: "60%" }}
                      />
                    </div>
                    <span className="w-8 shrink-0 text-right font-mono text-xs text-zinc-400">
                      {s.hits}×
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-3 text-[10px] text-zinc-400">
            Heuristic estimate refined by the LLM. Confidence:{Math.round(
              result.confidence * 100,
            )}% · depth {result.loopDepth}.
          </div>
        </CardContent>
      </Card>
      {error && (
        <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span className="text-xs text-amber-700">{error}</span>
        </div>
      )}
    </div>
  );
}
