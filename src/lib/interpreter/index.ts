// ---------------------------------------------------------------------------
// JavaScript interpreter: lexer → parser → tracer → flowchart builder.
// ---------------------------------------------------------------------------

import { tokenize } from "./lexer";
import { Parser } from "./parser";
import { Tracer, type TraceStep } from "./tracer";
import { buildFlowchart, type FlowGraph, type FlowNode, type FlowEdge } from "./flowchart";
import type { VarSnapshot } from "./tracer";

export interface Step {
  id: string;
  nodeId: string;
  desc: string;
  line: number;
  vars: { name: string; value: string; scope: string }[];
  output?: string;
  edgeId?: string;
}

export interface CompileResult {
  steps: Step[];
  flow: FlowGraph | null;
  calls: CallNode[];
  parseError: { line: number; message: string } | null;
}

export function compileAndTrace(code: string): CompileResult {
  try {
    const tokens = tokenize(code);
    const parser = new Parser(tokens);
    const ast = parser.parse();
    const tracer = new Tracer(ast);
    const traceSteps = tracer.trace();
    const flow = buildFlowchart(traceSteps);

    const steps: Step[] = traceSteps.map(s => ({
      id: s.id,
      nodeId: s.nodeId,
      desc: s.desc,
      line: s.line,
      vars: s.vars,
      output: s.output,
      edgeId: s.edgeId,
    }));

    return { steps, flow, calls: [], parseError: null };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Parse error";
    const lineMatch = message.match(/line (\d+)/i);
    return {
      steps: [],
      flow: null,
      calls: [],
      parseError: { line: lineMatch ? parseInt(lineMatch[1], 10) : 1, message },
    };
  }
}

// Re-export types from submodules
export type { FlowGraph, FlowNode, FlowEdge } from "./flowchart";
export type { TraceStep } from "./tracer";
export { Parser } from "./parser";
export { Tracer } from "./tracer";
export { tokenize } from "./lexer";
export { buildFlowchart } from "./flowchart";

// Re-export constants and types needed by FlowChartCanvas and ai-trace
export type { Flowchart, FlowSection, ExecStep, StackFrame, CallNode } from "./flowchart";
export type { VarSnapshot } from "./tracer";
export { COL_W, ROW_H } from "./flowchart";