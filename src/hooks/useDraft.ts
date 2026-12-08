// ---------------------------------------------------------------------------
// Draft persistence hook: autosave/load editor draft
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useState } from "react";
import { decodeShare, buildShareUrl } from "@/lib/share";
import { toast } from "@/hooks/use-toast";
import type { Language } from "@/lib/samples";

interface UseDraftOptions {
  code: string;
  language: Language;
  setCode: (code: string) => void;
  setLanguage: (lang: Language) => void;
  visualize: (code: string, lang: Language) => void;
  toast: any;
  restored: boolean;
  setRestored: (restored: boolean) => void;
}

export function useDraft({
  code,
  language,
  setCode,
  setLanguage,
  visualize,
  toast,
  restored,
  setRestored,
}: UseDraftOptions) {
  // restore shared link or local draft on mount
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash.startsWith("s=")) {
      const payload = decodeShare(hash.slice(2));
      if (payload?.c) {
        const lang = (typeof payload.l === "string" ? payload.l : "javascript") as Language;
        setLanguage(lang);
        setCode(payload.c);
        visualize(payload.c, lang);
        toast({
          title: "Shared program loaded",
          description: "The code from your share link is ready to visualize.",
        });
        setRestored(true);
        return;
      }
    }
    try {
      const saved = localStorage.getItem("cv-draft");
      if (saved) {
        const payload = JSON.parse(saved) as { l?: string; c?: string };
        if (payload.c && typeof payload.c === "string") {
          const lang = (typeof payload.l === "string" ? payload.l : "javascript") as Language;
          setLanguage(lang);
          setCode(payload.c);
          if (lang === "javascript" || lang === "sql") {
            visualize(payload.c, lang);
          }
        }
      }
    } catch {
      // ignore malformed drafts
    }
    setRestored(true);
  }, []);

  // autosave draft
  useEffect(() => {
    if (!restored) return;
    try {
      localStorage.setItem("cv-draft", JSON.stringify({ l: language, c: code }));
    } catch {
      // storage may be unavailable (private mode)
    }
  }, [code, language, restored]);
}