import type { Flow, Link, Step } from './model';

/** A walk through the flow: the step it starts on, then the connections taken. */
export interface Walk { start: string; taken: string[] }

export const begin = (flow: Flow): Walk | null => {
  const s = flow.steps.find((x) => x.kind === 'start') ?? flow.steps[0];
  return s ? { start: s.id, taken: [] } : null;
};

/** Where the walk is now, and where it has been. Stops at the first connection that no longer exists. */
export function follow(flow: Flow, walk: Walk) {
  const steps = new Map(flow.steps.map((s) => [s.id, s]));
  const links = new Map(flow.links.map((l) => [l.id, l]));
  const route: { step: Step; answer?: string }[] = [];
  let at = steps.get(walk.start);
  const used: Link[] = [];
  for (const id of walk.taken) {
    const l = links.get(id);
    if (!at || !l || l.source !== at.id) break;
    route.push({ step: at, answer: l.label });
    used.push(l);
    at = steps.get(l.target);
  }
  return { at, route, used, choices: at ? flow.links.filter((l) => l.source === at!.id) : [] };
}
