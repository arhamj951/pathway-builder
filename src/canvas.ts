import { MarkerType, type Edge } from '@xyflow/react';
import type { Flow } from './lib/model';
import type { StepData, StepNodeType } from './StepNode';
import { RouteEdge } from './RouteEdge';
import { StepNode } from './StepNode';

const nodeTypes = { step: StepNode };
const edgeTypes = { route: RouteEdge };
export const edgeBase = { type: 'route', markerEnd: { type: MarkerType.ArrowClosed }, labelBgPadding: [6, 4] as [number, number], labelBgBorderRadius: 5 } as const;

/** `x` is a step's centre, so a column of steps lines up whatever their widths. */
export const canvasProps = {
  nodeTypes, edgeTypes, nodeOrigin: [0.5, 0] as [number, number], fitView: true, fitViewOptions: { padding: '6%' as const, maxZoom: 1.1 }, minZoom: 0.2, zoomOnDoubleClick: false,
};

export const toNodes = (f: Flow, extra?: (id: string) => Partial<StepData>): StepNodeType[] =>
  f.steps.map((s) => ({ id: s.id, type: 'step', position: { x: s.x, y: s.y }, data: { label: s.label, kind: s.kind, ...extra?.(s.id) } }));
export const toEdges = (f: Flow, className?: (id: string) => string): Edge[] =>
  f.links.map((l) => ({ ...edgeBase, id: l.id, source: l.source, target: l.target, label: l.label, className: className?.(l.id) }));
export const toFlow = (nodes: StepNodeType[], edges: Edge[]): Flow => ({
  steps: nodes.map((n) => ({ id: n.id, label: n.data.label, kind: n.data.kind, x: Math.round(n.position.x), y: Math.round(n.position.y) })),
  links: edges.map((e) => ({ id: e.id, source: e.source, target: e.target, ...(e.label ? { label: String(e.label) } : {}) })),
});
