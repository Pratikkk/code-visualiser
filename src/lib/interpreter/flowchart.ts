// ---------------------------------------------------------------------------
// Flowchart builder from trace steps.
// ---------------------------------------------------------------------------

import type { TraceStep } from "./tracer";

export const COL_W = 240;
export const ROW_H = 100;

export interface FlowNode {
  kind: "start" | "process" | "decision" | "io" | "return" | "end";
  label: string;
  line: number;
  col: number;
  row: number;
  section: string;
}

export interface FlowEdge {
  from: string;
  to: string;
  kind: "main" | "loop" | "call" | "return" | "true" | "false";
  label?: string;
}

export interface FlowGraph {
  nodes: Map<string, FlowNode>;
  edges: Map<string, FlowEdge>;
  mainEndId: string | undefined;
}

export type Flowchart = FlowGraph;

export type FlowSection = "main" | `fn:${string}`;

export interface ExecStep {
  id: string;
  nodeId: string;
  desc: string;
  line: number;
  vars: { name: string; value: string; scope: string }[];
  output?: string;
  edgeId?: string;
}

export interface StackFrame {
  funcName: string;
  params: string[];
  locals: Map<string, any>;
  returnAddr: number;
}

export interface CallNode {
  id: string;
  funcName: string;
  parentId: string | null;
  children: CallNode[];
}

export function buildFlowchart(steps: TraceStep[]): FlowGraph {
  const nodes = new Map<string, FlowNode>();
  const edges = new Map<string, FlowEdge>();
  const nodeIdMap = new Map<string, string>();

  let nodeCounter = 0;
  let edgeCounter = 0;

  for (const step of steps) {
    const key = `${step.line}:${step.desc}`;
    if (!nodeIdMap.has(key)) {
      const id = `n${++nodeCounter}`;
      nodeIdMap.set(key, id);
      nodes.set(id, {
        kind: inferKind(step),
        label: step.desc,
        line: step.line,
        col: 0,
        row: nodeCounter,
        section: "main",
      });
    }
  }

  const startId = `n${++nodeCounter}`;
  nodes.set(startId, { kind: "start", label: "START", line: 0, col: 0, row: 0, section: "main" });

  const endId = `n${++nodeCounter}`;
  nodes.set(endId, { kind: "end", label: "END", line: 0, col: 0, row: nodeCounter + 1, section: "main" });

  const firstKey = `${steps[0]?.line}:${steps[0]?.desc}`;
  if (firstKey && nodeIdMap.has(firstKey)) {
    edges.set(`e${++edgeCounter}`, { from: startId, to: nodeIdMap.get(firstKey)!, kind: "main" });
  }

  let prevFlowId = nodeIdMap.get(firstKey);
  for (let i = 1; i < steps.length; i++) {
    const key = `${steps[i].line}:${steps[i].desc}`;
    const currFlowId = nodeIdMap.get(key);
    if (prevFlowId && currFlowId && prevFlowId !== currFlowId) {
      edges.set(`e${++edgeCounter}`, { from: prevFlowId, to: currFlowId, kind: "main" });
    }
    prevFlowId = currFlowId;
  }

  const lastKey = `${steps[steps.length - 1]?.line}:${steps[steps.length - 1]?.desc}`;
  const lastFlowId = nodeIdMap.get(lastKey);
  if (lastFlowId) {
    edges.set(`e${++edgeCounter}`, { from: lastFlowId, to: endId, kind: "main" });
  }

  return { nodes, edges, mainEndId: endId };
}

function inferKind(step: TraceStep): FlowNode["kind"] {
  const desc = step.desc.toLowerCase();
  if (desc.includes("if") || desc.includes("while") || desc.includes("for") || desc.includes("?") || desc.includes("condition")) return "decision";
  if (desc.includes("console.log") || desc.includes("print") || desc.includes("output")) return "io";
  if (desc.includes("return")) return "return";
  if (desc.includes("call") || desc.includes("function")) return "process";
  return "process";
}