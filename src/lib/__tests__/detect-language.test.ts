import { describe, it, expect } from "vitest";
import { detectLanguage, confidenceLabel } from "@/lib/detect-language";

describe("detectLanguage", () => {
  it("detects JavaScript from console.log", () => {
    const result = detectLanguage("console.log('hello world');");
    expect(result.language).toBe("javascript");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("detects Python from def and print", () => {
    const result = detectLanguage("def hello():\n    print('hello')");
    expect(result.language).toBe("python");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("detects Java from public static void main", () => {
    const result = detectLanguage("public static void main(String[] args) {}");
    expect(result.language).toBe("java");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("detects C++ from #include", () => {
    const result = detectLanguage('#include <iostream>\nint main() { return 0; }');
    expect(result.language).toBe("cpp");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("detects Go from package main", () => {
    const result = detectLanguage('package main\nimport "fmt"\nfunc main() {}');
    expect(result.language).toBe("go");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("detects Ruby from puts and def/end", () => {
    const result = detectLanguage("def hello\n  puts 'hi'\nend");
    expect(result.language).toBe("ruby");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("detects SQL from SELECT ... FROM", () => {
    const result = detectLanguage("SELECT * FROM users WHERE id = 1");
    expect(result.language).toBe("sql");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("returns confidence between 0 and 1", () => {
    const result = detectLanguage("console.log('test');");
    expect(result.confidence).toBeGreaterThanOrEqual(0);
    expect(result.confidence).toBeLessThanOrEqual(1);
  });

  it("returns scores for all languages", () => {
    const result = detectLanguage("console.log('test');");
    expect(result.scores).toBeDefined();
    expect(typeof result.scores.javascript).toBe("number");
  });

  it("handles empty code gracefully", () => {
    const result = detectLanguage("");
    expect(result.language).toBeDefined();
    expect(result.confidence).toBeGreaterThanOrEqual(0);
  });
});

describe("confidenceLabel", () => {
  it("labels very high confidence", () => {
    expect(confidenceLabel(0.9)).toContain("very high");
  });

  it("labels high confidence", () => {
    expect(confidenceLabel(0.6)).toContain("high");
  });

  it("labels medium confidence", () => {
    expect(confidenceLabel(0.3)).toContain("medium");
  });

  it("labels low confidence", () => {
    expect(confidenceLabel(0.1)).toContain("low");
  });
});
