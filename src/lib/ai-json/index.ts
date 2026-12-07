// ---------------------------------------------------------------------------
// Tiered JSON parser + schema validation for AI responses.
// ---------------------------------------------------------------------------

export type ParseTier = "strict" | "fenced" | "extracted" | "lenient" | "truncated-repair";

export interface ParsedResult {
  value: unknown;
  tier: ParseTier;
}

export function parseAiJson(text: string, allowTruncationRepair: boolean): ParsedResult | null {
  const trimmed = text.trim();

  // Tier 1: strict - already valid JSON
  try {
    return { value: JSON.parse(trimmed), tier: "strict" };
  } catch {}

  // Tier 2: fenced - extract from ```json ... ```
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (fenced) {
    try {
      return { value: JSON.parse(fenced[1].trim()), tier: "fenced" };
    } catch {}
  }

  // Tier 3: extracted - first balanced JSON span
  const extracted = extractBalancedJsonSpan(trimmed);
  if (extracted) {
    try {
      return { value: JSON.parse(extracted), tier: "extracted" };
    } catch {}
  }

  // Tier 4: lenient - try to fix common issues
  const lenient = tryLenientParse(trimmed);
  if (lenient) return { value: lenient, tier: "lenient" };

  // Tier 5: truncation repair
  if (allowTruncationRepair) {
    const repaired = tryTruncationRepair(trimmed);
    if (repaired) return { value: repaired, tier: "truncated-repair" };
  }

  return null;
}

function tryLenientParse(text: string): unknown | null {
  // Remove trailing commas
  let fixed = text.replace(/,(\s*[}\]])/g, "$1");
  // Fix single quotes
  fixed = fixed.replace(/'([^']*)'/g, '"$1"');
  try {
    return JSON.parse(fixed);
  } catch {
    return null;
  }
}

function tryTruncationRepair(text: string): unknown | null {
  // Try to close unclosed brackets/braces
  let openBraces = 0, openBrackets = 0;
  for (const ch of text) {
    if (ch === "{") openBraces++;
    else if (ch === "}") openBraces--;
    else if (ch === "[") openBrackets++;
    else if (ch === "]") openBrackets--;
  }
  let repaired = text;
  repaired += "}".repeat(Math.max(0, openBraces));
  repaired += "]".repeat(Math.max(0, openBrackets));
  try {
    return JSON.parse(repaired);
  } catch {
    return null;
  }
}

export function extractBalancedJsonSpan(text: string): string | null {
  let attempts = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch !== "{" && ch !== "[") continue;
    if (++attempts > 20) return null;
    const span = balancedSpanFrom(text, i);
    if (span) return span;
  }
  return null;
}

function balancedSpanFrom(text: string, open: number): string | null {
  const stack: string[] = [];
  let inStr = false;
  let quote = "";
  let esc = false;
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === quote) inStr = false;
      continue;
    }
    if (ch === '"' || ch === "'") { inStr = true; quote = ch; continue; }
    if (ch === "{" || ch === "[") stack.push(ch);
    else if (ch === "}" || ch === "]") {
      const opener = stack.pop();
      if (!opener) return null;
      if ((opener === "{" && ch === "}") || (opener === "[" && ch === "]")) {
        if (stack.length === 0) return text.slice(open, i + 1);
      } else return null;
    }
  }
  return null;
}

// --- Schema validation ---

export interface ValidationResult {
  ok: boolean;
  trace?: { nodes: any[]; edges: any[]; steps: any[] };
  dropped?: { nodes: number; edges: number; steps: number; vars: number };
  reason?: string;
}

export function validateAiTrace(obj: unknown): ValidationResult {
  if (!obj || typeof obj !== "object") return { ok: false, reason: "Not an object" };
  const o = obj as Record<string, unknown>;

  if (!Array.isArray(o.nodes) || !Array.isArray(o.edges) || !Array.isArray(o.steps)) {
    return { ok: false, reason: "Missing nodes/edges/steps arrays" };
  }

  const nodeIds = new Set(o.nodes.map((n: any) => n?.id).filter(Boolean));
  const validEdges = o.edges.filter((e: any) => nodeIds.has(e?.from) && nodeIds.has(e?.to));
  const validSteps = o.steps.filter((s: any) => s?.nodeId && (nodeIds.has(s.nodeId) || s.nodeId === "__end__"));

  const dropped = {
    nodes: 0,
    edges: o.edges.length - validEdges.length,
    steps: o.steps.length - validSteps.length,
    vars: 0,
  };

  return {
    ok: validEdges.length > 0 && validSteps.length > 0,
    trace: { nodes: o.nodes, edges: validEdges, steps: validSteps },
    dropped,
  };
}

export interface QuizValidationResult {
  ok: boolean;
  questions?: any[];
  dropped?: number;
}

export function validateQuizQuestions(obj: unknown): QuizValidationResult {
  if (!obj || typeof obj !== "object") return { ok: false };
  const o = obj as Record<string, unknown>;
  if (!Array.isArray(o.questions)) return { ok: false };
  const valid = o.questions.filter((q: any) =>
    typeof q?.question === "string" &&
    Array.isArray(q?.options) && q.options.length >= 2 &&
    typeof q?.answer === "number" && q.answer >= 0 && q.answer < (q.options?.length ?? 0) &&
    typeof q?.explanation === "string"
  );
  return { ok: valid.length > 0, questions: valid, dropped: o.questions.length - valid.length };
}