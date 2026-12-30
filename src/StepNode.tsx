import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { Kind } from './lib/model';

export type Status = 'added' | 'removed' | 'edited' | 'moved' | 'same';
export type StepData = { label: string; kind: Kind; status?: Status; was?: string; route?: 'now' | 'been' | 'not-yet'; issue?: boolean };
export type StepNodeType = Node<StepData, 'step'>;

const TAG: Partial<Record<Status, string>> = { added: 'Added', removed: 'Removed', edited: 'Edited', moved: 'Moved' };

/** Which step is being renamed on the canvas. Null where flows are read-only. */
export const Rename = createContext<{ id: string | null; open: (id: string) => void; done: (id: string, label: string | null) => void } | null>(null);

function Input({ label, onDone }: { label: string; onDone: (label: string | null) => void }) {
  const [text, setText] = useState(label);
  const ref = useRef<HTMLInputElement>(null);
  // A new step stays hidden until it has been measured, and a hidden input can't take focus, so wait for it.
  useEffect(() => {
    let frame = 0;
    const focus = (tries: number) => { ref.current?.focus(); if (document.activeElement !== ref.current && tries) frame = requestAnimationFrame(() => focus(tries - 1)); };
    focus(30);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <input ref={ref} className="nodrag nrename" aria-label="Step text" value={text} maxLength={200}
      onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={() => onDone(text)}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') onDone(text); if (e.key === 'Escape') onDone(null); }} />
  );
}

export function StepNode({ id, data, selected }: NodeProps<StepNodeType>) {
  const rename = useContext(Rename);
  return (
    <div className={`node ${data.kind} ${data.status ?? ''} ${data.route ?? ''} ${selected ? 'sel' : ''}`} onDoubleClick={() => rename?.open(id)}>
      {data.kind !== 'start' && <Handle type="target" position={Position.Top} />}
      {data.status && TAG[data.status] && <span className="ntag">{TAG[data.status]}</span>}
      {data.issue && <span className="ntag issue">Check</span>}
      {data.was && <span className="was">{data.was}</span>}
      {rename?.id === id ? <Input label={data.label} onDone={(l) => rename.done(id, l)} /> : <span className="nlabel">{data.label || 'Untitled step'}</span>}
      {data.kind !== 'end' && <Handle type="source" position={Position.Bottom} />}
    </div>
  );
}
