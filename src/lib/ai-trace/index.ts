// ---------------------------------------------------------------------------
// AI trace → internal CompileResult adapter.
// ---------------------------------------------------------------------------

import type { CompileResult, Step, FlowGraph, FlowNode, FlowEdge } from "@/lib/interpreter";

export interface AiTrace {
  nodes: AiNode[];
  edges: AiEdge[];
  steps: AiStep[];
}

export interface AiNode {
  id: string;
  kind: FlowNode["kind"];
  label: string;
  line: number;
  col: number;
  row: number;
  section: string;
}

export interface AiEdge {
  id: string;
  from: string;
  to: string;
  kind: FlowEdge["kind"];
  label?: string;
}

export interface AiStep {
  nodeId: string;
  desc: string;
  line: number;
  vars: { name: string; value: string; scope: string }[];
  output?: string;
}

export function aiTraceToResult(trace: AiTrace): CompileResult {
  const nodes = new Map<string, FlowNode>();
  for (const n of trace.nodes) {
    nodes.set(n.id, { kind: n.kind, label: n.label, line: n.line, col: n.col, row: n.row, section: n.section });
  }

  const edges = new Map<string, FlowEdge>();
  for (const e of trace.edges) {
    edges.set(e.id, { from: e.from, to: e.to, kind: e.kind, label: e.label });
  }

  const steps: Step[] = trace.steps.map(s => ({
    id: s.nodeId,
    nodeId: s.nodeId,
    desc: s.desc,
    line: s.line,
    vars: s.vars,
    output: s.output,
    edgeId: undefined,
  }));

  const flow: FlowGraph = { nodes, edges, mainEndId: findEndNode(nodes) };

  return { steps, flow, parseError: null };
}

function findEndNode(nodes: Map<string, FlowNode>): string | undefined {
  for (const [id, node] of nodes) {
    if (node.kind === "end") return id;
  }
  return undefined;
}