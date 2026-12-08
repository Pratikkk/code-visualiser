// ---------------------------------------------------------------------------
// Visual state computation: badges, traversed edges per step.
// Optimized with incremental computation and memoization.
// ---------------------------------------------------------------------------

import type { FlowGraph, Step } from "@/lib/interpreter";

export interface VisualState {
  visitedEdges: Set<string>;
  nodeBadges: Map<string, { iteration?: number; condition?: boolean }>;
}

// Cache for computed visual states per step index
const visualStateCache = new Map<number, VisualState>();
let lastComputedStepIdx = -1;
let lastStepsHash = 0;

function hashSteps(steps: Step[]): number {
  let hash = 0;
  for (const step of steps) {
    hash = ((hash << 5) - hash) + step.id.length;
    hash |= 0;
  }
  return hash;
}

export function computeVisualState(flow: FlowGraph, stepIdx: number, steps: Step[]): VisualState {
  const stepsHash = hashSteps(steps);
  
  // Check if we can use cached result
  if (stepIdx <= lastComputedStepIdx && stepsHash === lastStepsHash) {
    const cached = visualStateCache.get(stepIdx);
    if (cached) return cached;
  }
  
  // If stepIdx increased, we can incrementally compute from last position
  let visitedEdges: Set<string>;
  let nodeBadges: Map<string, { iteration?: number; condition?: boolean }>;
  
  if (stepIdx > lastComputedStepIdx && stepsHash === lastStepsHash) {
    // Incremental: start from last computed state
    const lastState = visualStateCache.get(lastComputedStepIdx);
    if (lastState) {
      visitedEdges = new Set(lastState.visitedEdges);
      nodeBadges = new Map(lastState.nodeBadges);
    } else {
      visitedEdges = new Set();
      nodeBadges = new Map();
    }
    
    // Process only new steps
    for (let i = lastComputedStepIdx + 1; i <= stepIdx && i < steps.length; i++) {
      const step = steps[i];
      if (step.edgeId) visitedEdges.add(step.edgeId);
      if (step.nodeId && step.nodeId !== "__end__") {
        const existing = nodeBadges.get(step.nodeId) || {};
        if (step.kind === "decision") existing.condition = true;
        if (step.kind === "process" && step.desc.includes("++")) existing.iteration = (existing.iteration ?? 0) + 1;
        nodeBadges.set(step.nodeId, existing);
      }
    }
  } else {
    // Full recomputation needed
    visitedEdges = new Set();
    nodeBadges = new Map();
    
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
  }
  
  const result = { visitedEdges, nodeBadges };
  
  // Update cache
  visualStateCache.set(stepIdx, result);
  lastComputedStepIdx = stepIdx;
  lastStepsHash = stepsHash;
  
  // Limit cache size to prevent memory leaks
  if (visualStateCache.size > 100) {
    const keys = Array.from(visualStateCache.keys()).sort((a, b) => a - b);
    for (let i = 0; i < keys.length - 50; i++) {
      visualStateCache.delete(keys[i]);
    }
  }
  
  return result;
}

// Clear cache when steps change significantly
export function clearVisualStateCache(): void {
  visualStateCache.clear();
  lastComputedStepIdx = -1;
  lastStepsHash = 0;
}