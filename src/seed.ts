import type { Flow, Version } from './lib/model';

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
