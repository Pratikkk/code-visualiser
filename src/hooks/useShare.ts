// ---------------------------------------------------------------------------
// Share hook: copy share link and export report
// ---------------------------------------------------------------------------

import { useCallback } from "react";
import { buildShareUrl, decodeShare } from "@/lib/share";
import { buildReportMarkdown, downloadMarkdown } from "@/lib/report";
import { toast } from "@/hooks/use-toast";
import { award } from "@/lib/learning";
import type { Language } from "@/lib/samples";
import type { CompileResult, Step } from "@/lib/interpreter";

interface UseShareOptions {
  language: Language;
  code: string;
  steps: Step[];
  allOutputs: string[];
  result: CompileResult | null;
  breakpoints: Set<number>;
  vizCode: string;
  toast: any;
  award: (events: any[]) => void;
}

export function useShare({
  language,
  code,
  steps,
  allOutputs,
  result,
  breakpoints,
  vizCode,
  toast,
  award,
}: UseShareOptions) {
  const copyShareLink = useCallback(() => {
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
  }, [language, code, toast, award]);

  const exportReport = useCallback(() => {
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
  }, [language, vizCode, steps, allOutputs, result, breakpoints, toast]);

  return { copyShareLink, exportReport };
}