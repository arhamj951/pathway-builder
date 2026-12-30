import type { Flow, Step } from './model';

export const GAP_X = 260;
export const GAP_Y = 140;

/** Links that don't loop back to a step already on the current route. */
function forwardLinks(flow: Flow) {
  const out = new Map<string, Flow['links']>(flow.steps.map((s) => [s.id, []]));
  for (const l of flow.links) if (out.has(l.source) && out.has(l.target)) out.get(l.source)!.push(l);
  const state = new Map<string, 'open' | 'done'>();
  const forward: Flow['links'] = [];
  const visit = (id: string) => {
    state.set(id, 'open');
    for (const l of out.get(id)!) {
      if (state.get(l.target) === 'open') continue;
      forward.push(l);
      if (!state.has(l.target)) visit(l.target);
    }
    state.set(id, 'done');
  };
  const order = [...flow.steps].sort((a, b) => Number(b.kind === 'start') - Number(a.kind === 'start'));
  for (const s of order) if (!state.has(s.id)) visit(s.id);
  return forward;
}

/** Tidy a flow top to bottom: each step sits below everything that leads to it, near the average of its parents. */
export function tidy(flow: Flow): Flow {
  const forward = forwardLinks(flow);
  const parents = new Map<string, string[]>(flow.steps.map((s) => [s.id, []]));
  for (const l of forward) parents.get(l.target)!.push(l.source);

  const depth = new Map<string, number>();
  const depthOf = (id: string): number => {
    if (!depth.has(id)) depth.set(id, Math.max(-1, ...parents.get(id)!.map(depthOf)) + 1);
    return depth.get(id)!;
  };
  const rows: Step[][] = [];
  for (const s of flow.steps) (rows[depthOf(s.id)] ??= []).push(s);

  const x = new Map<string, number>();
  for (const row of rows) {
    const wanted = row.map((s, i) => {
      const ps = parents.get(s.id)!;
      const middle = ps.length ? ps.reduce((n, p) => n + x.get(p)!, 0) / ps.length : i * GAP_X;
      return { s, middle, i };
    }).sort((a, b) => a.middle - b.middle || a.s.x - b.s.x || a.i - b.i);
    const centre = wanted.reduce((n, w) => n + w.middle, 0) / wanted.length;
    const placed: number[] = [];
    wanted.forEach((w, i) => placed.push(i ? Math.max(w.middle, placed[i - 1]! + GAP_X) : w.middle));
    const shift = centre - placed.reduce((a, b) => a + b, 0) / placed.length;
    wanted.forEach((w, i) => x.set(w.s.id, Math.round(placed[i]! + shift)));
  }
  return { ...flow, steps: flow.steps.map((s) => ({ ...s, x: x.get(s.id)!, y: depth.get(s.id)! * GAP_Y })) };
}

const hits = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) < 220 && Math.abs(a.y - b.y) < 80;

/** Removed steps are drawn beside whatever took their place, so the two never sit on top of each other. */
export function placeRemoved(present: Step[], removed: Step[]): Step[] {
  const taken: { x: number; y: number }[] = [...present];
  return removed.map((s) => {
    let spot = { x: s.x, y: s.y };
    for (let i = 1; taken.some((t) => hits(t, spot)); i++) spot = { x: s.x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * GAP_X, y: s.y };
    taken.push(spot);
    return { ...s, ...spot };
  });
}

/** A free spot below a step (or below everything), for a new step. */
export function freeSpot(flow: Flow, from?: Step): { x: number; y: number } {
  if (!from) return { x: flow.steps[0]?.x ?? 0, y: flow.steps.length ? Math.max(...flow.steps.map((s) => s.y)) + GAP_Y : 0 };
  return placeRemoved(flow.steps, [{ ...from, y: from.y + GAP_Y }])[0]!;
}
