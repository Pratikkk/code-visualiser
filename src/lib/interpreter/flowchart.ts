// ---------------------------------------------------------------------------
// Flowchart builder from trace steps.
// ---------------------------------------------------------------------------

import type { TraceStep } from "./tracer";

export const COL_W = 240;
export const ROW_H = 100;

export interface FlowNode {
  kind: "start" | "process" | "decision" | "io" | "return" | "end" | "break" | "continue" | "join";
  label: string;
  line: number;
  col: number;
  row: number;
  section: string;
}

export interface FlowEdge {
  id: string;
  from: string;
  to: string;
  kind: "main" | "loop" | "call" | "return" | "true" | "false" | "break";
  label?: string;
}

export interface FlowSection {
  id: string;
  label: string;
  kind: "main" | "function";
  startY: number;
  height: number;
  cols: number;
}

export interface FlowGraph {
  nodes: Map<string, FlowNode>;
  edges: Map<string, FlowEdge>;
  mainEndId: string | undefined;
  sections: FlowSection[];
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
  id: number;
  fn: string;
  args: string;
  parentId: number | null;
  children: CallNode[];
  ret: string | null;
  enterStep: number;
  exitStep: number | null;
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
    const edgeId = `e${++edgeCounter}`;
    edges.set(edgeId, { id: edgeId, from: startId, to: nodeIdMap.get(firstKey)!, kind: "main" });
  }

  let prevFlowId = nodeIdMap.get(firstKey);
  for (let i = 1; i < steps.length; i++) {
    const key = `${steps[i].line}:${steps[i].desc}`;
    const currFlowId = nodeIdMap.get(key);
    if (prevFlowId && currFlowId && prevFlowId !== currFlowId) {
      const edgeId = `e${++edgeCounter}`;
      edges.set(edgeId, { id: edgeId, from: prevFlowId, to: currFlowId, kind: "main" });
    }
    prevFlowId = currFlowId;
  }

  const lastKey = `${steps[steps.length - 1]?.line}:${steps[steps.length - 1]?.desc}`;
  const lastFlowId = nodeIdMap.get(lastKey);
  if (lastFlowId) {
    const edgeId = `e${++edgeCounter}`;
    edges.set(edgeId, { id: edgeId, from: lastFlowId, to: endId, kind: "main" });
  }

  // Build sections from nodes
  const sectionIds: string[] = [];
  for (const node of nodes.values()) {
    if (!sectionIds.includes(node.section)) sectionIds.push(node.section);
  }
  const sections: FlowSection[] = [];
  let y = 0;
  let width = 0;
  for (const secId of sectionIds) {
    const secNodes = [...nodes.values()].filter((n) => n.section === secId);
    const maxRow = Math.max(...secNodes.map((n) => n.row));
    const maxCol = Math.max(...secNodes.map((n) => n.col));
    const isMain = secId === "main";
    const label = isMain ? "main program" : secId.replace(/^fn:/, "");
    const titleH = 34;
    const startY = y + titleH;
    const height = (maxRow + 1) * ROW_H + 28;
    sections.push({ id: secId, label, kind: isMain ? "main" : "function", startY, height, cols: maxCol + 1 });
    y = startY + height + 40;
    width = Math.max(width, (maxCol + 1) * COL_W);
  }

  return { nodes, edges, mainEndId: endId, sections };
}

function inferKind(step: TraceStep): FlowNode["kind"] {
  const desc = step.desc.toLowerCase();
  if (desc.includes("if") || desc.includes("while") || desc.includes("for") || desc.includes("?") || desc.includes("condition")) return "decision";
  if (desc.includes("console.log") || desc.includes("print") || desc.includes("output")) return "io";
  if (desc.includes("return")) return "return";
  if (desc.includes("call") || desc.includes("function")) return "process";
  return "process";
}