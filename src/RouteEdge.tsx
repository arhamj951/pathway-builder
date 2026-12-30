import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { BaseEdge, useInternalNodes, useNodes, type EdgeProps } from '@xyflow/react';
import { route, toPath, type Box } from './lib/route';

const Boxes = createContext<Box[]>([]);

/** Shares the size and place of every step with the connections, so they can go around them. */
export function StepBoxes({ children }: { children: ReactNode }) {
  const text = JSON.stringify(useInternalNodes(useNodes().map((n) => n.id)).map((n) => ({ x: n.internals.positionAbsolute.x, y: n.internals.positionAbsolute.y, w: n.measured.width ?? 210, h: n.measured.height ?? 48 })));
  const boxes = useMemo<Box[]>(() => JSON.parse(text), [text]);
  return <Boxes.Provider value={boxes}>{children}</Boxes.Provider>;
}

export function RouteEdge({ id, sourceX, sourceY, targetX, targetY, label, markerEnd, labelBgPadding, labelBgBorderRadius }: EdgeProps) {
  const boxes = useContext(Boxes);
  const r = useMemo(() => route({ x: sourceX, y: sourceY }, { x: targetX, y: targetY }, boxes), [sourceX, sourceY, targetX, targetY, boxes]);
  return <BaseEdge id={id} path={toPath(r.points)} labelX={r.label.x} labelY={r.label.y} label={label} markerEnd={markerEnd} labelBgPadding={labelBgPadding} labelBgBorderRadius={labelBgBorderRadius} />;
}
