import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { Kind } from './lib/model';

export type Status = 'added' | 'removed' | 'edited' | 'moved' | 'same';
export type StepData = { label: string; kind: Kind; status?: Status; was?: string };
export type StepNodeType = Node<StepData, 'step'>;

const TAG: Partial<Record<Status, string>> = { added: 'Added', removed: 'Removed', edited: 'Edited', moved: 'Moved' };

export function StepNode({ data, selected }: NodeProps<StepNodeType>) {
  return (
    <div className={`node ${data.kind} ${data.status ?? ''} ${selected ? 'sel' : ''}`}>
      {data.kind !== 'start' && <Handle type="target" position={Position.Top} />}
      {data.status && TAG[data.status] && <span className="ntag">{TAG[data.status]}</span>}
      {data.was && <span className="was">{data.was}</span>}
      <span className="nlabel">{data.label || 'Untitled step'}</span>
      {data.kind !== 'end' && <Handle type="source" position={Position.Bottom} />}
    </div>
  );
}
