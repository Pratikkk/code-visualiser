// ---------------------------------------------------------------------------
// Code Panel component (left panel)
// ---------------------------------------------------------------------------

"use client";

import { useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { PrimaryButton } from "@/components/ui/primary-button";
import { SecondaryButton } from "@/components/ui/secondary-button";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Code2,
  Loader2,
  Sparkles,
  Wand2,
  Undo2,
  Redo2,
} from "lucide-react";
import { CodeEditor } from "@/components/visualizer/CodeEditor";
import { RuntimeStatus } from "@/components/visualizer/RuntimeStatus";
import { LANG_HINTS, SPEEDS, langLabel } from "@/lib/constants";
import { SAMPLES, type Language } from "@/lib/samples";

interface CodePanelProps {
  language: Language;
  setLanguage: (lang: Language) => void;
  code: string;
  setCode: (code: string) => void;
  result: any;
  analyzing: boolean;
  analyzeError: string;
  runsLocally: boolean;
  isSql: boolean;
  activeLine: number | null;
  parseErrorLine: number | null;
  breakpoints: Set<number>;
  onToggleBreakpoint: (line: number) => void;
  onVisualize: () => void;
  autoDetectLanguage: () => void;
  loadSample: (id: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
}

export function CodePanel({
  language,
  setLanguage,
  code,
  setCode,
  result,
  analyzing,
  analyzeError,
  runsLocally,
  isSql,
  activeLine,
  parseErrorLine,
  breakpoints,
  onToggleBreakpoint,
  onVisualize,
  autoDetectLanguage,
  loadSample,
  canUndo,
  canRedo,
  undo,
  redo,
}: CodePanelProps) {
  const langSamples = useMemo(() => SAMPLES.filter((s) => s.language === language), [language]);

  return (
    <Card className="flex flex-col border-zinc-200 shadow-sm xl:h-[calc(100vh-8.5rem)] h-full w-full">
      <CardHeader className="px-4 pt-4 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm text-zinc-700">
          <Code2 className="h-4 w-4 text-emerald-600" />
          Your code
        </CardTitle>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Select value={language} onValueChange={setLanguage}>
            <SelectTrigger className="h-9 w-full" aria-label="Programming language">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="javascript">JavaScript</SelectItem>
              <SelectItem value="python">Python</SelectItem>
              <SelectItem value="cpp">C++</SelectItem>
              <SelectItem value="java">Java</SelectItem>
              <SelectItem value="go">Go</SelectItem>
              <SelectItem value="ruby">Ruby</SelectItem>
              <SelectItem value="sql">SQL</SelectItem>
            </SelectContent>
          </Select>
          <Select onValueChange={loadSample} key={language}>
            <SelectTrigger className="h-9 w-full" aria-label="Load example program">
              <SelectValue placeholder="Try an example..." />
            </SelectTrigger>
            <SelectContent>
              {langSamples.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <SecondaryButton
            size="sm"
            onClick={autoDetectLanguage}
            className="col-span-2 w-full"
            aria-label="Auto-detect language from the code"
            title="Auto-detect the language of your code"
          >
            <Wand2 className="mr-2 h-4 w-4" />
            Auto-detect language
          </SecondaryButton>
        </div>
        
        {/* Runtime Status */}
        <div className="mt-3">
          <RuntimeStatus 
            language={language} 
            compact={false}
            showDetails={false}
          />
        </div>
        
        <div className="mt-2 flex gap-1">
          <SecondaryButton
            size="sm"
            onClick={undo}
            disabled={!canUndo}
            className="size-9 p-0"
            title="Undo last breakpoint toggle (⌘Z / Ctrl+Z)"
            aria-label="Undo breakpoint"
          >
            <Undo2 className="h-4 w-4" />
          </SecondaryButton>
          <SecondaryButton
            size="sm"
            onClick={redo}
            disabled={!canRedo}
            className="size-9 p-0"
            title="Redo last undone breakpoint toggle (⌘⇧Z / Ctrl+Y)"
            aria-label="Redo breakpoint"
          >
            <Redo2 className="h-4 w-4" />
          </SecondaryButton>
        </div>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4">
        <div className="flex min-h-[260px] flex-1 flex-col">
          <CodeEditor
            code={code}
            onChange={setCode}
            activeLine={activeLine}
            errorLine={parseErrorLine}
            breakpoints={breakpoints}
            onToggleBreakpoint={onToggleBreakpoint}
            onVisualize={onVisualize}
          />
        </div>

        {result?.parseError && (
          <AlertBanner
            variant="error"
            title={`Line ${result.parseError.line}`}
            message={result.parseError.message}
          />
        )}

        {analyzeError && <AlertBanner variant="warning" message={analyzeError} />}

        <PrimaryButton
          onClick={onVisualize}
          disabled={analyzing}
          className="w-full"
          aria-label={runsLocally ? "Visualize code" : "Analyze code with AI"}
        >
          {analyzing ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="mr-2 h-4 w-4" />
          )}
          {analyzing
            ? runsLocally
              ? "Visualizing..."
              : "AI is simulating..."
            : runsLocally
              ? "Visualize"
              : "Visualize with AI"}
        </PrimaryButton>
        <p className="text-center text-xs text-zinc-400">{LANG_HINTS[language]}</p>
      </CardContent>
    </Card>
  );
}