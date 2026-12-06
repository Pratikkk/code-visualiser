// ---------------------------------------------------------------------------
// Strict parsing + schema validation for AI-generated JSON.
//
// The AI endpoints used to accept nearly anything parseable — silently
// "repairing" truncated output by fabricating brackets and null values, and
// serving any object that happened to have a `nodes` key. This module replaces
// that with tiered parsing (strict first, risky repairs last) plus structural
// validation so malformed traces are rejected or sanitized with drop counts
// instead of being rendered as broken visualizations.
// ---------------------------------------------------------------------------

import JSON5 from "json5";

export type ParseTier =
  | "strict" // raw text is valid JSON
  | "fenced" // valid JSON after stripping markdown code fences
  | "extracted" // valid JSON found as a balanced {...}/[...] span inside prose
  | "lenient" // needed trailing-comma removal, Python literals, or JSON5
  | "truncated"; // response was cut off; repaired by dropping the incomplete tail

export interface ParseResult {
  value: unknown;
  tier: ParseTier;
}

const MAX_SPAN_ATTEMPTS = 20;

/**
 * Find the first balanced JSON object/array span in `text`, respecting string
 * literals and escapes. Returns null when no balanced span exists (e.g. the
 * response was cut off mid-object).
 */
export function extractAllBalancedSpans(text: string, cap = MAX_SPAN_ATTEMPTS): string[] {
  const spans: string[] = [];
  let attempts = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch !== "{" && ch !== "[") continue;
    if (++attempts > cap) break;
    const span = balancedSpanFrom(text, i);
    if (span) spans.push(span);
  }
  return spans;
}

/**
 * Find the longest (outermost) balanced JSON span in `text`, respecting string
 * literals and escapes. Returns null when no balanced span exists (e.g. the
 * response was cut off mid-object).
 */
export function extractBalancedJsonSpan(text: string): string | null {
  const spans = extractAllBalancedSpans(text);
  if (spans.length === 0) return null;
  return spans.reduce((a, b) => (b.length > a.length ? b : a));
}

/** Scan from `open` for the matching close, ignoring braces inside strings. */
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
    if (ch === '"' || ch === "'") {
      inStr = true;
      quote = ch;
      continue;
    }
    if (ch === "{" || ch === "[") stack.push(ch);
    else if (ch === "}" || ch === "]") {
      const opener = stack.pop();
      if (!opener) return null; // stray close before our opener balanced
      if ((opener === "{" && ch === "}") || (opener === "[" && ch === "]")) {
        if (stack.length === 0) return text.slice(open, i + 1);
      } else {
        return null; // mismatched — not JSON
      }
    }
  }
  return null; // never balanced
}

/** Replace Python-style true/false/null literals, outside of strings. */
function fixPythonLiterals(s: string): string {
  const map: Record<string, string> = { True: "true", False: "false", None: "null" };
  let out = "";
  let inStr = false;
  let quote = "";
  let esc = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === quote) inStr = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = true;
      quote = ch;
      out += ch;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < s.length && /[A-Za-z_0-9]/.test(s[j])) j++;
      const word = s.slice(i, j);
      out += map[word] ?? word;
      i = j - 1;
      continue;
    }
    out += ch;
  }
  return out;
}

