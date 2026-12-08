// ---------------------------------------------------------------------------
// Visualization hook: handles code visualization, language detection, samples
// ---------------------------------------------------------------------------

import { useCallback, useMemo } from "react";
import { detectLanguage, confidenceLabel } from "@/lib/detect-language";
import { SAMPLES, type Language } from "@/lib/samples";
import { toast } from "@/hooks/use-toast";

interface UseVisualizationOptions {
  code: string;
  language: Language;
  setLanguage: (lang: Language) => void;
  setCode: (code: string) => void;
  visualize: (code: string, lang: Language) => void;
  toast: any;
}

export function useVisualization({
  code,
  language,
  setLanguage,
  setCode,
  visualize,
  toast,
}: UseVisualizationOptions) {
  const langSamples = useMemo(() => SAMPLES.filter((s) => s.language === language), [language]);

  const runVisualize = useCallback(() => {
    const det = detectLanguage(code);
    const useLang = (det.confidence >= 0.45 ? det.language : language) as Language;
    if (useLang !== language) {
      setLanguage(useLang);
      toast({
        title: `Detected ${langLabel(useLang)}`,
        description: `Language auto-detected from your code (${confidenceLabel(det.confidence)} confidence).`,
      });
    }
    visualize(code, useLang);
  }, [code, language, visualize, toast]);

  const autoDetectLanguage = useCallback(() => {
    if (!code.trim()) {
      toast({
        title: "Nothing to detect",
        description: "Type or paste some code first.",
      });
      return;
    }
    const det = detectLanguage(code);
    setLanguage(det.language);
    toast({
      title: `Looks like ${langLabel(det.language)}`,
      description: `${confidenceLabel(det.confidence)} confidence detection.`,
    });
  }, [code, setLanguage, toast]);

  const loadSample = useCallback((id: string) => {
    const sample = SAMPLES.find((s) => s.id === id);
    if (!sample) return;
    setCode(sample.code);
    if (sample.language !== language) setLanguage(sample.language);
    visualize(sample.code, sample.language);
  }, [language, setCode, setLanguage, visualize]);

  const changeLanguage = useCallback((lang: Language) => {
    if (lang === language) return;
    setLanguage(lang);
    const sample = SAMPLES.find((s) => s.language === lang);
    if (sample) {
      setCode(sample.code);
      visualize(sample.code, lang);
    } else {
      // reset result will be handled by parent
    }
  }, [language, setCode, setLanguage, visualize]);

  return { runVisualize, autoDetectLanguage, loadSample, changeLanguage, langSamples };
}

// Re-export from constants
import { langLabel } from "@/lib/constants";