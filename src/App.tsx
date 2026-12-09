import { useCallback, useEffect, useMemo, useState } from 'react';
import { ReactFlow, Background, Controls, MarkerType, MiniMap, addEdge, useEdgesState, useNodesState, type Connection, type Edge } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { StepNode, type Status, type StepNodeType } from './StepNode';
import { build, changeKey, compare, describe, type Change } from './lib/compare';
import type { Flow, Kind, Version } from './lib/model';
import { seedVersions } from './seed';

const REPO = 'https://github.com/arhamj951/pathway-builder';
const STORE = 'pathway-builder:v1';
const nodeTypes = { step: StepNode };
const KINDS: { kind: Kind; label: string }[] = [{ kind: 'start', label: 'Start' }, { kind: 'step', label: 'Step' }, { kind: 'decision', label: 'Question' }, { kind: 'end', label: 'End' }];
const edgeBase = { type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed } } as const;

const toNodes = (f: Flow): StepNodeType[] => f.steps.map((s) => ({ id: s.id, type: 'step', position: { x: s.x, y: s.y }, data: { label: s.label, kind: s.kind } }));
const toEdges = (f: Flow): Edge[] => f.links.map((l) => ({ ...edgeBase, id: l.id, source: l.source, target: l.target, label: l.label }));
const toFlow = (nodes: StepNodeType[], edges: Edge[]): Flow => ({
  steps: nodes.map((n) => ({ id: n.id, label: n.data.label, kind: n.data.kind, x: Math.round(n.position.x), y: Math.round(n.position.y) })),
  links: edges.map((e) => ({ id: e.id, source: e.source, target: e.target, ...(e.label ? { label: String(e.label) } : {}) })),
});
const uid = () => Math.random().toString(36).slice(2, 8);
const fmt = (t: number) => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' });

function load(): { versions: Version[]; draft: Flow } {
  try { const s = JSON.parse(localStorage.getItem(STORE) ?? 'null'); if (s?.versions?.length) return s; } catch { /* fresh */ }
  const versions = seedVersions(Date.now());
  return { versions, draft: structuredClone(versions.at(-1)!.flow) };
}

