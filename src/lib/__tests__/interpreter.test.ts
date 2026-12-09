import { describe, it, expect } from "vitest";
import { compileAndTrace } from "@/lib/interpreter";

describe("compileAndTrace - basic statements", () => {
  it("compiles empty program", () => {
    const result = compileAndTrace("");
    expect(result.steps).toEqual([]);
    expect(result.flow).not.toBeNull();
    expect(result.parseError).toBeNull();
  });

  it("compiles variable declaration", () => {
    const result = compileAndTrace("let x = 42;");
    expect(result.parseError).toBeNull();
    expect(result.steps.length).toBeGreaterThan(0);
    const declStep = result.steps.find((s) => s.desc.includes("x"));
    expect(declStep).toBeDefined();
    expect(declStep!.vars.some((v) => v.name === "x")).toBe(true);
  });

  it("compiles multiple statements", () => {
    const result = compileAndTrace("let a = 1;\nlet b = 2;\nlet c = a + b;");
    expect(result.parseError).toBeNull();
    expect(result.steps.length).toBeGreaterThanOrEqual(3);
  });

  it("compiles console.log output", () => {
    const result = compileAndTrace("console.log('hello');");
    expect(result.parseError).toBeNull();
    const logStep = result.steps.find((s) => s.desc.includes("console.log") || s.output);
    expect(logStep).toBeDefined();
  });

  it("handles if statement", () => {
    const result = compileAndTrace("if (true) { let x = 1; }");
    expect(result.parseError).toBeNull();
    expect(result.steps.length).toBeGreaterThan(0);
    const ifStep = result.steps.find((s) => s.desc.toLowerCase().includes("if"));
    expect(ifStep).toBeDefined();
  });

  it("handles while loop", () => {
    const result = compileAndTrace("let i = 0;\nwhile (i < 3) { i = i + 1; }");
    expect(result.parseError).toBeNull();
    expect(result.steps.length).toBeGreaterThan(0);
  });

  it("handles function declaration and call", () => {
    const result = compileAndTrace("function add(a, b) { return a + b; }\nlet r = add(2, 3);");
    expect(result.parseError).toBeNull();
    expect(result.steps.length).toBeGreaterThan(0);
  });

  it("returns parse error for invalid code", () => {
    const result = compileAndTrace("let x = ;");
    expect(result.parseError).not.toBeNull();
    expect(result.parseError!.message).toBeTruthy();
    expect(result.steps).toEqual([]);
  });

  it("flowchart has start and end nodes", () => {
    const result = compileAndTrace("let x = 1;");
    expect(result.flow).not.toBeNull();
    const flow = result.flow!;
    const hasStart = Array.from(flow.nodes.values()).some((n) => n.kind === "start");
    const hasEnd = Array.from(flow.nodes.values()).some((n) => n.kind === "end");
    expect(hasStart).toBe(true);
    expect(hasEnd).toBe(true);
  });
});

describe("compileAndTrace - variable values", () => {
  it("tracks variable assignment values", () => {
    const result = compileAndTrace("let x = 100;");
    expect(result.parseError).toBeNull();
    const xStep = result.steps.find((s) => s.vars.some((v) => v.name === "x" && v.value === "100"));
    expect(xStep).toBeDefined();
  });

  it("tracks variable reassignment", () => {
    const result = compileAndTrace("let x = 1;\nlet x = 2;");
    expect(result.parseError).toBeNull();
    const xSteps = result.steps.filter((s) => s.vars.some((v) => v.name === "x"));
    expect(xSteps.length).toBeGreaterThanOrEqual(1);
  });
});

describe("compileAndTrace - error handling", () => {
  it("does not throw on empty input", () => {
    expect(() => compileAndTrace("")).not.toThrow();
  });

  it("does not throw on whitespace only", () => {
    expect(() => compileAndTrace("   \n\n  ")).not.toThrow();
  });

  it("returns flow null on parse error", () => {
    const result = compileAndTrace("this is not valid code @@@");
    expect(result.flow).toBeNull();
    expect(result.parseError).not.toBeNull();
  });
});
