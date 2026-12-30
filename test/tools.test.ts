import { describe, expect, it } from 'vitest';
import { check } from '../src/lib/check';
import { fromHash, parse, parseText, toHash, toMermaid, toSvg, wrap } from '../src/lib/io';
import { freeSpot, placeRemoved, tidy } from '../src/lib/layout';
import type { Flow, Kind } from '../src/lib/model';
import { restore } from '../src/lib/projects';
import { crossings, route, toPath } from '../src/lib/route';
import { record, redo, start, undo } from '../src/lib/undo';
import { begin, follow } from '../src/lib/walk';
import { seedVersions, TEMPLATES } from '../src/seed';

const step = (id: string, kind: Kind = 'step', label = id) => ({ id, kind, label, x: 0, y: 0 });
const link = (source: string, target: string, label?: string) => ({ id: `${source}-${target}`, source, target, ...(label ? { label } : {}) });
const [v1, v2] = seedVersions(0).map((v) => v.flow) as [Flow, Flow];
const overlaps = (f: Flow) => f.steps.some((a, i) => f.steps.slice(i + 1).some((b) => Math.abs(a.x - b.x) < 220 && Math.abs(a.y - b.y) < 80));

const FLOWS: [string, Flow][] = [['v1', v1], ['v2', v2], ...TEMPLATES.map((t): [string, Flow] => [t.name, t.flow])];

describe('undo', () => {
  it('goes back and forward, and a new edit clears redo', () => {
    let h = record(record(start(1), 2), 3);
    h = undo(undo(h));
    expect(h.now).toBe(1);
    h = redo(h);
    expect(h.now).toBe(2);
    h = record(h, 9);
    expect(redo(h).now).toBe(9);
    expect(undo(h).now).toBe(2);
  });
  it('ignores states that did not change and stops at either end', () => {
    const h = start({ a: 1 });
    expect(record(h, { a: 1 })).toBe(h);
    expect(undo(h)).toBe(h);
    expect(redo(h)).toBe(h);
  });
});

describe('layout', () => {
  it.each(FLOWS)('tidies %s without overlaps', (_n, f) => expect(overlaps(tidy(f))).toBe(false));
  it('puts every step below what leads to it, and survives loops', () => {
    const f = tidy({ steps: [step('a', 'start'), step('b'), step('c'), step('d')], links: [link('a', 'b'), link('b', 'c'), link('c', 'b'), link('a', 'd'), link('c', 'd')] });
    const y = (id: string) => f.steps.find((s) => s.id === id)!.y;
    expect(y('a')).toBeLessThan(y('b'));
    expect(y('b')).toBeLessThan(y('c'));
    expect(y('c')).toBeLessThan(y('d'));
  });
  it('draws a removed step beside the one that replaced it', () => {
    const removed = v1.steps.filter((s) => s.id === 'articles');
    const placed = placeRemoved(v2.steps, removed);
    expect(placed[0]!.x).not.toBe(removed[0]!.x);
    expect(overlaps({ steps: [...v2.steps, ...placed], links: [] })).toBe(false);
  });
  it('finds a free spot for a new step', () => {
    for (const s of v2.steps) expect(overlaps({ steps: [...v2.steps, { ...step('new'), ...freeSpot(v2, s) }], links: [] })).toBe(false);
    expect(freeSpot({ steps: [], links: [] })).toEqual({ x: 0, y: 0 });
  });
});

describe('check', () => {
  const texts = (f: Flow) => check(f).map((i) => i.text).join(' ');
  it.each(FLOWS)('finds nothing wrong with %s', (_n, f) => expect(check(f)).toEqual([]));
  it('finds dead ends, unreachable steps and unfinished questions', () => {
    const t = texts({ steps: [step('a', 'start'), step('q', 'decision'), step('lost'), step('stuck'), step('z', 'end')], links: [link('a', 'q'), link('q', 'stuck', 'Yes'), link('q', 'z')] });
    expect(t).toContain('Nothing leads to "lost"');
    expect(t).toContain('"stuck" is a dead end');
    expect(t).toContain('an answer without a label');
  });
  it('finds a missing start, repeated answers and endless loops', () => {
    expect(texts({ steps: [step('a')], links: [] })).toContain('no start');
    expect(texts({ steps: [step('a', 'start'), step('q', 'decision'), step('z', 'end'), step('y', 'end')], links: [link('a', 'q'), link('q', 'z', 'Yes'), link('q', 'y', 'yes ')] })).toContain('same label');
    expect(texts({ steps: [step('a', 'start'), step('b')], links: [link('a', 'b'), link('b', 'a')] })).toContain('no way to finish');
  });
});

