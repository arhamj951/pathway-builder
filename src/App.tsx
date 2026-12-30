import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Editor } from './Editor';
import { History } from './History';
import { compare } from './lib/compare';
import { fromHash, parseText, toHash, toMermaid, toSvg, type Shared } from './lib/io';
import type { Flow } from './lib/model';
import { newProject, restore, type Project, type Saved } from './lib/projects';
import { StepBoxes } from './RouteEdge';
import { seedVersions, TEMPLATES } from './seed';
import { WalkThrough } from './WalkThrough';

const REPO = 'https://github.com/arhamj951/pathway-builder';
const STORE = 'pathway-builder:v2', OLD_STORE = 'pathway-builder:v1';
type Mode = 'edit' | 'walk' | 'history';
const MODES: [Mode, string][] = [['edit', 'Edit'], ['walk', 'Walk through'], ['history', 'Compare']];

const seed = (): Project => { const versions = seedVersions(Date.now()); return { id: 'support', name: 'Customer support', versions, draft: structuredClone(versions.at(-1)!.flow) }; };
function load(): Saved {
  try { const s = restore(localStorage.getItem(STORE), localStorage.getItem(OLD_STORE)); if (s) return s; } catch { /* storage is blocked */ }
  return { projects: [seed()], current: 'support' };
}
function download(name: string, data: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function Menu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => { if (ref.current && !(e.type === 'pointerdown' && ref.current.contains(e.target as Node))) ref.current.open = false; };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && ref.current?.open) { close(e); ref.current.querySelector('summary')?.focus(); } };
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close, true); document.removeEventListener('keydown', esc); };
  }, []);
  return <details className="menu" ref={ref}><summary>{label}</summary><div className="menu-list" onClick={(e) => { if ((e.target as HTMLElement).closest('button') && ref.current) ref.current.open = false; }}>{children}</div></details>;
}

