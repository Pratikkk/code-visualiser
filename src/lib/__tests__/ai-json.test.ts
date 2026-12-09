import { describe, it, expect } from "vitest";
import {
  parseAiJson,
  extractBalancedJsonSpan,
  extractAllBalancedSpans,
  validateAiTrace,
  validateQuizQuestions,
} from "@/lib/ai-json";

describe("extractBalancedJsonSpan", () => {
  it("extracts a simple JSON object", () => {
    const result = extractBalancedJsonSpan('{"key": "value"}');
    expect(result).toBe('{"key": "value"}');
  });

  it("extracts JSON from surrounding text", () => {
    const result = extractBalancedJsonSpan('Here is the answer: {"a": 1} end.');
    expect(result).toBe('{"a": 1}');
  });

  it("extracts nested JSON objects", () => {
    const result = extractBalancedJsonSpan('prefix {"outer": {"inner": [1, 2]}} suffix');
    expect(result).toBe('{"outer": {"inner": [1, 2]}}');
  });

  it("returns null for unbalanced JSON", () => {
    const result = extractBalancedJsonSpan('{"a": 1');
    expect(result).toBeNull();
  });

  it("returns null when no JSON present", () => {
    const result = extractBalancedJsonSpan("just some text");
    expect(result).toBeNull();
  });

  it("handles JSON arrays", () => {
    const result = extractBalancedJsonSpan('text [1, 2, {"x": true}] more');
    expect(result).toBe('[1, 2, {"x": true}]');
  });

  it("respects braces inside strings", () => {
    const result = extractBalancedJsonSpan('{"label": "{not a brace}"}');
    expect(result).toBe('{"label": "{not a brace}"}');
  });
});

describe("extractAllBalancedSpans", () => {
  it("finds multiple top-level spans", () => {
    const spans = extractAllBalancedSpans('{"a": 1} and {"b": 2}');
    expect(spans).toHaveLength(2);
    expect(spans).toContain('{"a": 1}');
    expect(spans).toContain('{"b": 2}');
  });

  it("returns empty array when no spans", () => {
    const spans = extractAllBalancedSpans("no json here");
    expect(spans).toEqual([]);
  });
});

describe("parseAiJson", () => {
  it("parses strict valid JSON", () => {
    const result = parseAiJson('{"nodes": [], "steps": []}');
    expect(result).not.toBeNull();
    expect(result!.tier).toBe("strict");
    expect(result!.value).toEqual({ nodes: [], steps: [] });
  });

  it("parses JSON inside markdown code fences", () => {
    const result = parseAiJson('```json\n{"nodes": [], "steps": []}\n```');
    expect(result).not.toBeNull();
    expect(result!.tier).toBe("fenced");
  });

  it("extracts balanced span from prose", () => {
    const result = parseAiJson('Here is the result: {"nodes": [], "steps": []} done.');
    expect(result).not.toBeNull();
    expect(result!.tier).toBe("extracted");
  });

  it("returns null for completely invalid input", () => {
    const result = parseAiJson("not json at all");
    expect(result).toBeNull();
  });

  it("returns null for empty string", () => {
    const result = parseAiJson("");
    expect(result).toBeNull();
  });
});

