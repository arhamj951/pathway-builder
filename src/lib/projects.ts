import { parse } from './io';
import type { Flow, Version } from './model';

export interface Project { id: string; name: string; versions: Version[]; draft: Flow }
export interface Saved { current: string; projects: Project[] }

export const uid = () => Math.random().toString(36).slice(2, 10);

const good = (p: any): Project | null => {
  try {
    const versions = p.versions.map((v: Version) => ({ number: Number(v.number), savedAt: Number(v.savedAt), note: String(v.note), flow: parse({ flow: v.flow }).flow }));
    return versions.length ? { id: String(p.id ?? uid()), name: String(p.name || 'My flow'), versions, draft: parse({ flow: p.draft }).flow } : null;
  } catch { return null; }
};

/** Load saved flows, including the single flow kept by the first release. Damaged flows are dropped, not fatal. */
export function restore(v2: string | null, v1: string | null): Saved | null {
  const read = (t: string | null) => { try { return JSON.parse(t ?? 'null'); } catch { return null; } };
  const now = read(v2);
  const projects = (Array.isArray(now?.projects) ? now.projects : []).map(good).filter(Boolean) as Project[];
  if (projects.length) return { projects, current: projects.some((p) => p.id === now.current) ? now.current : projects[0]!.id };
  const old = read(v1);
  const p = old && good({ ...old, name: 'Customer support' });
  return p ? { projects: [p], current: p.id } : null;
}

export const newProject = (name: string, flow: Flow, note = 'First version'): Project =>
  ({ id: uid(), name, versions: [{ number: 1, savedAt: Date.now(), note, flow: structuredClone(flow) }], draft: structuredClone(flow) });