describe('walk', () => {
  it('follows answers to the end and remembers the route', () => {
    const w = follow(v2, { ...begin(v2)!, taken: ['l1', 'l9', 'l11', 'l12'] });
    expect(w.at?.id).toBe('done');
    expect(w.choices).toEqual([]);
    expect(w.route.map((r) => r.answer)).toEqual([undefined, 'No', 'Yes', undefined]);
  });
  it('stops where the flow no longer matches, and handles an empty flow', () => {
    expect(follow(v2, { start: 'start', taken: ['l1', 'gone', 'l12'] }).at?.id).toBe('billing');
    expect(begin({ steps: [], links: [] })).toBeNull();
  });
});

describe('sharing and export', () => {
  it('survives a round trip through a link, including other alphabets', async () => {
    const shared = { name: 'مدد & "help"', flow: v2 };
    expect(await fromHash(await toHash(shared))).toEqual(shared);
  });
  it('explains damaged links and files', async () => {
    await expect(fromHash('#flow=not-a-flow')).rejects.toThrow('damaged');
    expect(() => parseText('{')).toThrow("isn't valid JSON");
    expect(() => parse({ steps: [] })).toThrow("doesn't look like");
    expect(() => parse({ flow: { steps: [step('a'), step('a')], links: [] } })).toThrow('damaged');
    expect(() => parse({ flow: { steps: [step('a')], links: [link('a', 'b')] } })).toThrow('damaged');
  });
  it('refuses a small link that unpacks into something huge', async () => {
    const bomb = await toHash({ name: 'x'.repeat(2_000_000), flow: { steps: [], links: [] } });
    expect(bomb.length).toBeLessThan(10_000);
    await expect(fromHash(bomb)).rejects.toThrow('damaged');
  });
  it('writes Mermaid with safe text', () => {
    const m = toMermaid({ steps: [step('a', 'start', 'Say "hi" <b>'), step('b', 'decision', 'Ok?')], links: [link('a', 'b', 'Yes')] });
    expect(m).toBe('flowchart TD\n  s1(["Say &quot;hi&quot; &lt;b&gt;"])\n  s2{"Ok?"}\n  s1 -->|"Yes"| s2\n');
  });
  it('draws every step in the picture and escapes text', () => {
    const { svg, width, height } = toSvg({ ...v2, steps: [...v2.steps, step('x', 'step', '<script>')] });
    expect(svg.match(/marker-end/g)).toHaveLength(v2.links.length);
    expect(svg).not.toContain('<script>');
    expect(width).toBeGreaterThan(700);
    expect(height).toBeGreaterThan(600);
  });
  it('wraps long text and long words', () => {
    expect(wrap('Open a ticket and reply within 4 hours', 24)).toEqual(['Open a ticket and reply', 'within 4 hours']);
    expect(wrap('x'.repeat(50), 24).every((l) => l.length <= 24)).toBe(true);
  });
});

describe('saved flows', () => {
  const versions = seedVersions(0);
  it('brings over a flow saved by the first release', () => {
    const s = restore(null, JSON.stringify({ versions, draft: v2 }))!;
    expect(s.projects[0]!.versions).toEqual(versions);
    expect(s.projects[0]!.draft).toEqual(v2);
  });
  it('drops damaged flows and never throws', () => {
    const ok = { id: 'ok', name: 'Fine', versions, draft: v1 };
    expect(restore(JSON.stringify({ current: 'bad', projects: [{ id: 'bad' }, ok] }), null)!.current).toBe('ok');
    expect(restore('{oops', 'null')).toBeNull();
  });
});

describe('routes', () => {
  const box = (s: { x: number; y: number }) => ({ x: s.x - 105, y: s.y, w: 210, h: 66 });
  it.each(FLOWS)('goes around every step in %s', (_n, f) => {
    const steps = new Map(f.steps.map((s) => [s.id, s]));
    for (const l of f.links) {
      const a = steps.get(l.source)!, b = steps.get(l.target)!;
      expect(crossings(route({ x: a.x, y: a.y + 66 }, { x: b.x, y: b.y }, f.steps.map(box)).points, f.steps.map(box)), l.id).toBe(0);
    }
  });
  it('uses one straight line when nothing is in the way', () => {
    const r = route({ x: 0, y: 0 }, { x: 0, y: 100 }, []);
    expect(r.points).toEqual([{ x: 0, y: 0 }, { x: 0, y: 100 }]);
    expect(toPath(r.points)).toBe('M0 0L0 100');
  });
  it('can go back up to an earlier step', () => {
    const boxes = [{ x: -105, y: 0, w: 210, h: 50 }, { x: -105, y: 140, w: 210, h: 50 }];
    expect(crossings(route({ x: 0, y: 190 }, { x: 0, y: 0 }, boxes).points, boxes)).toBe(0);
  });
});
