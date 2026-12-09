// ---------------------------------------------------------------------------
// Inspector Panel component (right panel)
// ---------------------------------------------------------------------------

"use client";

import { useCallback, useMemo, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { VarHistory } from "@/components/visualizer/VarHistory";
import { MemoryPanel } from "@/components/visualizer/MemoryPanel";
import { CallStackPanel } from "@/components/visualizer/CallStackPanel";
import { RecursionTreePanel } from "@/components/visualizer/RecursionTreePanel";
import { ComplexityPanel } from "@/components/visualizer/ComplexityPanel";
import { QuizPanel } from "@/components/visualizer/QuizPanel";
import { AiTutorPanel } from "@/components/visualizer/AiTutorPanel";
import { ProgressPanel } from "@/components/visualizer/ProgressPanel";
import { AIProviderSettings } from "@/components/settings/AIProviderSettings";
import { Settings } from "lucide-react";
import { LANGUAGES } from "@/lib/samples";

interface InspectorPanelProps {
  sideTab: string;
  setSideTab: (tab: string) => void;
  currentStep: any;
  steps: any[];
  stepIdx: number;
  changedNames: Set<string>;
  flow: any;
  activeNodeId: string | null;
  language: string;
  vizCode: string;
  allOutputs: string[];
  outputsSoFar: string[];
  complexity: any;
  result: any;
  breakpoints: Set<number>;
  stop: () => void;
  setStepIdx: (idx: number) => void;
  learning: any;
  dailyChallenge: any;
  dailyDone: boolean;
  challengeLoaded: boolean;
  loadSample: (id: string) => void;
  award: (events: any[]) => void;
}

export function InspectorPanel({
  sideTab,
  setSideTab,
  currentStep,
  steps,
  stepIdx,
  changedNames,
  flow,
  activeNodeId,
  language,
  vizCode,
  allOutputs,
  outputsSoFar,
  complexity,
  result,
  breakpoints,
  stop,
  setStepIdx,
  learning,
  dailyChallenge,
  dailyDone,
  challengeLoaded,
  loadSample,
  award,
}: InspectorPanelProps) {
  const outputRef = useRef<HTMLDivElement>(null);
  const langLabel = (id: string) => LANGUAGES.find((l) => l.id === id)?.label ?? id;

  return (
    <Card className="flex flex-col border-zinc-200 shadow-sm xl:h-[calc(100vh-8.5rem)] h-full w-full">
      <CardContent className="flex min-h-0 flex-1 flex-col px-4 py-4">
        <Tabs value={sideTab} onValueChange={setSideTab} className="flex min-h-0 flex-1 flex-col gap-3">
          <TabsList className="flex h-9 w-full items-center gap-0.5 overflow-x-auto sm:grid sm:grid-cols-10 sm:overflow-visible">
            <TabsTrigger value="vars" className="shrink-0 px-0.5 text-[11px] sm:px-1" title="Variables">Vars</TabsTrigger>
            <TabsTrigger value="console" className="shrink-0 px-0.5 text-[11px] sm:px-1" title="Console output">Output</TabsTrigger>
            <TabsTrigger value="memory" className="shrink-0 px-0.5 text-[11px] sm:px-1" title="Memory view">Memory</TabsTrigger>
            <TabsTrigger value="stack" className="shrink-0 px-0.5 text-[11px] sm:px-1" title="Call stack">Stack</TabsTrigger>
            <TabsTrigger value="tree" className="shrink-0 px-0.5 text-[11px] sm:px-1" title="Recursion tree">Tree</TabsTrigger>
            <TabsTrigger value="complexity" className="shrink-0 px-0.5 text-[11px] sm:px-1" title="Time complexity">Big-O</TabsTrigger>
            <TabsTrigger value="quiz" className="shrink-0 px-0.5 text-[11px] sm:px-1" title="Quiz mode">Quiz</TabsTrigger>
            <TabsTrigger value="ai" className="shrink-0 px-0.5 text-[11px] sm:px-1" title="AI tutor">AI Tutor</TabsTrigger>
            <TabsTrigger value="progress" className="shrink-0 px-0.5 text-[11px] sm:px-1" title="Learning progress">Progress</TabsTrigger>
            <TabsTrigger value="ai-providers" className="shrink-0 px-0.5 text-[11px] sm:px-1" title="AI Providers">
              <Settings className="h-3.5 w-3.5 mr-1" />
              AI Providers
            </TabsTrigger>
          </TabsList>

          <TabsContent value="vars" className="mt-0 flex min-h-0 flex-1 data-[state=inactive]:hidden">
            <div className="max-h-[300px] min-h-[200px] w-full overflow-y-auto rounded-lg border border-zinc-200 xl:max-h-none xl:h-full fc-scroll">
              {currentStep && currentStep.vars.length > 0 ? (
                <ul className="divide-y divide-zinc-100">
                  {currentStep.vars.map((v) => (
                    <li
                      key={`${v.scope}-${v.name}`}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 transition-colors ${
                        changedNames.has(v.name) ? "bg-amber-50" : ""
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <VarHistory
                          steps={steps}
                          varName={v.name}
                          scope={v.scope}
                          currentStepIdx={stepIdx}
                          onJump={(i) => {
                            stop();
                            setStepIdx(i);
                          }}
                        />
                        <span
                          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                            v.scope === "global"
                              ? "bg-zinc-100 text-zinc-500"
                              : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          {v.scope === "global" ? "global" : v.scope}
                        </span>
                      </div>
                      <code
                        key={`${v.scope}-${v.name}-val-${stepIdx}`}
                        className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-sm ${
                          changedNames.has(v.name)
                            ? "bg-amber-200/70 text-amber-900 var-change"
                            : "bg-zinc-100 text-zinc-600"
                        }`}
                      >
                        {v.value}
                      </code>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p-4 text-sm text-zinc-400">No variables yet. Step through the code to see state.</p>
              )}
            </div>
          </TabsContent>

          <TabsContent value="console" className="mt-0 flex min-h-0 flex-1 data-[state=inactive]:hidden">
            <div
              ref={outputRef}
              className="min-h-[200px] w-full flex-1 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-900 p-3 font-mono text-[13px] xl:h-full fc-scroll"
            >
              {outputsSoFar.length > 0 ? (
                outputsSoFar.map((line, i) => (
                  <div key={i} className="flex gap-2 leading-6">
                    <span className="select-none text-zinc-600">{i + 1}.</span>
                    <span className="whitespace-pre-wrap text-emerald-400">{line}</span>
                  </div>
                ))
              ) : (
                <p className="text-sm text-zinc-500">
                  console.log output will appear here as the program runs...
                </p>
              )}
            </div>
          </TabsContent>

          <TabsContent value="memory" className="mt-0 flex min-h-0 flex-1 data-[state=inactive]:hidden">
            <MemoryPanel
              vars={currentStep?.vars ?? []}
              changedNames={changedNames}
              prevVars={stepIdx > 0 ? steps[stepIdx - 1]?.vars : undefined}
            />
          </TabsContent>

          <TabsContent value="stack" className="mt-0 flex min-h-0 flex-1 data-[state=inactive]:hidden">
            <CallStackPanel frames={currentStep?.stack} />
          </TabsContent>

          <TabsContent value="tree" className="mt-0 flex min-h-0 flex-1 data-[state=inactive]:hidden">
            <RecursionTreePanel
              key={vizCode}
              calls={result?.calls}
              stepIdx={stepIdx}
              onJump={(i) => {
                stop();
                setStepIdx(i);
              }}
            />
          </TabsContent>

          <TabsContent value="complexity" className="mt-0 flex min-h-0 flex-1 data-[state=inactive]:hidden">
            <ComplexityPanel
              key={vizCode}
              code={vizCode}
              language={language}
              report={complexity}
            />
          </TabsContent>

          <TabsContent value="quiz" className="mt-0 flex min-h-0 flex-1 data-[state=inactive]:hidden">
            <QuizPanel
              key={vizCode}
              code={vizCode}
              language={language}
              output={allOutputs}
              onComplete={(correct, total) => award([{ type: "quiz", correct, total }])}
            />
          </TabsContent>

          <TabsContent value="ai" className="mt-0 flex min-h-0 flex-1 data-[state=inactive]:hidden">
            <AiTutorPanel
              code={vizCode}
              language={language}
              stepDesc={currentStep?.desc}
              stepIndex={stepIdx}
              totalSteps={Math.max(steps.length - 1, 0)}
              nodeLabel={activeNodeId ? (flow?.nodes.get(activeNodeId)?.label ?? undefined) : undefined}
              nodeKind={activeNodeId ? (flow?.nodes.get(activeNodeId)?.kind ?? undefined) : undefined}
              vars={currentStep?.vars ?? []}
              output={outputsSoFar}
            />
          </TabsContent>

          <TabsContent value="progress" className="mt-0 flex min-h-0 flex-1 data-[state=inactive]:hidden">
            <ProgressPanel
              learning={learning}
              challenge={
                dailyChallenge
                  ? {
                      title: dailyChallenge.title,
                      language: langLabel(dailyChallenge.language),
                      done: dailyDone,
                      loaded: challengeLoaded,
                    }
                  : undefined
              }
              onLoadChallenge={() => dailyChallenge && loadSample(dailyChallenge.sampleId)}
            />
          </TabsContent>

          <TabsContent value="ai-providers" className="mt-0 flex min-h-0 flex-1 data-[state=inactive]:hidden">
            <AIProviderSettings />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}