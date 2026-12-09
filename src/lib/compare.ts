import type { Flow, Link, Step } from './model';

export type StepField = 'label' | 'kind';
export type StepChange =
  | { type: 'step'; status: 'added'; id: string; after: Step }
  | { type: 'step'; status: 'removed'; id: string; before: Step }
  | { type: 'step'; status: 'edited'; id: string; before: Step; after: Step; fields: StepField[] };
export type LinkChange =
  | { type: 'link'; status: 'added'; id: string; after: Link }
  | { type: 'link'; status: 'removed'; id: string; before: Link }
  | { type: 'link'; status: 'edited'; id: string; before: Link; after: Link };
export type Change = StepChange | LinkChange;

export interface Comparison {
  changes: Change[];
  /** Steps that only moved on the canvas. Shown, but not a change to the flow's meaning. */
  moved: string[];
}

const byId = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));

/**
 * Compare two versions of a flow. Steps and links are matched by stable id, so renaming a step is an
 * edit (not a delete plus an add), and dragging a step around is not a change at all.
 */
export function compare(before: Flow, after: Flow): Comparison {
  const changes: Change[] = [];
  const moved: string[] = [];
  const a = byId(before.steps), b = byId(after.steps);
  for (const s of after.steps) {
    const old = a.get(s.id);
    if (!old) { changes.push({ type: 'step', status: 'added', id: s.id, after: s }); continue; }
    const fields = (['label', 'kind'] as StepField[]).filter((f) => old[f] !== s[f]);
    if (fields.length) changes.push({ type: 'step', status: 'edited', id: s.id, before: old, after: s, fields });
    else if (old.x !== s.x || old.y !== s.y) moved.push(s.id);
  }
  for (const s of before.steps) if (!b.has(s.id)) changes.push({ type: 'step', status: 'removed', id: s.id, before: s });

  const la = byId(before.links), lb = byId(after.links);
  for (const l of after.links) {
    const old = la.get(l.id);
    if (!old) changes.push({ type: 'link', status: 'added', id: l.id, after: l });
    else if ((old.label ?? '') !== (l.label ?? '') || old.source !== l.source || old.target !== l.target) changes.push({ type: 'link', status: 'edited', id: l.id, before: old, after: l });
  }
  for (const l of before.links) if (!lb.has(l.id)) changes.push({ type: 'link', status: 'removed', id: l.id, before: l });
  return { changes, moved };
}

export const changeKey = (c: Change) => `${c.type}:${c.id}`;

export interface BuildResult { flow: Flow; skipped: { key: string; reason: string }[] }

/**
 * Compare and build: start from the older version and apply only the accepted changes.
 * Links whose ends don't exist in the result are left out, with a reason, instead of producing a broken flow.
 */
export function build(before: Flow, after: Flow, accepted: Set<string>): BuildResult {
  const { changes } = compare(before, after);
  const steps = new Map(before.steps.map((s) => [s.id, { ...s }]));
  const links = new Map(before.links.map((l) => [l.id, { ...l }]));
  const skipped: BuildResult['skipped'] = [];
  const afterSteps = byId(after.steps);

  for (const c of changes) {
    if (c.type !== 'step' || !accepted.has(changeKey(c))) continue;
    if (c.status === 'added') steps.set(c.id, { ...c.after });
    else if (c.status === 'removed') steps.delete(c.id);
    else steps.set(c.id, { ...steps.get(c.id)!, label: c.after.label, kind: c.after.kind });
  }
  // Steps that only moved take the newer position, since layout carries no meaning.
  for (const [id, s] of steps) { const n = afterSteps.get(id); if (n) steps.set(id, { ...s, x: n.x, y: n.y }); }

  for (const c of changes) {
    if (c.type !== 'link' || !accepted.has(changeKey(c))) continue;
    if (c.status === 'removed') links.delete(c.id);
    else links.set(c.id, { ...c.after });
  }
  for (const [id, l] of links) {
    if (!steps.has(l.source) || !steps.has(l.target)) {
      links.delete(id);
      skipped.push({ key: `link:${id}`, reason: 'one of its steps is not in the new version' });
    }
  }
  return { flow: { steps: [...steps.values()], links: [...links.values()] }, skipped };
}

/** Plain-language summary of a change, for the change list. */
export function describe(c: Change, names: (id: string) => string): string {
  if (c.type === 'step') {
    if (c.status === 'added') return `Added step "${c.after.label}"`;
    if (c.status === 'removed') return `Removed step "${c.before.label}"`;
    const parts = c.fields.map((f) => (f === 'label' ? `renamed "${c.before.label}" to "${c.after.label}"` : `changed "${c.after.label}" from ${c.before.kind} to ${c.after.kind}`));
    return parts.join('; ').replace(/^./, (m) => m.toUpperCase());
  }
  const l = c.status === 'removed' ? c.before : c.after;
  const path = `${names(l.source)} → ${names(l.target)}`;
  if (c.status === 'added') return `Connected ${path}${l.label ? ` ("${l.label}")` : ''}`;
  if (c.status === 'removed') return `Disconnected ${path}`;
  return `Changed the connection ${path}${c.after.label !== c.before.label ? ` label to "${c.after.label ?? ''}"` : ''}`;
}