export function App() {
  const [initial] = useState(load);
  const [versions, setVersions] = useState<Version[]>(initial.versions);
  const [nodes, setNodes, onNodesChange] = useNodesState<StepNodeType>(toNodes(initial.draft));
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(toEdges(initial.draft));
  const [mode, setMode] = useState<'edit' | 'history'>('edit');
  const [note, setNote] = useState('');
  const latest = versions.at(-1)!;
  const draft = useMemo(() => toFlow(nodes, edges), [nodes, edges]);

  useEffect(() => { localStorage.setItem(STORE, JSON.stringify({ versions, draft })); }, [versions, draft]);

  const unsaved = compare(latest.flow, draft).changes.length;
  const selectedNode = nodes.find((n) => n.selected);
  const selectedEdge = edges.find((e) => e.selected);

  const onConnect = useCallback((c: Connection) => setEdges((es) => addEdge({ ...c, ...edgeBase, id: `l${uid()}` }, es)), [setEdges]);
  const load_ = (f: Flow) => { setNodes(toNodes(f)); setEdges(toEdges(f)); };

  function addStep(kind: Kind) {
    const maxY = Math.max(0, ...nodes.map((n) => n.position.y));
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), { id: uid(), type: 'step', position: { x: 260, y: maxY + 120 }, data: { label: kind === 'decision' ? 'New question?' : 'New step', kind }, selected: true }]);
  }
  function save(n = note, flow = draft) {
    setVersions((vs) => [...vs, { number: vs.at(-1)!.number + 1, savedAt: Date.now(), note: n.trim() || 'Saved changes', flow: structuredClone(flow) }]);
    setNote('');
  }

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Pathway Builder</h1>
          <p className="lede">Draw a flowchart, save versions, then compare any two: the canvas shows what was added, removed and edited, and you can build a new version by accepting or rejecting each change.</p>
        </div>
        <nav className="top-links">
          <button className="ghost" onClick={() => { localStorage.removeItem(STORE); const s = load(); setVersions(s.versions); load_(s.draft); setMode('edit'); }}>Start over</button>
          <a className="ghost" href={REPO}>Code on GitHub</a>
        </nav>
      </header>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={mode === 'edit'} className={mode === 'edit' ? 'on' : ''} onClick={() => setMode('edit')}>Edit</button>
        <button role="tab" aria-selected={mode === 'history'} className={mode === 'history' ? 'on' : ''} onClick={() => setMode('history')}>History and compare</button>
      </div>

      {mode === 'edit' ? (
        <div className="work">
          <section className="canvas panel" aria-label="Flowchart editor">
            <ReactFlow nodes={nodes} edges={edges} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect}
              nodeTypes={nodeTypes} forceColorMode="dark" fitView fitViewOptions={{ padding: 0.15 }} deleteKeyCode={['Backspace', 'Delete']}>
              <Background gap={24} />
              <Controls />
              <MiniMap pannable zoomable />
            </ReactFlow>
          </section>
          <aside className="side">
            <section className="panel">
              <h2>Add</h2>
              <div className="add">{KINDS.map((k) => <button key={k.kind} className="secondary small" onClick={() => addStep(k.kind)}>{k.label}</button>)}</div>
              <p className="hint">Drag from a step's bottom dot to another step to connect them. Select something and press Delete to remove it.</p>
            </section>
            {selectedNode && (
              <section className="panel">
                <h2>Selected step</h2>
                <label className="field"><span>Text</span>
                  <input value={selectedNode.data.label} onChange={(e) => setNodes((ns) => ns.map((n) => (n.id === selectedNode.id ? { ...n, data: { ...n.data, label: e.target.value } } : n)))} />
                </label>
                <label className="field"><span>Type</span>
                  <select value={selectedNode.data.kind} onChange={(e) => setNodes((ns) => ns.map((n) => (n.id === selectedNode.id ? { ...n, data: { ...n.data, kind: e.target.value as Kind } } : n)))}>
                    {KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
                  </select>
                </label>
              </section>
            )}
            {selectedEdge && !selectedNode && (
              <section className="panel">
                <h2>Selected connection</h2>
                <label className="field"><span>Label (for example Yes or No)</span>
                  <input value={String(selectedEdge.label ?? '')} onChange={(e) => setEdges((es) => es.map((x) => (x.id === selectedEdge.id ? { ...x, label: e.target.value || undefined } : x)))} />
                </label>
              </section>
            )}
            <section className="panel">
              <h2>Save a version</h2>
              <p className="hint">{unsaved ? `${unsaved} unsaved ${unsaved === 1 ? 'change' : 'changes'} since v${latest.number}.` : `No changes since v${latest.number}. Moving steps around doesn't count.`}</p>
              <label className="field"><span>What changed</span><input value={note} placeholder="For example: added an escalation path" onChange={(e) => setNote(e.target.value)} /></label>
              <button className="primary" disabled={!unsaved} onClick={() => save()}>Save as v{latest.number + 1}</button>
            </section>
          </aside>
        </div>
      ) : (
        <History versions={versions} draft={draft} unsaved={unsaved}
          onRestore={(v) => { load_(structuredClone(v.flow)); setMode('edit'); }}
          onBuild={(flow, n) => { save(n, flow); load_(flow); setMode('edit'); }} />
      )}

      <footer className="foot">Built by <a href="https://arhamj951.github.io/">Arham Jamshaid</a>. The comparison is plain, tested code in <code>src/lib/compare.ts</code>; React Flow draws the canvas.</footer>
    </div>
  );
}