describe("validateAiTrace", () => {
  const validTrace = {
    nodes: [
      { id: "n1", kind: "start", label: "START", line: 1, col: 0, row: 0, section: "main" },
      { id: "n2", kind: "process", label: "let x = 1", line: 1, col: 0, row: 1, section: "main" },
    ],
    edges: [{ id: "e1", from: "n1", to: "n2", kind: "main" }],
    steps: [{ nodeId: "n1", desc: "start", line: 1, vars: [] }],
  };

  it("accepts a valid trace", () => {
    const result = validateAiTrace(validTrace);
    expect(result.ok).toBe(true);
    expect(result.trace).toBeDefined();
    expect(result.trace!.nodes).toHaveLength(2);
  });

  it("rejects non-object values", () => {
    const result = validateAiTrace("not an object");
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("not an object");
  });

  it("rejects arrays", () => {
    const result = validateAiTrace([1, 2, 3]);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("not an object");
  });

  it("rejects missing nodes array", () => {
    const result = validateAiTrace({ steps: [] });
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("nodes");
  });

  it("rejects empty nodes array", () => {
    const result = validateAiTrace({ nodes: [], steps: [] });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("missing or empty nodes array");
  });

  it("drops invalid nodes but keeps valid ones", () => {
    const result = validateAiTrace({
      nodes: [
        { id: "n1", kind: "start", label: "START", line: 1, col: 0, row: 0, section: "main" },
        { id: "", kind: "process", label: "BAD", line: 1, col: 0, row: 1, section: "main" }, // invalid id
        { id: "n2", kind: "process", label: "OK", line: 1, col: 0, row: 2, section: "main" },
      ],
      edges: [{ id: "e1", from: "n1", to: "n2", kind: "main" }],
      steps: [{ nodeId: "n1", desc: "start", line: 1, vars: [] }],
    });
    expect(result.ok).toBe(true);
    expect(result.trace!.nodes).toHaveLength(2);
    expect(result.dropped?.nodes).toBe(1);
  });

  it("handles model-reported error path", () => {
    const result = validateAiTrace({
      nodes: [],
      edges: [],
      steps: [],
      error: { message: "Syntax error on line 3", line: 3 },
    });
    expect(result.ok).toBe(true);
    expect(result.trace!.error).toEqual({ message: "Syntax error on line 3", line: 3 });
  });

  it("drops steps referencing unknown nodes", () => {
    const result = validateAiTrace({
      nodes: [{ id: "n1", kind: "start", label: "START", line: 1, col: 0, row: 0, section: "main" }],
      edges: [],
      steps: [
        { nodeId: "n1", desc: "start", line: 1, vars: [] },
        { nodeId: "unknown", desc: "bad step", line: 2, vars: [] }, // unknown node
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.trace!.steps).toHaveLength(1);
    expect(result.dropped?.steps).toBe(1);
  });

  it("validates steps with vars", () => {
    const result = validateAiTrace({
      nodes: [{ id: "n1", kind: "start", label: "START", line: 1, col: 0, row: 0, section: "main" }],
      edges: [],
      steps: [
        {
          nodeId: "n1",
          desc: "start",
          line: 1,
          vars: [
            { name: "x", value: "42", scope: "global" },
            { name: "", value: "bad", scope: "global" }, // invalid: empty name
          ],
        },
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.trace!.steps[0].vars).toHaveLength(1);
    expect(result.dropped?.vars).toBe(1);
  });

  it("rejects steps with all invalid vars", () => {
    const result = validateAiTrace({
      nodes: [{ id: "n1", kind: "start", label: "START", line: 1, col: 0, row: 0, section: "main" }],
      edges: [],
      steps: [
        {
          nodeId: "n1",
          desc: "start",
          line: 1,
          vars: [
            { name: "", value: null, scope: "global" }, // invalid
          ],
        },
      ],
    });
    // Step has no valid vars but the step itself is valid
    expect(result.ok).toBe(true);
    expect(result.trace!.steps[0].vars).toEqual([]);
  });

  it("validates edges referencing existing nodes", () => {
    const result = validateAiTrace({
      nodes: [
        { id: "n1", kind: "start", label: "START", line: 1, col: 0, row: 0, section: "main" },
        { id: "n2", kind: "process", label: "PROC", line: 1, col: 0, row: 1, section: "main" },
      ],
      edges: [
        { id: "e1", from: "n1", to: "n2", kind: "main" },
        { id: "e2", from: "n1", to: "unknown", kind: "main" }, // references unknown node
      ],
      steps: [{ nodeId: "n1", desc: "start", line: 1, vars: [] }],
    });
    expect(result.ok).toBe(true);
    expect(result.trace!.edges).toHaveLength(1);
    expect(result.dropped?.edges).toBe(1);
  });
});

describe("validateQuizQuestions", () => {
  it("accepts valid quiz with questions array", () => {
    const result = validateQuizQuestions({
      questions: [
        { question: "What is 2+2?", options: ["3", "4", "5"], answer: 1, explanation: "2+2=4" },
        { question: "Capital of France?", options: ["London", "Paris"], answer: 1, explanation: "Paris is capital" },
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.questions).toHaveLength(2);
  });

  it("accepts bare questions array", () => {
    const result = validateQuizQuestions([
      { question: "Q1?", options: ["A", "B"], answer: 0, explanation: "A is correct" },
    ]);
    expect(result.ok).toBe(true);
    expect(result.questions).toHaveLength(1);
  });

  it("rejects non-object", () => {
    const result = validateQuizQuestions("not valid");
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("expected");
  });

  it("rejects questions without questions key", () => {
    const result = validateQuizQuestions({ other: [] });
    expect(result.ok).toBe(false);
  });

  it("drops invalid questions", () => {
    const result = validateQuizQuestions({
      questions: [
        { question: "Valid?", options: ["A", "B"], answer: 0, explanation: "ok" },
        { question: "", options: [], answer: -1, explanation: "" }, // invalid
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.questions).toHaveLength(1);
    expect(result.dropped).toBe(1);
  });

  it("rejects when no valid questions remain", () => {
    const result = validateQuizQuestions({
      questions: [
        { question: "", options: [], answer: -1, explanation: "" },
      ],
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("no valid quiz questions");
  });

  it("limits options to 6 and answer must be valid index", () => {
    const result = validateQuizQuestions({
      questions: [
        {
          question: "Q?",
          options: ["1", "2", "3", "4", "5", "6", "7"],
          answer: 5, // valid index (0-based) within 6 options
          explanation: "ok",
        },
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.questions![0].options).toHaveLength(6);
  });
});

