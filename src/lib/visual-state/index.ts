// ---------------------------------------------------------------------------
// Visual state computation: badges, traversed edges per step.
// ---------------------------------------------------------------------------

import type { FlowGraph, Step } from "@/lib/interpreter";

export interface VisualState {
  visitedEdges: Set<string>;
  nodeBadges: Map<string, { iteration?: number; condition?: boolean }>;
}

export function computeVisualState(flow: FlowGraph, stepIdx: number, steps: Step[]): VisualState {
  const visitedEdges = new Set<string>();
  const nodeBadges = new Map<string, { iteration?: number; condition?: boolean }>();

  for (let i = 0; i <= stepIdx && i < steps.length; i++) {
    const step = steps[i];
    if (step.edgeId) visitedEdges.add(step.edgeId);
    if (step.nodeId && step.nodeId !== "__end__") {
      const existing = nodeBadges.get(step.nodeId) || {};
      if (step.kind === "decision") existing.condition = true;
      if (step.kind === "process" && step.desc.includes("++")) existing.iteration = (existing.iteration ?? 0) + 1;
      nodeBadges.set(step.nodeId, existing);
    }
  }

  return { visitedEdges, nodeBadges };
}