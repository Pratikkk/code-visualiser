import { describe, it, expect } from "vitest";
import {
  parseAiJson,
  extractBalancedJsonSpan,
  extractAllBalancedSpans,
  validateAiTrace,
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
});
