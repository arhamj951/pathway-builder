import { useEffect, useMemo, useState } from 'react';
import { Background, Controls, ReactFlow, useReactFlow } from '@xyflow/react';
import { canvasProps, toEdges, toNodes } from './canvas';
import type { Flow } from './lib/model';
import { begin, follow, type Walk } from './lib/walk';

export function WalkThrough({ flow }: { flow: Flow }) {
  const [walk, setWalk] = useState<Walk | null>(() => begin(flow));
  const rf = useReactFlow();
  const w = useMemo(() => (walk ? follow(flow, walk) : null), [flow, walk]);
  const at = w?.at;

  useEffect(() => {
    if (!at || !walk?.taken.length) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    rf.setCenter(at.x, at.y + 60, { zoom: Math.max(0.9, rf.getZoom()), duration: calm ? 0 : 450 });
  }, [at?.id, walk?.taken.length]);

  if (!walk || !w || !at) return <div className="work"><section className="canvas"><p className="blank">Add some steps first, then walk through them here.</p></section></div>;

  const been = new Set(w.route.map((r) => r.step.id));
  const used = new Set(w.used.map((l) => l.id));
  const nodes = toNodes(flow, (id) => ({ route: id === at.id ? 'now' : been.has(id) ? 'been' : 'not-yet' }));
  const edges = toEdges(flow, (id) => (used.has(id) ? 'e-used' : 'e-same')).map((e) => ({ ...e, animated: e.id === w.used.at(-1)?.id }));
  const take = (id: string) => setWalk({ ...walk, taken: [...w.used.map((l) => l.id), id] });

  return (
    <div className="work">
      <section className="canvas" aria-label="Your route on the flowchart">
        <ReactFlow {...canvasProps} nodes={nodes} edges={edges} nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} nodesFocusable={false} edgesFocusable={false}>
          <Background gap={24} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </section>
      <aside className="side">
        <section className="panel now-panel">
          <div key={walk.taken.length} className="now-card" aria-live="polite">
            <p className="hint">{w.choices.length ? `Step ${w.route.length + 1}` : at.kind === 'end' ? `Finished in ${w.route.length + 1} steps` : 'This route stops here'}</p>
            <h2>{at.label || 'Untitled step'}</h2>
          </div>
          {w.choices.length > 0 ? (
            <div className="answers">
              {w.choices.map((l) => <button key={l.id} className="primary" onClick={() => take(l.id)}>{l.label || (w.choices.length === 1 ? 'Next step' : flow.steps.find((s) => s.id === l.target)?.label || 'Untitled step')}</button>)}
            </div>
          ) : at.kind !== 'end' && <p className="hint">Nothing is connected after this step. You can fix that in the editor.</p>}
          <div className="row">
            <button disabled={!w.used.length} onClick={() => setWalk({ ...walk, taken: w.used.slice(0, -1).map((l) => l.id) })}>Go back</button>
            <button disabled={!w.used.length} onClick={() => { setWalk(begin(flow)); setTimeout(() => rf.fitView({ padding: '6%', maxZoom: 1.1, duration: 300 }), 30); }}>Start again</button>
          </div>
        </section>
        {w.route.length > 0 && (
          <section className="panel">
            <h2>Your route</h2>
            <ol className="route">{w.route.map((r, i) => <li key={i}>{r.step.label || 'Untitled step'}{r.answer && <strong> {r.answer}</strong>}</li>)}</ol>
          </section>
        )}
      </aside>
    </div>
  );
}
