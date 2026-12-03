"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { COL_W, FlowNode, Flowchart, ROW_H } from "@/lib/interpreter";

interface Geom {
  cx: number;
  cy: number;
  w: number;
  h: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
}

const MIN_ZOOM = 0.4; // 40%
const MAX_ZOOM = 2.5; // 250%
const ZOOM_STEP = 0.1; // 10% per button click / wheel tick

const SIZES: Record<string, { w: number; h: number }> = {
  start: { w: 150, h: 42 },
  end: { w: 150, h: 42 },
  process: { w: 200, h: 48 },
  io: { w: 200, h: 48 },
  decision: { w: 224, h: 78 },
  return: { w: 180, h: 44 },
  break: { w: 110, h: 36 },
  continue: { w: 110, h: 36 },
  join: { w: 16, h: 16 },
};

function wrapLabel(label: string, maxChars: number): string[] {
  if (!label) return [];
  const words = label.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > maxChars && cur) {
      lines.push(cur.trim());
      cur = w;
    } else {
      cur = (cur + " " + w).trim();
    }
    // hard break for very long tokens
    while (cur.length > maxChars + 6) {
      lines.push(cur.slice(0, maxChars));
      cur = cur.slice(maxChars);
    }
  }
  if (cur) lines.push(cur.trim());
  return lines.slice(0, 4);
}

function nodeFill(kind: string, active: boolean, visited: boolean): { fill: string; stroke: string; text: string } {
  if (active) {
    switch (kind) {
      case "decision":
        return { fill: "#fef3c7", stroke: "#d97706", text: "#92400e" };
      case "io":
        return { fill: "#d1fae5", stroke: "#059669", text: "#064e3b" };
      case "return":
        return { fill: "#ffe4e6", stroke: "#e11d48", text: "#881337" };
      case "break":
      case "continue":
        return { fill: "#ffedd5", stroke: "#ea580c", text: "#9a3412" };
      case "start":
      case "end":
        return { fill: "#334155", stroke: "#0f172a", text: "#ffffff" };
      default:
        return { fill: "#d1fae5", stroke: "#059669", text: "#064e3b" };
    }
  }
  if (visited) {
    switch (kind) {
      case "decision":
        return { fill: "#fffbeb", stroke: "#f59e0b", text: "#b45309" };
      case "io":
        return { fill: "#ecfdf5", stroke: "#10b981", text: "#047857" };
      case "return":
        return { fill: "#fff1f2", stroke: "#fb7185", text: "#9f1239" };
      case "start":
      case "end":
        return { fill: "#475569", stroke: "#1e293b", text: "#ffffff" };
      default:
        return { fill: "#f0fdf4", stroke: "#6ee7b7", text: "#065f46" };
    }
  }
  switch (kind) {
    case "decision":
      return { fill: "#fffbeb", stroke: "#d6d3d1", text: "#78716c" };
    case "io":
      return { fill: "#f7fee7", stroke: "#d6d3d1", text: "#78716c" };
    case "return":
      return { fill: "#fff1f2", stroke: "#d6d3d1", text: "#78716c" };
    case "break":
    case "continue":
      return { fill: "#fff7ed", stroke: "#d6d3d1", text: "#78716c" };
    case "start":
      return { fill: "#1e293b", stroke: "#0f172a", text: "#e2e8f0" };
    case "end":
      return { fill: "#475569", stroke: "#334155", text: "#e2e8f0" };
    default:
      return { fill: "#ffffff", stroke: "#d6d3d1", text: "#57534e" };
  }
}

export function edgeGeometry(edge: { kind: string }, from: Geom, to: Geom): { d: string; lp?: [number, number] } {
  const vertical = Math.abs(from.cx - to.cx) < 2;
  switch (edge.kind) {
    case "main": {
      if (vertical) {
        return { d: `M ${from.cx} ${from.bottom} L ${to.cx} ${to.top}`, lp: [from.cx + 8, from.bottom + 14] };
      }
      const midY = (from.bottom + to.top) / 2;
      return {
        d: `M ${from.cx} ${from.bottom} L ${from.cx} ${midY} L ${to.cx} ${midY} L ${to.cx} ${to.top}`,
        lp: [from.cx + 8, from.bottom + 12],
      };
    }
    case "false": {
      if (vertical) {
        return { d: `M ${from.cx} ${from.bottom} L ${to.cx} ${to.top}`, lp: [from.cx + 8, from.bottom + 14] };
      }
      return {
        d: `M ${from.right} ${from.cy} L ${to.cx} ${from.cy} L ${to.cx} ${to.top}`,
        lp: [from.right + 8, from.cy - 10],
      };
    }
    case "loop": {
      const ym = from.bottom + 22;
      const lx = to.cx - 118;
      return {
        d: `M ${from.cx} ${from.bottom} L ${from.cx} ${ym} L ${lx} ${ym} L ${lx} ${to.cy} L ${to.left} ${to.cy}`,
      };
    }
    case "break": {
      const ym = Math.min(from.bottom + 20, to.top - 12);
      return {
        d: `M ${from.cx} ${from.bottom} L ${from.cx} ${ym} L ${to.cx} ${ym} L ${to.cx} ${to.top}`,
      };
    }
    default:
      return { d: `M ${from.cx} ${from.bottom} L ${to.cx} ${to.top}` };
  }
}