const stripTrailingCommas = (s: string) => s.replace(/,\s*([}\]])/g, "$1");
const stripFences = (s: string) =>
  s
    .replace(/^\s*```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/, "")
    .trim();

/**
 * Parse AI output as JSON through escalating tiers. Strict `JSON.parse` is
 * always tried first; the risky "truncated" tier (cutting the incomplete tail
 * off a cut-off response) only runs when `allowTruncated` is set, and even then
 * the result must still be structurally valid (callers validate afterwards).
 *
 * Unlike the previous implementation this NEVER fabricates `:null` values for
 * half-written keys — incomplete fragments are dropped, not invented.
 */
export function parseAiJson(raw: string, allowTruncated = true): ParseResult | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Tier 1: strict
  try {
    return { value: JSON.parse(trimmed), tier: "strict" };
  } catch {
    /* next tier */
  }

  // Tier 2: strip markdown fences
  const fenced = stripFences(trimmed);
  if (fenced !== trimmed) {
    try {
      return { value: JSON.parse(fenced), tier: "fenced" };
    } catch {
      /* next tier */
    }
  }

  // A response that OPENS with { or [ but never balances it is a truncated
  // response. Mining inner balanced spans there would yield fragments (e.g. a
  // lone node object), so those responses skip tiers 3-4 entirely and go to
  // the truncation repair — or fail.
  const startsStructured = fenced.startsWith("{") || fenced.startsWith("[");
  const outerBalanced = startsStructured && balancedSpanFrom(fenced, 0) !== null;

  let candidates: string[];
  if (startsStructured) {
    // Only the full outer span is acceptable — never inner fragments.
    candidates = outerBalanced ? [fenced] : [];
  } else {
    // Prose-wrapped JSON: lift balanced spans, longest (outermost) first.
    candidates = extractAllBalancedSpans(fenced).sort((a, b) => b.length - a.length);
  }

  // Tier 3: extract a balanced span from surrounding prose
  for (const c of candidates) {
    try {
      return { value: JSON.parse(c), tier: "extracted" };
    } catch {
      /* next tier */
    }
  }

  // Tier 4: lenient repairs (trailing commas, True/False/None, JSON5).
  // NaN/Infinity are intentionally NOT rewritten: JSON5 parses them as numbers
  // so `"value": NaN` survives as the meaningful string "NaN" after coercion.
  for (const c of candidates) {
    const lenient = [c, stripTrailingCommas(c), fixPythonLiterals(c), stripTrailingCommas(fixPythonLiterals(c))];
    for (const l of lenient) {
      try {
        return { value: JSON.parse(l), tier: "lenient" };
      } catch {
        try {
          return { value: JSON5.parse(l), tier: "lenient" };
        } catch {
          /* keep trying */
        }
      }
    }
  }

  // Tier 5: the response was cut off mid-structure. Cut back to the last
  // complete child at any nesting level, then close the open brackets.
  // No values are fabricated — the incomplete tail is discarded.
  if (allowTruncated && startsStructured && !outerBalanced) {
    const repaired = repairTruncated(fenced);
    if (repaired) {
      try {
        return { value: JSON.parse(repaired), tier: "truncated" };
      } catch {
        /* give up */
      }
    }
  }

  return null;
}

/**
 * Repair a response that was cut off before the outermost structure closed.
 * Walks the outermost object/array, remembers where each complete direct child
 * ends, then truncates after the last complete child and closes the opens.
 */
function repairTruncated(text: string): string | null {
  const start = text.search(/[{[]/);
  if (start < 0) return null;

  let depth = 0;
  let inStr = false;
  let quote = "";
  let esc = false;
  let lastChildEnd = -1;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === quote) inStr = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = true;
      quote = ch;
      continue;
    }
    if (ch === "{" || ch === "[") {
      depth++;
    } else if (ch === "}" || ch === "]") {
      depth--;
      if (depth === 0) return null; // actually balanced — not truncated
      // any close that leaves us inside the outer structure means a complete
      // child (at some nesting level) just ended — a safe cut point
      if (depth >= 1) lastChildEnd = i;
    }
  }

  if (lastChildEnd <= start) return null; // nothing complete to keep
  let cut = text.slice(start, lastChildEnd + 1).replace(/,\s*$/, "");
  // close only the structures still open at the cut point
  depth = 0;
  inStr = false;
  esc = false;
  const stack: string[] = [];
  for (const ch of cut) {
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{" || ch === "[") stack.push(ch);
    else if (ch === "}" || ch === "]") stack.pop();
  }
  for (let i = stack.length - 1; i >= 0; i--) {
    cut += stack[i] === "{" ? "}" : "]";
  }
  return cut;
}

// ---------------------------------------------------------------------------
// Trace validation
// ---------------------------------------------------------------------------

const NODE_KINDS = new Set(["start", "end", "process", "decision", "io", "return", "break", "continue", "join"]);
const EDGE_KINDS = new Set(["main", "false", "loop", "break"]);

const MAX_NODES = 2000;
const MAX_EDGES = 6000;
const MAX_STEPS = 2000;
const MAX_VARS_PER_STEP = 200;

export interface ValidatedNode {
  id: string;
  kind: string;
  label: string;
  line: number;
  col: number;
  row: number;
  section: string;
}

export interface ValidatedEdge {
  id: string;
  from: string;
  to: string;
  kind: string;
  label?: "true" | "false";
}

export interface ValidatedVar {
  name: string;
  value: string;
  scope: string;
}

export interface ValidatedStep {
  nodeId: string;
  desc: string;
  line: number;
  vars: ValidatedVar[];
  output?: string;
  error?: string;
  decisionValue?: boolean;
}

export interface ValidatedTrace {
  nodes: ValidatedNode[];
  edges: ValidatedEdge[];
  steps: ValidatedStep[];
  error?: { message: string; line: number };
}

export interface TraceValidation {
  ok: boolean;
  reason?: string;
  trace?: ValidatedTrace;
  dropped?: { nodes: number; edges: number; steps: number; vars: number };
}

function asInt(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

function asTrimmedString(v: unknown, max: number): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

/** Coerce a var value to the string form the UI expects; null when unusable. */
function coerceVarValue(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return v.slice(0, 500);
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v) || typeof v === "object") {
    try {
      return JSON.stringify(v).slice(0, 500);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Validate and sanitize a parsed AI trace. Invalid entries are DROPPED (with
 * counts) rather than coerced into something that renders wrong; the trace is
 * rejected outright only when nothing usable remains.
 */
export function validateAiTrace(value: unknown): TraceValidation {
  const dropped = { nodes: 0, edges: 0, steps: 0, vars: 0 };

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, reason: "not an object", dropped };
  }
  const obj = value as Record<string, unknown>;

  // Model-reported syntax error path: {"nodes":[],"steps":[],"error":{...}}
  const err = obj.error as Record<string, unknown> | undefined;
  if (err && typeof err.message === "string" && err.message.trim()) {
    return {
      ok: true,
      trace: {
        nodes: [],
        edges: [],
        steps: [],
        error: { message: err.message.slice(0, 500), line: asInt(err.line, 0) },
      },
      dropped,
    };
  }

  // ---- nodes ----
  if (!Array.isArray(obj.nodes) || obj.nodes.length === 0) {
    return { ok: false, reason: "missing or empty nodes array", dropped };
  }
  const nodes: ValidatedNode[] = [];
  const nodeIds = new Set<string>();
  for (const n of obj.nodes.slice(0, MAX_NODES)) {
    if (!n || typeof n !== "object") {
      dropped.nodes++;
      continue;
    }
    const rec = n as Record<string, unknown>;
    const id = asTrimmedString(rec.id, 64).trim();
    if (!id || nodeIds.has(id)) {
      dropped.nodes++;
      continue;
    }
    const kind = typeof rec.kind === "string" && NODE_KINDS.has(rec.kind) ? rec.kind : "process";
    nodeIds.add(id);
    nodes.push({
      id,
      kind,
      label: asTrimmedString(rec.label, 120),
      line: asInt(rec.line, 0),
      col: asInt(rec.col, 0),
      row: asInt(rec.row, 0),
      section: asTrimmedString(rec.section, 64) || "main",
    });
  }
  if (nodes.length === 0) {
    return { ok: false, reason: "no valid nodes", dropped };
  }

  // ---- edges ----
  const edges: ValidatedEdge[] = [];
  if (Array.isArray(obj.edges)) {
    for (const e of obj.edges.slice(0, MAX_EDGES)) {
      if (!e || typeof e !== "object") {
        dropped.edges++;
        continue;
      }
      const rec = e as Record<string, unknown>;
      const from = asTrimmedString(rec.from, 64);
      const to = asTrimmedString(rec.to, 64);
      if (!from || !to || !nodeIds.has(from) || !nodeIds.has(to)) {
        dropped.edges++;
        continue;
      }
      edges.push({
        id: asTrimmedString(rec.id, 64) || `e${edges.length + 1}`,
        from,
        to,
        kind: typeof rec.kind === "string" && EDGE_KINDS.has(rec.kind) ? rec.kind : "main",
        label: rec.label === "true" || rec.label === "false" ? rec.label : undefined,
      });
    }
  }

  // ---- steps ----
  if (!Array.isArray(obj.steps) || obj.steps.length === 0) {
    return { ok: false, reason: "missing or empty steps array", dropped };
  }
  const steps: ValidatedStep[] = [];
  for (const s of obj.steps.slice(0, MAX_STEPS)) {
    if (!s || typeof s !== "object") {
      dropped.steps++;
      continue;
    }
    const rec = s as Record<string, unknown>;
    const nodeId = asTrimmedString(rec.nodeId, 64);
    // "__end__" is the client's sentinel for the main END node
    if ((!nodeId || (!nodeIds.has(nodeId) && nodeId !== "__end__"))) {
      dropped.steps++;
      continue;
    }
    const vars: ValidatedVar[] = [];
    if (Array.isArray(rec.vars)) {
      for (const v of rec.vars.slice(0, MAX_VARS_PER_STEP)) {
        if (!v || typeof v !== "object") {
          dropped.vars++;
          continue;
        }
        const vr = v as Record<string, unknown>;
        const name = asTrimmedString(vr.name, 64).trim();
        const val = coerceVarValue(vr.value);
        if (!name || val === null) {
          dropped.vars++;
          continue;
        }
        vars.push({ name, value: val, scope: asTrimmedString(vr.scope, 64) || "global" });
      }
    }
    const step: ValidatedStep = {
      nodeId,
      desc: asTrimmedString(rec.desc, 300),
      line: asInt(rec.line, 0),
      vars,
    };
    if (typeof rec.output === "string" && rec.output.length > 0) {
      step.output = rec.output.slice(0, 2000);
    }
    if (typeof rec.error === "string" && rec.error.length > 0) {
      step.error = rec.error.slice(0, 2000);
    }
    if (typeof rec.decisionValue === "boolean") {
      step.decisionValue = rec.decisionValue;
    }
    steps.push(step);
  }
  if (steps.length === 0) {
    return { ok: false, reason: "no valid steps (all referenced unknown nodes?)", dropped };
  }

  return { ok: true, trace: { nodes, edges, steps }, dropped };
}

// ---------------------------------------------------------------------------
// Quiz validation
// ---------------------------------------------------------------------------

export interface ValidatedQuestion {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

export interface QuizValidation {
  ok: boolean;
  reason?: string;
  questions?: ValidatedQuestion[];
  dropped?: number;
}

/** Validate a parsed quiz payload: {questions:[...]} or a bare [...] array. */
export function validateQuizQuestions(value: unknown): QuizValidation {
  let list: unknown;
  if (Array.isArray(value)) {
    list = value;
  } else if (value && typeof value === "object" && Array.isArray((value as Record<string, unknown>).questions)) {
    list = (value as Record<string, unknown>).questions;
  } else {
    return { ok: false, reason: "expected {questions:[...]} or an array" };
  }

  let dropped = 0;
  const questions: ValidatedQuestion[] = [];
  for (const q of (list as unknown[]).slice(0, 20)) {
    if (!q || typeof q !== "object") {
      dropped++;
      continue;
    }
    const rec = q as Record<string, unknown>;
    const question = asTrimmedString(rec.question, 300).trim();
    const rawOptions = Array.isArray(rec.options) ? rec.options : [];
    const options = rawOptions
      .slice(0, 6)
      .map((o) => (typeof o === "string" ? o.trim().slice(0, 120) : ""))
      .filter((o) => o.length > 0);
    const answer = typeof rec.answer === "number" && Number.isInteger(rec.answer) ? rec.answer : -1;
    const explanation = asTrimmedString(rec.explanation, 1000);
    if (!question || options.length < 2 || answer < 0 || answer >= options.length) {
      dropped++;
      continue;
    }
    questions.push({ question, options, answer, explanation });
  }

  if (questions.length === 0) {
    return { ok: false, reason: "no valid quiz questions", dropped };
  }
  return { ok: true, questions, dropped };
}
