"use client";

import { useCallback, useRef, useState } from "react";
import { PrimaryButton } from "@/components/ui/primary-button";
import { SecondaryButton } from "@/components/ui/secondary-button";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Sparkles, GraduationCap, Loader2, Footprints, BookOpen } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { buildAIHeaders } from "@/lib/ai-settings";

interface VarSnapshot {
  name: string;
  value: string;
  scope: string;
}

interface Props {
  code: string;
  language?: string;
  stepDesc?: string;
  stepIndex: number;
  totalSteps: number;
  nodeKind?: string;
  nodeLabel?: string;
  vars: VarSnapshot[];
  output: string[];
}

export function AiTutorPanel({ code, language = "javascript", stepDesc, stepIndex, totalSteps, nodeKind, nodeLabel, vars, output }: Props) {
  const [overview, setOverview] = useState<string>("");
  const [stepExplain, setStepExplain] = useState<string>("");
  const [loading, setLoading] = useState<"overview" | "step" | null>(null);
  const [error, setError] = useState<string>("");
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const ask = useCallback(async (mode: "overview" | "step") => {
    // Cancel any in-flight request
    if (abortRef.current) abortRef.current.abort();
    const abortController = new AbortController();
    abortRef.current = abortController;

    setLoading(mode);
    setError("");
    if (mode === "overview") setOverview("");
    else setStepExplain("");

    try {
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...buildAIHeaders() },
        body: JSON.stringify({ mode, code, language, stepDesc, stepIndex, totalSteps, nodeKind, nodeLabel, vars, output }),
        signal: abortController.signal,
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(errData.error || "Request failed");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        if (abortController.signal.aborted) {
          reader.releaseLock();
          return;
        }
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        if (mountedRef.current) {
          if (mode === "overview") setOverview((prev) => prev + buffer);
          else setStepExplain((prev) => prev + buffer);
          buffer = "";
        }
      }
      reader.releaseLock();
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      if (mountedRef.current) {
        setError(e instanceof Error ? e.message : "Something went wrong");
      }
    } finally {
      if (mountedRef.current) {
        setLoading(null);
      }
    }
  }, [code, language, stepDesc, stepIndex, totalSteps, nodeKind, nodeLabel, vars, output]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="grid grid-cols-1 gap-2">
        <PrimaryButton onClick={() => ask("overview")} disabled={loading !== null}>
          {loading === "overview" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <BookOpen className="w-4 h-4 mr-2" />}
          Explain this program
        </PrimaryButton>
        <SecondaryButton
          onClick={() => ask("step")}
          disabled={loading !== null || totalSteps === 0}
        >
          {loading === "step" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Footprints className="w-4 h-4 mr-2" />}
          Explain current step
        </SecondaryButton>
      </div>

      {error && <AlertBanner variant="error" message={error} />}

      {(overview || stepExplain) && (
        <Card className="flex min-h-0 flex-1 flex-col border-zinc-200">
          <CardHeader className="pb-2 px-4 pt-4">
            <CardTitle className="text-sm flex items-center gap-2 text-zinc-700">
              <GraduationCap className="w-4 h-4 text-emerald-600" />
              {overview ? "Program walkthrough" : `Step ${stepIndex} explained`}
            </CardTitle>
            <Separator className="mt-1" />
          </CardHeader>
          <CardContent className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 prose prose-sm prose-zinc max-w-none ai-markdown fc-scroll">
            <ReactMarkdown>{overview || stepExplain}</ReactMarkdown>
          </CardContent>
        </Card>
      )}

      {!overview && !stepExplain && !error && (
        <div className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-4 text-sm text-zinc-500 flex items-start gap-2">
          <Sparkles className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
          <span>
            Ask the AI tutor to walk you through the whole program, or to zoom in on the exact step you are paused on
            in the flowchart.
          </span>
        </div>
      )}
    </div>
  );
}
