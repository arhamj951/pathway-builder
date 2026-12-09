import { describe as group, expect, it } from 'vitest';
import { build, changeKey, compare, describe } from '../src/lib/compare';
import { seedVersions } from '../src/seed';

const [v1, v2] = seedVersions(0).map((v) => v.flow) as [any, any];
const names = (id: string) => [...v1.steps, ...v2.steps].find((s: any) => s.id === id)?.label ?? id;

group('compare', () => {
  const { changes, moved } = compare(v1, v2);
  const keys = changes.map((c) => `${c.status}:${changeKey(c)}`);

  it('matches steps by id: a rename is an edit, not a remove plus an add', () => {
    expect(keys).toContain('edited:step:ticket');
    expect(changes.find((c) => c.id === 'ticket')).toMatchObject({ fields: ['label'] });
  });
  it('finds added and removed steps and links', () => {
    expect(keys).toEqual(expect.arrayContaining(['added:step:urgent', 'added:step:page', 'removed:step:articles', 'added:link:l9', 'removed:link:l3', 'removed:link:l4']));
  });
  it('treats a step that only moved as layout, not a change', () => {
    expect(moved).toEqual(['toBilling']);
    expect(keys.some((k) => k.endsWith('step:toBilling'))).toBe(false);
  });
  it('finds nothing between a version and itself', () => {
    expect(compare(v1, v1)).toEqual({ changes: [], moved: [] });
  });
  it('describes changes in plain words', () => {
    expect(describe(changes.find((c) => c.id === 'ticket')!, names)).toBe('Renamed "Open a ticket" to "Open a ticket and reply within 4 hours"');
    expect(describe(changes.find((c) => c.id === 'l11')!, names)).toBe('Connected Is the service down? → Page the on-call engineer ("Yes")');
  });
});

group('build', () => {
  const all = new Set(compare(v1, v2).changes.map(changeKey));

  it('accepting everything reproduces the newer version', () => {
    const { flow, skipped } = build(v1, v2, all);
    const sort = (f: any) => ({ steps: [...f.steps].sort((a, b) => a.id.localeCompare(b.id)), links: [...f.links].sort((a, b) => a.id.localeCompare(b.id)) });
    expect(sort(flow)).toEqual(sort(v2));
    expect(skipped).toEqual([]);
  });
  it('accepting nothing keeps the older version (with the newer layout)', () => {
    const { flow } = build(v1, v2, new Set());
    expect(flow.steps.map((s) => s.label).sort()).toEqual(v1.steps.map((s: any) => s.label).sort());
    expect(flow.steps.find((s) => s.id === 'toBilling')).toMatchObject({ x: 20, y: 250 });
  });
  it('drops links whose steps were rejected, and says why', () => {
    const picked = new Set([...all].filter((k) => k !== 'step:page'));
    const { flow, skipped } = build(v1, v2, picked);
    expect(flow.steps.some((s) => s.id === 'page')).toBe(false);
    expect(skipped.map((s) => s.key).sort()).toEqual(['link:l11', 'link:l12']);
  });
  it('can mix: keep the old rename, take the new urgent path', () => {
    const picked = new Set([...all].filter((k) => k !== 'step:ticket'));
    const { flow } = build(v1, v2, picked);
    expect(flow.steps.find((s) => s.id === 'ticket')!.label).toBe('Open a ticket');
    expect(flow.steps.some((s) => s.id === 'urgent')).toBe(true);
  });
});