export function App() {
  const [{ projects, current }, setSaved] = useState(load);
  const [mode, setMode] = useState<Mode>('edit');
  const [canvas, setCanvas] = useState(0);
  const [message, setMessage] = useState<{ text: string; undo?: () => void } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const project = projects.find((p) => p.id === current)!;
  const latest = project.versions.at(-1)!;
  const unsaved = compare(latest.flow, project.draft).changes.length;

  const say = (text: string, undo?: () => void) => setMessage({ text, undo });
  useEffect(() => { if (!message) return; const t = setTimeout(() => setMessage(null), message.undo ? 9000 : 5000); return () => clearTimeout(t); }, [message]);
  useEffect(() => { try { localStorage.setItem(STORE, JSON.stringify({ projects, current })); } catch { /* full or blocked: keep working in memory */ } }, [projects, current]);

  const update = (id: string, change: (p: Project) => Project) => setSaved((s) => ({ ...s, projects: s.projects.map((p) => (p.id === id ? change(p) : p)) }));
  const setDraft = (flow: Flow) => { update(current, (p) => ({ ...p, draft: structuredClone(flow) })); setCanvas((n) => n + 1); };
  function open(p: Project) { setSaved((s) => ({ projects: [...s.projects, p], current: p.id })); setMode('edit'); }
  const openShared = (s: Shared) => { open(newProject(s.name, s.flow, 'Imported')); say(`Opened "${s.name}" as a new flow.`); };
  function save(note: string, flow = project.draft) {
    update(current, (p) => ({ ...p, versions: [...p.versions, { number: p.versions.at(-1)!.number + 1, savedAt: Date.now(), note: note.trim() || 'Saved changes', flow: structuredClone(flow) }] }));
    say(`Saved v${latest.number + 1}.`);
  }
  function removeFlow() {
    const before = { projects, current };
    const rest = projects.filter((p) => p.id !== current);
    const next = rest.length ? rest : [seed()];
    setSaved({ projects: next, current: next[0]!.id });
    setMode('edit');
    say(`Deleted "${project.name}".`, () => setSaved(before));
  }

  useEffect(() => {
    const read = () => {
      if (!location.hash.startsWith('#flow=')) return;
      const hash = location.hash;
      window.history.replaceState(null, '', location.pathname + location.search);
      fromHash(hash).then(openShared, (e: Error) => say(e.message));
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  const shared = (): Shared => ({ name: project.name, flow: project.draft });
  const fileName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'flow';
  async function copyLink() {
    const link = location.origin + location.pathname + (await toHash(shared()));
    if (link.length > 16_000) return say('This flow is too big for a link. Download it as a file instead.');
    try { await navigator.clipboard.writeText(link); say('Link copied. Anyone who opens it gets their own copy of this flow.'); } catch { say("The browser didn't allow copying. Download the flow as a file instead."); }
  }
  async function copyMermaid() {
    try { await navigator.clipboard.writeText(toMermaid(project.draft)); say('Copied. Paste it into a mermaid code block on GitHub.'); } catch { download(`${fileName}.mmd`, new Blob([toMermaid(project.draft)])); }
  }
  function picture(type: 'svg' | 'png') {
    const { svg, width, height } = toSvg(project.draft);
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    if (type === 'svg') return download(`${fileName}.svg`, blob);
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const scale = Math.min(2, 8000 / Math.max(width, height));
      const c = Object.assign(document.createElement('canvas'), { width: width * scale, height: height * scale });
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? download(`${fileName}.png`, b) : say("The picture couldn't be made. Try SVG instead.")));
    };
    img.onerror = () => { URL.revokeObjectURL(url); say("The picture couldn't be made. Try SVG instead."); };
    img.src = url;
  }
  async function openFile(f?: File) {
    if (!f) return;
    try { openShared(parseText(await f.text())); } catch (e) { say((e as Error).message); }
  }

  return (
    <div className="app">
      <header className="top">
        <div className="title">
          <h1>Pathway Builder</h1>
          <p>Draw a flowchart, walk through it, and compare any two versions.</p>
        </div>
        <nav aria-label="About this app"><a href={REPO}>Code on GitHub</a><a href="https://arhamj951.github.io/">By Arham Jamshaid</a></nav>
      </header>

      <div className="bar">
        <div className="modes" role="group" aria-label="View">{MODES.map(([m, label]) => <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{label}</button>)}</div>
        <div className="flow-name">
          {projects.length > 1 && <select aria-label="Open flow" value={current} onChange={(e) => { setSaved((s) => ({ ...s, current: e.target.value })); setMode('edit'); }}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
          <input aria-label="Flow name" value={project.name} maxLength={80} onChange={(e) => update(current, (p) => ({ ...p, name: e.target.value }))} onBlur={(e) => { if (!e.target.value.trim()) update(current, (p) => ({ ...p, name: 'My flow' })); }} />
        </div>
        <Menu label="New flow">
          {TEMPLATES.map((t) => <button key={t.name} onClick={() => open(newProject(t.name === 'Blank flow' ? 'My flow' : t.name, t.flow))}>{t.name}<span>{t.about}</span></button>)}
          <button onClick={() => file.current?.click()}>Open a file<span>A flow saved from this app</span></button>
        </Menu>
        <Menu label="Share">
          <button onClick={copyLink}>Copy link<span>The flow travels inside the link</span></button>
          <button onClick={() => picture('png')}>Download PNG</button>
          <button onClick={() => picture('svg')}>Download SVG</button>
          <button onClick={() => download(`${fileName}.json`, new Blob([JSON.stringify(shared(), null, 2)], { type: 'application/json' }))}>Download file<span>Open it here again later</span></button>
          <button onClick={copyMermaid}>Copy as Mermaid<span>GitHub draws it as a diagram</span></button>
          <button onClick={removeFlow}>Delete this flow</button>
        </Menu>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { openFile(e.target.files?.[0]); e.target.value = ''; }} />
      </div>

      <main>
        <ReactFlowProvider key={`${current}-${mode}-${canvas}`}><StepBoxes>
          {mode === 'edit' && <Editor initial={project.draft} latest={latest} onSave={save} onChange={(f) => update(current, (p) => ({ ...p, draft: f }))} />}
          {mode === 'walk' && <WalkThrough flow={project.draft} />}
          {mode === 'history' && <History versions={project.versions} draft={project.draft} unsaved={unsaved}
            onRestore={(v) => { const old = project.draft; setDraft(v.flow); setMode('edit'); say(`Opened v${v.number} in the editor.`, () => setDraft(old)); }}
            onBuild={(flow, note) => { save(note, flow); setDraft(flow); setMode('edit'); }} />}
        </StepBoxes></ReactFlowProvider>
      </main>

      <div className="toast-area" role="status">{message && <div className="toast"><span>{message.text}</span>{message.undo && <button onClick={() => { message.undo!(); setMessage(null); }}>Undo</button>}<button onClick={() => setMessage(null)}>Close</button></div>}</div>
    </div>
  );
}
