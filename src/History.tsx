import { useEffect, useMemo, useState } from 'react';
import { Background, Controls, ReactFlow, useReactFlow } from '@xyflow/react';
import { canvasProps, toEdges, toNodes } from './canvas';
import { build, changeKey, compare, describe, type Change } from './lib/compare';
import { placeRemoved } from './lib/layout';
import type { Flow, Link, Step, Version } from './lib/model';
import type { Status } from './StepNode';

const when = (t: number) => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' });
type Edited = Extract<Change, { type: 'step'; status: 'edited' }>;

export function History({ versions, draft, unsaved, onRestore, onBuild }: { versions: Version[]; draft: Flow; unsaved: number; onRestore: (v: Version) => void; onBuild: (f: Flow, note: string) => void }) {
  const latest = versions.at(-1)!;
  const [from, setFrom] = useState(unsaved ? latest.number : Math.max(1, latest.number - 1));
  const [to, setTo] = useState<number | 'draft'>(unsaved ? 'draft' : latest.number);
  const [preview, setPreview] = useState(false);
  const rf = useReactFlow();
  const before = versions.find((v) => v.number === from)!.flow;
  const after = to === 'draft' ? draft : versions.find((v) => v.number === to)!.flow;
  const cmp = useMemo(() => compare(before, after), [before, after]);
  const [accepted, setAccepted] = useState<Set<string>>(new Set());
  useEffect(() => { setAccepted(new Set(cmp.changes.map(changeKey))); setPreview(false); }, [cmp]);
  const result = useMemo(() => build(before, after, accepted), [before, after, accepted]);

  const canvas = useMemo(() => {
    if (preview) return { nodes: toNodes(result.flow), edges: toEdges(result.flow) };
    const status = new Map<string, Status>(cmp.moved.map((id) => [`step:${id}`, 'moved']));
    const was = new Map<string, string>();
    const goneSteps: Step[] = [], goneLinks: Link[] = [];
    for (const c of cmp.changes) {
      status.set(changeKey(c), c.status);
      if (c.status === 'removed') { if (c.type === 'step') goneSteps.push(c.before); else goneLinks.push(c.before); }
      if (c.type === 'step' && c.status === 'edited' && (c as Edited).fields.includes('label')) was.set(c.id, c.before.label);
    }
    const all: Flow = { steps: [...after.steps, ...placeRemoved(after.steps, goneSteps)], links: [...after.links, ...goneLinks] };
    const off = (key: string) => (status.has(key) && status.get(key) !== 'moved' && !accepted.has(key) ? ' e-off' : '');
    return {
      nodes: toNodes(all, (id) => ({ status: status.get(`step:${id}`) ?? 'same', was: was.get(id) })).map((n) => ({ ...n, className: off(`step:${n.id}`) })),
      edges: toEdges(all, (id) => `e-${status.get(`link:${id}`) ?? 'same'}${off(`link:${id}`)}`),
    };
  }, [cmp, after, preview, result, accepted]);

  const names = (id: string) => [...after.steps, ...before.steps].find((s) => s.id === id)?.label ?? id;
  const words = (c: Change) => describe(c, names).replace(/ → /g, ' to ');
  const find = (c: Change) => {
    const id = c.type === 'step' ? c.id : (c.status === 'removed' ? c.before : c.after).target;
    rf.fitView({ nodes: [{ id }], maxZoom: 1, duration: 300, padding: '60%' });
  };
  const toggle = (k: string) => setAccepted((s) => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n; });
  const opts = [...versions].reverse();

  return (
    <div className="work">
      <section className="canvas" aria-label={preview ? 'Preview of the new version' : 'Changes on the flowchart'}>
        {preview ? <p className="legend"><strong>Preview of v{latest.number + 1}</strong></p>
          : <ul className="legend" aria-label="Key"><li className="added">Added</li><li className="removed">Removed</li><li className="edited">Edited</li><li className="moved">Moved</li></ul>}
        <ReactFlow key={`${from}-${to}`} {...canvasProps} nodes={canvas.nodes} edges={canvas.edges} nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} nodesFocusable={false} edgesFocusable={false}>
          <Background gap={24} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </section>
      <aside className="side">
        <section className="panel">
          <h2>Compare</h2>
          <div className="pair">
            <label className="field"><span>From</span><select value={from} onChange={(e) => setFrom(Number(e.target.value))}>{opts.map((v) => <option key={v.number} value={v.number}>v{v.number}, {when(v.savedAt)}</option>)}</select></label>
            <label className="field"><span>To</span>
              <select value={to} onChange={(e) => setTo(e.target.value === 'draft' ? 'draft' : Number(e.target.value))}>
                {unsaved > 0 && <option value="draft">Unsaved draft</option>}
                {opts.map((v) => <option key={v.number} value={v.number}>v{v.number}, {when(v.savedAt)}</option>)}
              </select>
            </label>
          </div>
          {!cmp.changes.length ? <p className="hint">{versions.length === 1 && !unsaved ? 'This flow has one version. Change something in the editor, then compare it here.' : `These two are the same${cmp.moved.length ? ', apart from steps that were moved' : ''}.`}</p> : (
            <>
              <ul className="changes">
                {cmp.changes.map((c) => {
                  const k = changeKey(c);
                  return (
                    <li key={k} className={accepted.has(k) ? '' : 'off'}>
                      <label><input type="checkbox" checked={accepted.has(k)} onChange={() => toggle(k)} /><span><strong className={c.status}>{words(c).split(' ')[0]}</strong> {words(c).split(' ').slice(1).join(' ')}</span></label>
                      <button className="link" onClick={() => find(c)} aria-label={`Show on the canvas: ${describe(c, names)}`}>Show</button>
                    </li>
                  );
                })}
              </ul>
              <div className="row tight"><button className="link" onClick={() => setAccepted(new Set(cmp.changes.map(changeKey)))}>Accept all</button><button className="link" onClick={() => setAccepted(new Set())}>Reject all</button></div>
              {result.skipped.length > 0 && <p className="warn">{result.skipped.length === 1 ? 'One connection will be left out because a step it joins is not in the new version.' : `${result.skipped.length} connections will be left out because a step they join is not in the new version.`}</p>}
              <label className="switch"><input type="checkbox" checked={preview} onChange={(e) => setPreview(e.target.checked)} /> Preview the result</label>
              <button className="primary" onClick={() => onBuild(result.flow, `Built from v${from} and ${to === 'draft' ? 'the draft' : `v${to}`}, with ${accepted.size} of ${cmp.changes.length} changes`)}>Build v{latest.number + 1}</button>
              <p className="hint">Starts from v{from} and applies the ticked changes.</p>
            </>
          )}
        </section>
        <section className="panel">
          <h2>Versions</h2>
          <ol className="versions" reversed>
            {opts.map((v) => <li key={v.number}><p><strong>v{v.number}</strong> <time>{when(v.savedAt)}</time></p><p>{v.note}</p><button className="link" onClick={() => onRestore(v)}>Open v{v.number} in the editor</button></li>)}
          </ol>
        </section>
      </aside>
    </div>
  );
}