function History({ versions, draft, unsaved, onRestore, onBuild }: { versions: Version[]; draft: Flow; unsaved: number; onRestore: (v: Version) => void; onBuild: (f: Flow, note: string) => void }) {
  const latest = versions.at(-1)!;
  const [from, setFrom] = useState(Math.max(1, latest.number - 1));
  const [to, setTo] = useState<number | 'draft'>(unsaved ? 'draft' : latest.number);
  const fv = versions.find((v) => v.number === from)!;
  const toFlowV = to === 'draft' ? draft : versions.find((v) => v.number === to)!.flow;
  const cmp = useMemo(() => compare(fv.flow, toFlowV), [fv, toFlowV]);
  const [accepted, setAccepted] = useState<Set<string>>(new Set());
  useEffect(() => setAccepted(new Set(cmp.changes.map(changeKey))), [cmp]);
  const result = useMemo(() => build(fv.flow, toFlowV, accepted), [fv, toFlowV, accepted]);
  const [focus, setFocus] = useState<string | null>(null);

  const names = (id: string) => [...toFlowV.steps, ...fv.flow.steps].find((s) => s.id === id)?.label ?? id;
  const status = new Map<string, Status>();
  cmp.changes.forEach((c) => status.set(changeKey(c), c.status));
  cmp.moved.forEach((id) => status.set(`step:${id}`, 'moved'));

  const nodes: StepNodeType[] = [
    ...toFlowV.steps.map((s) => {
      const c = cmp.changes.find((x): x is Extract<Change, { type: 'step' }> => x.type === 'step' && x.id === s.id);
      return { id: s.id, type: 'step' as const, position: { x: s.x, y: s.y }, selected: focus === `step:${s.id}`, data: { label: s.label, kind: s.kind, status: status.get(`step:${s.id}`) ?? 'same', was: c?.status === 'edited' && c.fields.includes('label') ? c.before.label : undefined } };
    }),
    ...cmp.changes.filter((c) => c.type === 'step' && c.status === 'removed').map((c) => {
      const s = (c as Extract<Change, { status: 'removed'; type: 'step' }>).before;
      return { id: s.id, type: 'step' as const, position: { x: s.x, y: s.y }, selected: focus === `step:${s.id}`, data: { label: s.label, kind: s.kind, status: 'removed' as Status } };
    }),
  ];
  const edges: Edge[] = [
    ...toFlowV.links.map((l) => ({ ...edgeBase, id: l.id, source: l.source, target: l.target, label: l.label, className: `e-${status.get(`link:${l.id}`) ?? 'same'}` })),
    ...cmp.changes.filter((c) => c.type === 'link' && c.status === 'removed').map((c) => { const l = (c as Extract<Change, { status: 'removed'; type: 'link' }>).before; return { ...edgeBase, id: l.id, source: l.source, target: l.target, label: l.label, className: 'e-removed' }; }),
  ];

  const opts = [...versions].reverse();
  return (
    <div className="work">
      <section className="canvas panel" aria-label="Track changes canvas">
        <div className="legend"><span className="lg added">Added</span><span className="lg removed">Removed</span><span className="lg edited">Edited</span><span className="lg moved">Moved only</span></div>
        <ReactFlow key={`${from}-${to}`} nodes={nodes} edges={edges} nodeTypes={nodeTypes} forceColorMode="dark" fitView fitViewOptions={{ padding: 0.15 }}
          nodesDraggable={false} nodesConnectable={false} elementsSelectable={false}>
          <Background gap={24} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </section>
      <aside className="side">
        <section className="panel">
          <h2>Compare</h2>
          <div className="pair">
            <label className="field"><span>From</span>
              <select value={from} onChange={(e) => setFrom(Number(e.target.value))}>{opts.map((v) => <option key={v.number} value={v.number}>v{v.number} · {fmt(v.savedAt)}</option>)}</select>
            </label>
            <label className="field"><span>To</span>
              <select value={to} onChange={(e) => setTo(e.target.value === 'draft' ? 'draft' : Number(e.target.value))}>
                {unsaved > 0 && <option value="draft">Unsaved draft</option>}
                {opts.map((v) => <option key={v.number} value={v.number}>v{v.number} · {fmt(v.savedAt)}</option>)}
              </select>
            </label>
          </div>
          {cmp.changes.length === 0 ? <p className="hint">These two are the same{cmp.moved.length ? ', apart from steps that were moved' : ''}.</p> : (
            <>
              <ul className="changes">
                {cmp.changes.map((c) => {
                  const k = changeKey(c);
                  const on = accepted.has(k);
                  return (
                    <li key={k} className={`ch ${c.status} ${on ? '' : 'off'}`} onMouseEnter={() => setFocus(k)} onMouseLeave={() => setFocus(null)}>
                      <label>
                        <input type="checkbox" checked={on} onChange={() => setAccepted((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })} />
                        <span>{describe(c, names)}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <div className="bulk"><button className="link" onClick={() => setAccepted(new Set(cmp.changes.map(changeKey)))}>Accept all</button><button className="link" onClick={() => setAccepted(new Set())}>Reject all</button></div>
              {result.skipped.length > 0 && <p className="warn">{result.skipped.length === 1 ? '1 connection will be left out because a step it joins was rejected.' : `${result.skipped.length} connections will be left out because a step they join was rejected.`}</p>}
              <button className="primary" onClick={() => onBuild(result.flow, `Built from v${from} and ${to === 'draft' ? 'the draft' : `v${to}`}: ${accepted.size} of ${cmp.changes.length} changes accepted`)}>
                Build v{latest.number + 1} from accepted changes
              </button>
              <p className="hint">Starts from v{from} and applies only the ticked changes.</p>
            </>
          )}
        </section>
        <section className="panel">
          <h2>Versions</h2>
          <ol className="versions" reversed>
            {opts.map((v) => (
              <li key={v.number}>
                <div><strong>v{v.number}</strong> <time>{fmt(v.savedAt)}</time></div>
                <p>{v.note}</p>
                <button className="link" onClick={() => onRestore(v)}>Open in editor</button>
              </li>
            ))}
          </ol>
        </section>
      </aside>
    </div>
  );
}
