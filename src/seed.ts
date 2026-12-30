import { tidy } from './lib/layout';
import type { Flow, Kind, Version } from './lib/model';

const v1: Flow = {
  steps: [
    { id: 'start', label: 'Customer contacts support', kind: 'start', x: 260, y: 0 },
    { id: 'billing', label: 'Is it about billing?', kind: 'decision', x: 260, y: 110 },
    { id: 'toBilling', label: 'Send to the billing team', kind: 'step', x: 40, y: 230 },
    { id: 'articles', label: 'Suggest help articles', kind: 'step', x: 480, y: 230 },
    { id: 'solved', label: 'Did that solve it?', kind: 'decision', x: 480, y: 350 },
    { id: 'ticket', label: 'Open a ticket', kind: 'step', x: 480, y: 470 },
    { id: 'done', label: 'Resolved', kind: 'end', x: 260, y: 590 },
  ],
  links: [
    { id: 'l1', source: 'start', target: 'billing' },
    { id: 'l2', source: 'billing', target: 'toBilling', label: 'Yes' },
    { id: 'l3', source: 'billing', target: 'articles', label: 'No' },
    { id: 'l4', source: 'articles', target: 'solved' },
    { id: 'l5', source: 'solved', target: 'done', label: 'Yes' },
    { id: 'l6', source: 'solved', target: 'ticket', label: 'No' },
    { id: 'l7', source: 'ticket', target: 'done' },
    { id: 'l8', source: 'toBilling', target: 'done' },
  ],
};

/** v2: rename, a new urgent path, a removed step, and a step that was only moved. */
const v2: Flow = {
  steps: [
    ...v1.steps.filter((s) => s.id !== 'articles').map((s) =>
      s.id === 'ticket' ? { ...s, label: 'Open a ticket and reply within 4 hours' } : s.id === 'toBilling' ? { ...s, x: 20, y: 250 } : s),
    { id: 'urgent', label: 'Is the service down?', kind: 'decision', x: 480, y: 230 },
    { id: 'page', label: 'Page the on-call engineer', kind: 'step', x: 720, y: 350 },
  ],
  links: [
    ...v1.links.filter((l) => !['l3', 'l4'].includes(l.id)),
    { id: 'l9', source: 'billing', target: 'urgent', label: 'No' },
    { id: 'l10', source: 'urgent', target: 'solved', label: 'No' },
    { id: 'l11', source: 'urgent', target: 'page', label: 'Yes' },
    { id: 'l12', source: 'page', target: 'done' },
  ],
};

export const seedVersions = (now: number): Version[] => [
  { number: 1, savedAt: now - 9 * 86_400_000, note: 'First version', flow: v1 },
  { number: 2, savedAt: now - 2 * 86_400_000, note: 'Urgent outages skip the help articles', flow: v2 },
];

type Row = [id: string, kind: Kind, label: string, ...to: (string | [string, string])[]];
const flow = (rows: Row[]): Flow => tidy({
  steps: rows.map(([id, kind, label]) => ({ id, kind, label, x: 0, y: 0 })),
  links: rows.flatMap(([id, , , ...to]) => to.map((t) => (typeof t === 'string' ? { id: `${id}-${t}`, source: id, target: t } : { id: `${id}-${t[0]}`, source: id, target: t[0], label: t[1] }))),
});

export const TEMPLATES: { name: string; about: string; flow: Flow }[] = [
  { name: 'Blank flow', about: 'A start and an end', flow: flow([['start', 'start', 'Start', 'end'], ['end', 'end', 'Done']]) },
  { name: 'Bug triage', about: 'From report to fix', flow: flow([
    ['start', 'start', 'A bug is reported', 'repro'],
    ['repro', 'decision', 'Can we reproduce it?', ['blocks', 'Yes'], ['ask', 'No']],
    ['ask', 'step', 'Ask the reporter for steps', 'repro'],
    ['blocks', 'decision', 'Does it block people?', ['hotfix', 'Yes'], ['queue', 'No']],
    ['hotfix', 'step', 'Fix it now and add a test', 'review'],
    ['queue', 'step', 'Add it to the next sprint', 'review'],
    ['review', 'step', 'Review and release', 'end'],
    ['end', 'end', 'Tell the reporter'],
  ]) },
  { name: 'Release checklist', about: 'Ship or roll back', flow: flow([
    ['start', 'start', 'Release branch is ready', 'tests'],
    ['tests', 'decision', 'Do all tests pass?', ['deploy', 'Yes'], ['fix', 'No']],
    ['fix', 'step', 'Fix the failing tests', 'tests'],
    ['deploy', 'step', 'Deploy to a few users', 'errors'],
    ['errors', 'decision', 'Are errors going up?', ['back', 'Yes'], ['all', 'No']],
    ['back', 'step', 'Roll back and investigate', 'stopped'],
    ['all', 'step', 'Deploy to everyone', 'done'],
    ['stopped', 'end', 'Release stopped'],
    ['done', 'end', 'Released'],
  ]) },
];
