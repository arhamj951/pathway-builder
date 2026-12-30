import type { Flow, Kind, Link, Step } from './model';
import { route, toPath } from './route';

export interface Shared { name: string; flow: Flow }
const KINDS: Kind[] = ['start', 'step', 'decision', 'end'];
const MAX_STEPS = 500;
const MAX_CHARS = 400_000;

/** Read a flow from untrusted input (a file or a link). Throws with a message a person can act on. */
export function parse(input: unknown): Shared {
  const o = input as { name?: unknown; flow?: { steps?: unknown; links?: unknown } } | null;
  const raw = o?.flow;
  if (!raw || !Array.isArray(raw.steps) || !Array.isArray(raw.links)) throw new Error("This doesn't look like a Pathway Builder file.");
  if (raw.steps.length > MAX_STEPS || raw.links.length > MAX_STEPS * 4) throw new Error(`This flow is too big. The limit is ${MAX_STEPS} steps.`);
  const seen = new Set<string>();
  const steps = raw.steps.map((s: Partial<Step>): Step => {
    if (!s || typeof s.id !== 'string' || !s.id || seen.has(s.id) || !KINDS.includes(s.kind as Kind) || !Number.isFinite(s.x) || !Number.isFinite(s.y)) throw new Error('One of the steps in this file is damaged.');
    seen.add(s.id);
    return { id: s.id, label: String(s.label ?? '').slice(0, 200), kind: s.kind!, x: s.x!, y: s.y! };
  });
  const linkIds = new Set<string>();
  const links = raw.links.map((l: Partial<Link>): Link => {
    if (!l || typeof l.id !== 'string' || linkIds.has(l.id) || !seen.has(l.source!) || !seen.has(l.target!)) throw new Error('One of the connections in this file is damaged.');
    linkIds.add(l.id);
    return { id: l.id, source: l.source!, target: l.target!, ...(l.label ? { label: String(l.label).slice(0, 80) } : {}) };
  });
  return { name: String(o?.name ?? '').trim().slice(0, 80) || 'Imported flow', flow: { steps, links } };
}

export function parseText(text: string): Shared {
  if (text.length > MAX_CHARS) throw new Error('This file is too big.');
  let json: unknown;
  try { json = JSON.parse(text); } catch { throw new Error("This file isn't valid JSON."); }
  return parse(json);
}

