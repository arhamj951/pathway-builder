export type Kind = 'start' | 'step' | 'decision' | 'end';
export interface Step { id: string; label: string; kind: Kind; x: number; y: number }
export interface Link { id: string; source: string; target: string; label?: string }
export interface Flow { steps: Step[]; links: Link[] }
export interface Version { number: number; savedAt: number; note: string; flow: Flow }

/** Same flow, same meaning: ids are stable across versions, so "the same step" is easy to find. */
export const linkKey = (l: Link) => `${l.source}->${l.target}`;
