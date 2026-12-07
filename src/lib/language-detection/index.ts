// ---------------------------------------------------------------------------
// Language detection from source code using simple heuristics.
// ---------------------------------------------------------------------------

export type Language = "javascript" | "python" | "cpp" | "java" | "go" | "ruby" | "sql";

const PATTERNS: Record<Language, RegExp[]> = {
  javascript: [/\b(let|const|var)\s+\w+\s*=/, /\bconsole\.log\(/, /\bfunction\s+\w+\s*\(/, /\b=>\s*\{/, /\b(if|else|for|while)\s*\(/],
  python: [/\bdef\s+\w+\s*\(/, /\bprint\(/, /\bif\s+.*:/, /\bfor\s+\w+\s+in\s+/, /\bwhile\s+.*:/, /\belif\s+.*:/],
  cpp: [/\b#include\s*</, /\bint\s+main\s*\(/, /\bstd::/, /\bcout\s*<</, /\bcin\s*>>/, /\b(vector|map|string)\s*</],
  java: [/\bpublic\s+class\s+\w+/, /\bpublic\s+static\s+void\s+main\s*\(/, /\bSystem\.out\.println\(/, /\bimport\s+java\./],
  go: [/\bpackage\s+main/, /\bfunc\s+main\s*\(/, /\bfmt\.Print/, /\b:=\s*/, /\bgo\s+\w+\s*\(/],
  ruby: [/\bdef\s+\w+/, /\bputs\s+/, /\bend\b/, /\bdo\s*\|.*\|/, /\b\.each\s*\{/],
  sql: [/\b(CREATE|INSERT|SELECT|UPDATE|DELETE|DROP)\s+/i, /\bTABLE\s+\w+/i, /\bFROM\s+\w+/i, /\bWHERE\s+/i, /\bJOIN\s+/i],
};

export function detectLanguage(code: string): { language: Language; confidence: number } {
  const scores: Record<Language, number> = {
    javascript: 0, python: 0, cpp: 0, java: 0, go: 0, ruby: 0, sql: 0,
  };

  for (const [lang, patterns] of Object.entries(PATTERNS)) {
    for (const pattern of patterns) {
      if (pattern.test(code)) scores[lang as Language] += 1;
    }
  }

  let best: Language = "javascript";
  let maxScore = 0;
  for (const [lang, score] of Object.entries(scores)) {
    if (score > maxScore) { maxScore = score; best = lang as Language; }
  }

  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  const confidence = total > 0 ? maxScore / total : 0.5;
  return { language: best, confidence };
}

export function confidenceLabel(confidence: number): string {
  if (confidence >= 0.8) return "high";
  if (confidence >= 0.5) return "medium";
  return "low";
}