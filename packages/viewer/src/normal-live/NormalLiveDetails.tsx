// Normal mode's Live: the details of the picked workspace, participant or You (V117c, decision 1245;
// V119), in the words of `normal-card.ts`, drawn by the engine's `LivePicked`. A workspace's read its
// thread, and its calls while its agent works, only while they show.
import { useEffect, useMemo } from 'react';
import type { LiveDetailsAt } from '../live/LiveFrame.js';
import { LivePicked } from '../live/LivePicked.js';
import type { NormalShared, NormalStation } from '@symbiote/core';
import { useTools } from '../workspaces/activity/api.js';
import { useThread } from '../workspaces/ThreadTab.js';
import { normalCard, normalCardReads, type NormalCardInput } from './normal-card.js';

export interface NormalLiveDetailsProps extends Omit<
  LiveDetailsAt<NormalShared, NormalStation, 'you'>,
  'pick'
> {
  input: Omit<NormalCardInput, 'thread' | 'tools'>;
  /** What makes a workspace's records read again: the workspace list's read. */
  version: unknown;
}

/** The details: see the file's head. */
export function NormalLiveDetails(props: NormalLiveDetailsProps) {
  const reads = normalCardReads(props.input);
  return reads ? (
    <WorkspaceDetails {...props} branch={reads.branch} calls={reads.tools} />
  ) : (
    <Details {...props} thread={null} tools={null} />
  );
}

/** A workspace's: its thread, and its calls while it works, read while they show. */
function WorkspaceDetails(props: NormalLiveDetailsProps & { branch: string; calls: boolean }) {
  const [thread] = useThread(props.branch, props.version);
  const tools = useTools(props.branch, props.version, props.calls);
  return (
    <Details
      {...props}
      thread={thread && typeof thread !== 'string' ? thread.entries : null}
      tools={props.calls ? (tools?.tools ?? null) : null}
    />
  );
}

function Details({
  input,
  onPick,
  onClose,
  onJumps,
  thread,
  tools,
}: NormalLiveDetailsProps & Pick<NormalCardInput, 'thread' | 'tools'>) {
  const card = useMemo(() => normalCard({ ...input, thread, tools }), [input, thread, tools]);
  useEffect(() => onJumps(card.jumps), [card.jumps, onJumps]);
  return <LivePicked card={card} onPick={onPick} {...(onClose ? { onClose } : {})} />;
}
