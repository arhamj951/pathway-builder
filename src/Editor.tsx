import { useEffect, useMemo, useRef, useState } from 'react';
import { addEdge, Background, Controls, MiniMap, ReactFlow, useEdgesState, useNodesState, useReactFlow, type Connection, type Edge } from '@xyflow/react';
import { canvasProps, edgeBase, toEdges, toFlow, toNodes } from './canvas';
import { check } from './lib/check';
import { compare } from './lib/compare';
import { freeSpot, tidy } from './lib/layout';
import type { Flow, Kind, Version } from './lib/model';
import { uid } from './lib/projects';
import { record, redo, start, undo } from './lib/undo';
import { Rename, type StepNodeType } from './StepNode';

const KINDS: { kind: Kind; label: string }[] = [{ kind: 'step', label: 'Step' }, { kind: 'decision', label: 'Question' }, { kind: 'end', label: 'End' }, { kind: 'start', label: 'Start' }];
const TEXT: Record<Kind, string> = { start: 'Start', step: 'New step', decision: 'New question?', end: 'Done' };
const mac = /Mac|iPhone|iPad/.test(navigator.platform);
const cmd = mac ? '⌘' : 'Ctrl ';

export function Editor({ initial, latest, onChange, onSave }: { initial: Flow; latest: Version; onChange: (f: Flow) => void; onSave: (note: string) => void }) {
  const [nodes, setNodes, onNodesChange] = useNodesState<StepNodeType>(toNodes(initial));
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(toEdges(initial));
  const [history, setHistory] = useState(() => start(initial));
  const [renaming, setRenaming] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const rf = useReactFlow<StepNodeType>();
  const area = useRef<HTMLElement>(null);

  const text = JSON.stringify(toFlow(nodes, edges));
  const draft = useMemo<Flow>(() => JSON.parse(text), [text]);
  const issues = useMemo(() => check(draft), [draft]);
  const unsaved = compare(latest.flow, draft).changes.length;
  const node = nodes.find((n) => n.selected);
  const edge = edges.find((e) => e.selected);
  const flagged = new Set(issues.map((i) => i.step));

  useEffect(() => { onChange(draft); }, [draft]);
  // An edit joins the undo history once it settles, so a drag or a typed name is one step back.
  useEffect(() => { const t = setTimeout(() => setHistory((h) => record(h, draft)), 350); return () => clearTimeout(t); }, [draft]);

  function show(f: Flow) { setNodes(toNodes(f)); setEdges(toEdges(f)); setRenaming(null); }
  function go(move: typeof undo) {
    const h = move(record(history, draft));
    setHistory(h);
    show(h.now);
  }
  const canUndo = history.past.length > 0 || JSON.stringify(history.now) !== text;

  function add(kind: Kind, at?: { x: number; y: number }, from = node?.id) {
    const parent = draft.steps.find((s) => s.id === from && s.kind !== 'end');
    const id = uid();
    const position = at ?? freeSpot(draft, parent);
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), { id, type: 'step', position, data: { label: TEXT[kind], kind }, selected: true }]);
    if (parent && kind !== 'start') connect({ source: parent.id, target: id });
    setRenaming(id);
    if (!at) setTimeout(() => rf.setCenter(position.x, position.y + 30, { zoom: Math.max(0.8, rf.getZoom()), duration: 250 }), 30);
  }
  function connect(c: Pick<Connection, 'source' | 'target'>) {
    const answers = edges.filter((e) => e.source === c.source).map((e) => String(e.label ?? ''));
    const asks = draft.steps.find((s) => s.id === c.source)?.kind === 'decision';
    const label = asks ? ['Yes', 'No'].find((l) => !answers.includes(l)) : undefined;
    setEdges((es) => addEdge({ sourceHandle: null, targetHandle: null, ...c, ...edgeBase, id: uid(), label }, es.map((e) => ({ ...e, selected: false }))));
  }
  function duplicate() {
    const s = draft.steps.find((x) => x.id === node?.id);
    if (!s) return;
    const copy = { ...s, id: uid(), ...freeSpot(draft, s) };
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), { ...toNodes({ steps: [copy], links: [] })[0]!, selected: true }]);
  }
  function remove() { rf.deleteElements({ nodes: nodes.filter((n) => n.selected), edges: edges.filter((e) => e.selected) }); }
  function arrange() { show(tidy(draft)); setTimeout(() => rf.fitView({ padding: '6%', maxZoom: 1.1, duration: 300 }), 30); }
  function focus(id: string) {
    setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === id })));
    setEdges((es) => es.map((e) => ({ ...e, selected: false })));
    const s = draft.steps.find((x) => x.id === id);
    if (s) rf.setCenter(s.x, s.y + 30, { zoom: 1, duration: 300 });
  }
  const setStep = (data: Partial<StepNodeType['data']>) => setNodes((ns) => ns.map((n) => (n.id === node?.id ? { ...n, data: { ...n.data, ...data } } : n)));

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('input, select, textarea, [contenteditable]')) return;
    const key = e.key.toLowerCase();
    if ((e.metaKey || e.ctrlKey) && key === 'z') { e.preventDefault(); go(e.shiftKey ? redo : undo); }
    else if ((e.metaKey || e.ctrlKey) && key === 'y') { e.preventDefault(); go(redo); }
    else if ((e.metaKey || e.ctrlKey) && key === 'd' && node) { e.preventDefault(); duplicate(); }
    else if (key === 'f2' && node) setRenaming(node.id);
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  return (
    <div className="work">
      <section className="canvas" ref={area} aria-label="Flowchart editor">
        <div className="toolbar" role="toolbar" aria-label="Editing tools">
          {KINDS.map((k) => <button key={k.kind} onClick={() => add(k.kind)}>Add {k.label.toLowerCase()}</button>)}
          <span className="gap" />
          <button onClick={() => go(undo)} disabled={!canUndo} title={`${cmd}Z`}>Undo</button>
          <button onClick={() => go(redo)} disabled={!history.future.length} title={mac ? '⇧⌘Z' : 'Ctrl Y'}>Redo</button>
          <button onClick={arrange} disabled={draft.steps.length < 2}>Tidy up</button>
        </div>
        <Rename.Provider value={{ id: renaming, open: setRenaming, done: (id, label) => { setRenaming(null); if (label !== null) setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, label: label.trim() } } : n))); } }}>
          <ReactFlow {...canvasProps} nodes={nodes.map((n) => (flagged.has(n.id) ? { ...n, data: { ...n.data, issue: true } } : n))} edges={edges}
            onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={connect}
            isValidConnection={(c) => c.source !== c.target && !edges.some((e) => e.source === c.source && e.target === c.target)}
            onConnectEnd={(e, s) => {
              if (s.toNode || s.toHandle || !s.fromNode || s.fromHandle?.type !== 'source') return;
              const p = 'changedTouches' in e ? e.changedTouches[0]! : e;
              add('step', rf.screenToFlowPosition({ x: p.clientX, y: p.clientY }), s.fromNode.id);
            }}
            onPaneClick={(e) => { if (e.detail === 2) add('step', rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }), undefined); }}
            deleteKeyCode={['Backspace', 'Delete']}>
            <Background gap={24} />
            <Controls showInteractive={false} />
            {nodes.length > 14 && <MiniMap pannable zoomable ariaLabel="Overview" />}
          </ReactFlow>
        </Rename.Provider>
        {!draft.steps.length && <p className="blank">Nothing here yet. Add a start to begin.</p>}
      </section>

      <aside className="side">
        {node ? (
          <section className="panel">
            <h2>Selected step</h2>
            <label className="field"><span>Text</span><input value={node.data.label} maxLength={200} onChange={(e) => setStep({ label: e.target.value })} /></label>
            <label className="field"><span>Type</span>
              <select value={node.data.kind} onChange={(e) => setStep({ kind: e.target.value as Kind })}>{KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}</select>
            </label>
            <div className="row"><button onClick={duplicate}>Duplicate</button><button onClick={remove}>Delete</button></div>
          </section>
        ) : edge ? (
          <section className="panel">
            <h2>Selected connection</h2>
            <label className="field"><span>Label, for example Yes or No</span>
              <input value={String(edge.label ?? '')} maxLength={80} onChange={(e) => setEdges((es) => es.map((x) => (x.id === edge.id ? { ...x, label: e.target.value || undefined } : x)))} />
            </label>
            <div className="row"><button onClick={remove}>Delete</button></div>
          </section>
        ) : (
          <section className="panel">
            <h2>How to edit</h2>
            <ul className="tips">
              <li>Double-click a step to rename it, or the canvas to add one.</li>
              <li>Drag from the dot under a step to connect it. Let go on empty space to create the next step.</li>
              <li>Undo with <kbd>{cmd}Z</kbd>, duplicate with <kbd>{cmd}D</kbd>, remove with <kbd>Delete</kbd>.</li>
            </ul>
          </section>
        )}

        <section className="panel" aria-live="polite">
          <h2>{issues.length ? `${issues.length} ${issues.length === 1 ? 'thing' : 'things'} to check` : 'No problems found'}</h2>
          {issues.length ? (
            <ul className="issues">{issues.map((i) => <li key={i.text + i.step}>{i.step ? <button className="link" onClick={() => focus(i.step!)}>{i.text}</button> : i.text}</li>)}</ul>
          ) : <p className="hint">{draft.steps.length ? 'Every step can be reached, and every route finishes.' : 'Problems show up here as you build.'}</p>}
        </section>

        <form className="panel" onSubmit={(e) => { e.preventDefault(); onSave(note); setNote(''); }}>
          <h2>Save a version</h2>
          <p className="hint">{unsaved ? `${unsaved} ${unsaved === 1 ? 'change' : 'changes'} since v${latest.number}.` : `Nothing has changed since v${latest.number}. Moving steps doesn't count.`}</p>
          <label className="field"><span>What changed</span><input value={note} maxLength={140} placeholder="Added an escalation path" onChange={(e) => setNote(e.target.value)} /></label>
          <button className="primary" disabled={!unsaved}>Save as v{latest.number + 1}</button>
        </form>
      </aside>
    </div>
  );
}
