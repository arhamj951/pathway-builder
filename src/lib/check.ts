import type { Flow } from './model';

export interface Issue { step?: string; text: string }

function reach(from: string[], next: Map<string, string[]>) {
  const seen = new Set(from);
  const queue = [...from];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    for (const n of next.get(id) ?? []) if (!seen.has(n)) { seen.add(n); queue.push(n); }
  }
  return seen;
}

/** Problems someone following the flow would run into, in plain words. */
export function check(flow: Flow): Issue[] {
  if (!flow.steps.length) return [];
  const issues: Issue[] = [];
  const out = new Map<string, string[]>(), back = new Map<string, string[]>();
  for (const l of flow.links) {
    out.set(l.source, [...(out.get(l.source) ?? []), l.target]);
    back.set(l.target, [...(back.get(l.target) ?? []), l.source]);
  }
  const starts = flow.steps.filter((s) => s.kind === 'start').map((s) => s.id);
  if (!starts.length) issues.push({ text: 'There is no start, so nobody knows where to begin.' });
  if (starts.length > 1) issues.push({ step: starts[1], text: 'There is more than one start.' });
  const reachable = reach(starts, out);
  const finishes = reach(flow.steps.filter((s) => s.kind === 'end').map((s) => s.id), back);

  for (const s of flow.steps) {
    const name = `"${s.label.trim() || 'Untitled step'}"`;
    const links = flow.links.filter((l) => l.source === s.id);
    if (!s.label.trim()) issues.push({ step: s.id, text: 'A step has no text.' });
    if (starts.length && !reachable.has(s.id)) { issues.push({ step: s.id, text: `Nothing leads to ${name}.` }); continue; }
    if (s.kind !== 'end' && !links.length) { issues.push({ step: s.id, text: `${name} is a dead end.` }); continue; }
    if (s.kind === 'decision') {
      const labels = links.map((l) => (l.label ?? '').trim().toLowerCase());
      if (links.length < 2) issues.push({ step: s.id, text: `The question ${name} has only one answer.` });
      else if (labels.some((l) => !l)) issues.push({ step: s.id, text: `The question ${name} has an answer without a label.` });
      else if (new Set(labels).size < labels.length) issues.push({ step: s.id, text: `The question ${name} has two answers with the same label.` });
    }
    if (s.kind !== 'end' && !finishes.has(s.id)) issues.push({ step: s.id, text: `There is no way to finish from ${name}.` });
  }
  return issues;
}
