// ---------------------------------------------------------------------------
// Report generation: build a Markdown summary of a visualization run.
// ---------------------------------------------------------------------------

import type { CompileResult } from "@/lib/interpreter";

export function buildReportMarkdown(result: CompileResult, code: string, language: string): string {
  const lines: string[] = [];
  lines.push(`# Code Visualization Report`);
  lines.push("");
  lines.push(`**Language:** ${language}`);
  lines.push(`**Generated:** ${new Date().toISOString()}`);
  lines.push("");
  lines.push(`## Source Code`);
  lines.push("");
  lines.push("```" + language);
  lines.push(code);
  lines.push("```");
  lines.push("");
  lines.push(`## Execution Trace`);
  lines.push("");
  lines.push(`| Step | Line | Description | Variables | Output |`);
  lines.push(`|------|------|-------------|-----------|--------|`);

  for (const step of result.steps) {
    const vars = step.vars.map(v => `${v.name}=${v.value}`).join(", ") || "—";
    const output = step.output ?? "—";
    lines.push(`| ${step.id} | ${step.line} | ${step.desc} | ${vars} | ${output} |`);
  }

  lines.push(``);
  if (result.flow) {
    lines.push(`## Flowchart`);
    lines.push(``);
    lines.push(`**Nodes:** ${result.flow.nodes.size}`);
    lines.push(`**Edges:** ${result.flow.edges.size}`);
    lines.push(``);
    lines.push(`### Nodes`);
    lines.push(``);
    lines.push(`| ID | Kind | Label | Line | Section |`);
    lines.push(`|----|------|-------|------|---------|`);
    for (const [id, node] of result.flow.nodes) {
      lines.push(`| ${id} | ${node.kind} | ${node.label} | ${node.line} | ${node.section} |`);
    }
    lines.push(``);
    lines.push(`### Edges`);
    lines.push(``);
    lines.push(`| ID | From | To | Kind | Label |`);
    lines.push(`|----|------|----|------|-------|`);
    for (const [id, edge] of result.flow.edges) {
      lines.push(`| ${id} | ${edge.from} | ${edge.to} | ${edge.kind} | ${edge.label ?? "—"} |`);
    }
  }

  return lines.join("\n");
}

export function downloadMarkdown(content: string, filename: string): void {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: "text/markdown" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}