const pipe = async (bytes: Uint8Array<ArrayBuffer>, through: ReadableWritablePair<any, any>, limit = Infinity) => {
  const reader = new Blob([bytes]).stream().pipeThrough(through).getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  for (let size = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { await reader.cancel(); throw new Error('This link holds too much data.'); }
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
};

/** The whole flow travels in the link itself, so sharing needs no server. */
export async function toHash(shared: Shared): Promise<string> {
  const packed = await pipe(new TextEncoder().encode(JSON.stringify(shared)), new CompressionStream('deflate-raw'));
  let s = '';
  for (const b of packed) s += String.fromCharCode(b);
  return `#flow=${btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}`;
}

export async function fromHash(hash: string): Promise<Shared> {
  let text: string;
  try {
    const s = atob(hash.replace(/^#flow=/, '').replaceAll('-', '+').replaceAll('_', '/'));
    text = new TextDecoder().decode(await pipe(Uint8Array.from(s, (c) => c.charCodeAt(0)), new DecompressionStream('deflate-raw'), MAX_CHARS));
  } catch { throw new Error('This link is damaged or incomplete. Ask for it again.'); }
  return parseText(text);
}

/** Mermaid text, which GitHub and many wikis draw as a diagram. */
export function toMermaid(flow: Flow): string {
  const id = new Map(flow.steps.map((s, i) => [s.id, `s${i + 1}`]));
  const quote = (t: string) => `"${t.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replace(/\s+/g, ' ')}"`;
  const shape: Record<Kind, [string, string]> = { start: ['([', '])'], end: ['([', '])'], decision: ['{', '}'], step: ['[', ']'] };
  return ['flowchart TD',
    ...flow.steps.map((s) => `  ${id.get(s.id)}${shape[s.kind][0]}${quote(s.label || 'Untitled step')}${shape[s.kind][1]}`),
    ...flow.links.map((l) => `  ${id.get(l.source)} -->${l.label ? `|${quote(l.label)}|` : ''} ${id.get(l.target)}`),
  ].join('\n') + '\n';
}

const esc = (t: string) => t.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export function wrap(text: string, max = 24): string[] {
  const lines: string[] = [];
  for (let word of (text.trim() || 'Untitled step').split(/\s+/)) {
    while (word.length > max) { lines.push(word.slice(0, max)); word = word.slice(max); }
    const last = lines.at(-1);
    if (last !== undefined && `${last} ${word}`.length <= max) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines.filter(Boolean);
}

/** A standalone picture of the flow. `x` is a step's centre and `y` its top, the same as on the canvas. */
export function toSvg(flow: Flow): { svg: string; width: number; height: number } {
  const W = 210, LINE = 18, PAD = 40;
  const box = new Map(flow.steps.map((s) => { const lines = wrap(s.label); return [s.id, { s, lines, h: lines.length * LINE + 26 }]; }));
  const all = [...box.values()];
  const x0 = Math.min(0, ...all.map((b) => b.s.x - W / 2)) - PAD, y0 = Math.min(0, ...all.map((b) => b.s.y)) - PAD;
  const width = Math.max(W, ...all.map((b) => b.s.x + W / 2)) + PAD - x0, height = Math.max(60, ...all.map((b) => b.s.y + b.h)) + PAD - y0;
  const look: Record<Kind, string> = { start: 'fill="#ffffff" stroke="#ffffff"', end: 'fill="#ffffff" stroke="#ffffff"', step: 'fill="#2F4256" stroke="#8FA3B5"', decision: 'fill="#24333F" stroke="#E6B95F"' };
  const boxes = all.map((b) => ({ x: b.s.x - W / 2, y: b.s.y, w: W, h: b.h }));
  const lines: string[] = [], labels: string[] = [];
  for (const l of flow.links) {
    const a = box.get(l.source), b = box.get(l.target);
    if (!a || !b) continue;
    const r = route({ x: a.s.x, y: a.s.y + a.h }, { x: b.s.x, y: b.s.y }, boxes);
    const p = r.label;
    lines.push(`<path d="${toPath(r.points)}" fill="none" stroke="#A9B8C5" stroke-width="2" marker-end="url(#a)"/>`);
    if (l.label) { const w = l.label.length * 8 + 14; labels.push(`<rect x="${p.x - w / 2}" y="${p.y - 11}" width="${w}" height="22" rx="5" fill="#1B2630"/><text x="${p.x}" y="${p.y + 5}" fill="#ffffff">${esc(l.label)}</text>`); }
  }
  const nodes = all.map(({ s, lines: t, h }) => {
    const round = s.kind === 'start' || s.kind === 'end';
    return `<rect x="${s.x - W / 2}" y="${s.y}" width="${W}" height="${h}" rx="${round ? 22 : 10}" stroke-width="2" ${look[s.kind]}/>` +
      t.map((line, i) => `<text x="${s.x}" y="${s.y + 27 + i * LINE}" fill="${round ? '#1B2630' : '#ffffff'}">${esc(line)}</text>`).join('');
  });
  return { width, height, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x0} ${y0} ${width} ${height}" font-family="Overpass, Helvetica, Arial, sans-serif" font-size="14" font-weight="600" text-anchor="middle"><defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#A9B8C5"/></marker></defs><rect x="${x0}" y="${y0}" width="${width}" height="${height}" fill="#1B2630"/>${lines.join('')}${labels.join('')}${nodes.join('')}</svg>` };
}