interface Props {
  flow: Flowchart;
  activeNodeId: string | null;
  visitedIds: Set<string>;
  selectedNodeId: string | null;
  onSelect: (id: string) => void;
}

export function FlowChartCanvas({ flow, activeNodeId, visitedIds, selectedNodeId, onSelect }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Synchronous zoom ref: updated immediately inside zoomTo() so rapid wheel
  // events / quick button clicks compose correctly instead of reading stale
  // React state.
  const zoomRef = useRef(1);
  const [zoom, setZoom] = useState(1);

  // Drag pan state (kept in refs to avoid re-renders on every pointer move).
  const dragRef = useRef<{
    active: boolean;
    startScrollLeft: number;
    startScrollTop: number;
    startClientX: number;
    startClientY: number;
  }>({ active: false, startScrollLeft: 0, startScrollTop: 0, startClientX: 0, startClientY: 0 });

  const sectionMap = useMemo(() => {
    const m = new Map<string, { startY: number; label: string; kind: string }>();
    for (const s of flow.sections) m.set(s.id, s);
    return m;
  }, [flow]);

  const geomOf = useMemo(() => {
    const m = new Map<string, Geom>();
    for (const node of flow.nodes.values()) {
      const sec = sectionMap.get(node.section)!;
      const size = SIZES[node.kind] ?? SIZES.process;
      const cx = node.col * COL_W + COL_W / 2;
      const cy = sec.startY + node.row * ROW_H + ROW_H / 2;
      m.set(node.id, {
        cx,
        cy,
        w: size.w,
        h: size.h,
        top: cy - size.h / 2,
        bottom: cy + size.h / 2,
        left: cx - size.w / 2,
        right: cx + size.w / 2,
      });
    }
    return m;
  }, [flow, sectionMap]);

  const totalHeight = useMemo(() => {
    const last = flow.sections[flow.sections.length - 1];
    return last ? last.startY + last.height + 16 : 400;
  }, [flow]);
  const totalWidth = useMemo(() => Math.max(680, ...flow.sections.map((s) => s.cols * COL_W)), [flow]);

  const clampZoom = useCallback((v: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v)), []);

  /**
   * Set zoom level, keeping the canvas point under (clientX, clientY) fixed
     * when anchor coordinates are supplied (wheel zoom). When omitted (buttons),
     * the top-left of the viewport stays put.
   */
  const zoomTo = useCallback(
    (next: number, anchorClientX?: number, anchorClientY?: number) => {
      const newZoom = clampZoom(next);
      const el = containerRef.current;
      if (!el) {
        zoomRef.current = newZoom;
        setZoom(newZoom);
        return;
      }

      if (anchorClientX !== undefined && anchorClientY !== undefined) {
        const rect = el.getBoundingClientRect();
        // Cursor position relative to the container's top-left (unscaled CSS px).
        const cx = anchorClientX - rect.left + el.scrollLeft;
        const cy = anchorClientY - rect.top + el.scrollTop;
        // Canvas coordinate currently under the cursor.
        const canvasX = cx / zoomRef.current;
        const canvasY = cy / zoomRef.current;
        // After re-scaling, scroll so that same canvas point stays under cursor.
        el.scrollLeft = canvasX * newZoom - cx;
        el.scrollTop = canvasY * newZoom - cy;
      }

      // Update ref synchronously first, then state (triggers re-render / wrapper resize).
      zoomRef.current = newZoom;
      setZoom(newZoom);
    },
    [clampZoom],
  );

  const zoomIn = useCallback(() => zoomTo(zoomRef.current + ZOOM_STEP), [zoomTo]);
  const zoomOut = useCallback(() => zoomTo(zoomRef.current - ZOOM_STEP), [zoomTo]);
  const resetZoom = useCallback(() => zoomTo(1), [zoomTo]);

  // Ctrl/Cmd + wheel zooms anchored at the cursor. Non-passive so we can
  // preventDefault and stop the page from scrolling.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: Event) => {
      const ev = e as WheelEvent;
      if (!(ev.ctrlKey || ev.metaKey)) return;
      // Only treat discrete ticks as zoom steps to avoid over-zooming.
      if (Math.abs(ev.deltaY) < 1) return;
      ev.preventDefault();
      const factor = ev.deltaY > 0 ? 1 - ZOOM_STEP : 1 + ZOOM_STEP;
      zoomTo(zoomRef.current * factor, ev.clientX, ev.clientY);
    };
    el.addEventListener("wheel", onWheel as EventListener, { passive: false });
    return () => el.removeEventListener("wheel", onWheel as EventListener);
  }, [zoomTo]);

  // Mouse drag pans the canvas. Pointer down on clickable flowchart node
  // buttons (role="button") is ignored so clicks are never stolen.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      // Don't start a drag pan from a clickable node/button.
      if ((e.target as Element)?.closest?.("[role='button'], a, button, input")) return;
      const c = el;
      dragRef.current = {
        active: true,
        startScrollLeft: c.scrollLeft,
        startScrollTop: c.scrollTop,
        startClientX: e.clientX,
        startClientY: e.clientY,
      };
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        // capture may fail; drag still works via move/up listeners on window
      }
      c.classList.add("fc-dragging");
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragRef.current.active) return;
      e.preventDefault(); // suppress native scroll / selection while panning
      const c = el;
      const dx = dragRef.current.startClientX - e.clientX;
      const dy = dragRef.current.startClientY - e.clientY;
      c.scrollLeft = dragRef.current.startScrollLeft + dx;
      c.scrollTop = dragRef.current.startScrollTop + dy;
    };

    const onPointerUp = () => {
      if (dragRef.current.active) {
        dragRef.current.active = false;
        el.classList.remove("fc-dragging");
      }
    };

    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerup", onPointerUp);
    el.addEventListener("pointercancel", onPointerUp);
    return () => {
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("pointercancel", onPointerUp);
    };
  }, []);

  // Auto-scroll the container so the active node is centered, accounting for
  // the current zoom level (scroll is in scaled/wrapper coordinate space).
  useEffect(() => {
    if (!activeNodeId) return;
    const node = flow.nodes.get(activeNodeId);
    if (!node) return;
    const g = geomOf.get(activeNodeId);
    const el = containerRef.current;
    if (!g || !el) return;
    const z = zoomRef.current;
    const targetTop = Math.max(0, g.cy * z - el.clientHeight / 2);
    const targetLeft = Math.max(0, g.cx * z - el.clientWidth / 2);
    el.scrollTo({ top: targetTop, left: targetLeft, behavior: "smooth" });
  }, [activeNodeId, flow, geomOf]);

  const pct = Math.round(zoomRef.current * 100);

  return (
    <div
      ref={containerRef}
      className="w-full h-full overflow-auto fc-scroll"
      role="region"
      aria-label="Execution flowchart"
      style={{ touchAction: "none" }}
    >
      <div
        ref={wrapperRef}
        className="relative"
        style={{
          width: totalWidth * zoomRef.current,
          height: totalHeight * zoomRef.current,
        }}
      >
        <svg
          width={totalWidth}
          height={totalHeight}
          className="block"
          style={{
            transform: `scale(${zoomRef.current})`,
            transformOrigin: "0 0",
          }}
        >
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#a8a29e" />
            </marker>
            <marker id="arrow-loop" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#f59e0b" />
            </marker>
            <marker id="arrow-break" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#fb7185" />
            </marker>
            <marker id="arrow-active" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#059669" />
            </marker>
          </defs>

          {/* section titles */}
          {flow.sections.map((sec) => (
            <g key={`title-${sec.id}`}>
              <text
                x={8}
                y={sec.startY - 10}
                className="fill-zinc-400 font-semibold"
                fontSize={11}
                style={{ letterSpacing: "0.08em", textTransform: "uppercase" }}
              >
                {sec.kind === "main" ? "main program" : `function ${sec.label}`}
              </text>
              <line x1={8} y1={sec.startY - 4} x2={totalWidth - 8} y2={sec.startY - 4} stroke="#e7e5e4" strokeDasharray="4 4" />
            </g>
          ))}

          {/* edges */}
          {flow.edges.map((edge) => {
            const from = geomOf.get(edge.from);
            const to = geomOf.get(edge.to);
            if (!from || !to) return null;
            const { d, lp } = edgeGeometry(edge, from, to);
            const isActive =
              (activeNodeId != null && (edge.from === activeNodeId || edge.to === activeNodeId)) ?? false;
            const stroke =
              edge.kind === "loop" ? "#f59e0b" : edge.kind === "break" ? "#fb7185" : isActive ? "#059669" : "#a8a29e";
            const marker = edge.kind === "loop" ? "url(#arrow-loop)" : edge.kind === "break" ? "url(#arrow-break)" : isActive ? "url(#arrow-active)" : "url(#arrow)";
            const dash = edge.kind === "loop" || edge.kind === "break" ? "6 4" : undefined;
            return (
              <g key={edge.id}>
                <path d={d} fill="none" stroke={stroke} strokeWidth={isActive ? 2.4 : 1.6} markerEnd={marker} strokeDasharray={dash} />
                {edge.label && lp && (
                  <text x={lp[0]} y={lp[1]} fontSize={11} fontWeight={700} className={edge.label === "true" ? "fill-emerald-600" : "fill-rose-500"}>
                    {edge.label === "true" ? "T" : "F"}
                  </text>
                )}
              </g>
            );
          })}

          {/* nodes */}
          {[...flow.nodes.values()].map((node) => {
            const g = geomOf.get(node.id)!;
            const active = node.id === activeNodeId;
            const visited = visitedIds.has(node.id) && !active;
            const selected = node.id === selectedNodeId;
            const c = nodeFill(node.kind, active, visited);
            const lines = wrapLabel(node.label, node.kind === "decision" ? 17 : 22);
            const lineH = 15;
            const textY = g.cy - ((lines.length - 1) * lineH) / 2 + 4;
            const common = {
              id: `fc-node-${node.id}`,
              onClick: () => onSelect(node.id),
              className: `cursor-pointer transition-all duration-200 ${active ? "fc-active" : ""}`,
              style: active ? { filter: "drop-shadow(0 0 6px rgba(5,150,105,0.55))" } : undefined,
            };

            let shape: React.ReactNode;
            if (node.kind === "decision") {
              const pts = `${g.cx},${g.top} ${g.right},${g.cy} ${g.cx},${g.bottom} ${g.left},${g.cy}`;
              shape = <polygon points={pts} fill={c.fill} stroke={c.stroke} strokeWidth={active || selected ? 2.5 : 1.5} />;
            } else if (node.kind === "io") {
              const sk = 14;
              const pts = `${g.left + sk},${g.top} ${g.right},${g.top} ${g.right - sk},${g.bottom} ${g.left},${g.bottom}`;
              shape = <polygon points={pts} fill={c.fill} stroke={c.stroke} strokeWidth={active || selected ? 2.5 : 1.5} />;
            } else if (node.kind === "join") {
              shape = <circle cx={g.cx} cy={g.cy} r={8} fill={c.fill} stroke={c.stroke} strokeWidth={1.5} />;
            } else if (node.kind === "start" || node.kind === "end") {
              shape = (
                <rect
                  x={g.left}
                  y={g.top}
                  width={g.w}
                  height={g.h}
                  rx={21}
                  fill={c.fill}
                  stroke={c.stroke}
                  strokeWidth={active || selected ? 2.5 : 1.5}
                />
              );
            } else {
              shape = (
                <rect
                  x={g.left}
                  y={g.top}
                  width={g.w}
                  height={g.h}
                  rx={node.kind === "break" || node.kind === "continue" ? 10 : 8}
                  fill={c.fill}
                  stroke={c.stroke}
                  strokeWidth={active || selected ? 2.5 : 1.5}
                />
              );
            }

            return (
              <g key={node.id} {...common} role="button" aria-label={node.label || node.kind}>
                {shape}
                {lines.map((ln, i) => (
                  <text
                    key={i}
                    x={g.cx}
                    y={textY + i * lineH}
                    textAnchor="middle"
                    fontSize={node.kind === "break" || node.kind === "continue" ? 11 : 12.5}
                    fontWeight={active ? 700 : 500}
                    className="pointer-events-none select-none"
                    fill={c.text}
                    fontFamily="var(--font-geist-mono), ui-monospace, monospace"
                  >
                    {ln}
                  </text>
                ))}
              </g>
            );
          })}
        </svg>

        {/* zoom controls (bottom-right) */}
        <div className="absolute bottom-3 right-3 flex items-center gap-1 bg-white/90 border border-zinc-200 rounded-lg p-1 shadow-sm backdrop-blur-sm">
          <button
            type="button"
            onClick={zoomOut}
            aria-label="Zoom out"
            title="Zoom out"
            className="flex h-8 w-8 items-center justify-center rounded border border-zinc-300 bg-white text-zinc-700 text-sm font-semibold hover:bg-zinc-100 active:scale-95 transition"
          >
            −
          </button>
          <button
            type="button"
            onClick={resetZoom}
            aria-label="Reset zoom to 100%"
            title="Reset zoom to 100%"
            className="flex h-8 w-8 items-center justify-center rounded border border-zinc-300 bg-white text-zinc-500 text-xs font-semibold hover:bg-zinc-100 active:scale-95 transition"
          >
            {pct}%
          </button>
          <button
            type="button"
            onClick={zoomIn}
            aria-label="Zoom in"
            title="Zoom in"
            className="flex h-8 w-8 items-center justify-center rounded border border-zinc-300 bg-white text-zinc-700 text-sm font-semibold hover:bg-zinc-100 active:scale-95 transition"
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}

export type { FlowNode };
