// Hive's Live: the details of the picked group, participant or Hive (V112d, decisions 1174–1175;
// V119), in the words of `live-card.ts`, drawn by the engine's `LivePicked`. A group's read its
// records for the step shown — its activity, Hive's detail, its review's log — while they show; a
// forming group's, its classification.
import { useEffect, useMemo, useState } from 'react';
import type { IssueRecord, LiveShared, LiveStation } from '@symbiote/core';
import { classificationAddress } from '../issues/classification.js';
import { useTools } from '../workspaces/activity/api.js';
import { useReviewLines } from '../workspaces/RunLog.js';
import { useHiveDetail } from '../workspaces/useHiveDetail.js';
import { liveCard, liveCardReads, liveFormingRead, type LiveCardInput } from './live-card.js';
import type { LiveDetailsAt } from './LiveFrame.js';
import { LivePicked } from './LivePicked.js';

/**
 * A forming group's classification, as the Issues page reads it (V112e, decision 1184): read once
 * while its details show; null until read, or with none.
 */
function useClassification(issue: number | null): IssueRecord | null {
  const [read, setRead] = useState<{ issue: number; record: IssueRecord | null } | null>(null);
  useEffect(() => {
    if (issue === null) return;
    let live = true;
    void fetch(classificationAddress(issue))
      .then(async (response) => (response.ok ? ((await response.json()) as IssueRecord) : null))
      .catch(() => null)
      .then((record) => live && setRead({ issue, record }));
    return () => {
      live = false;
    };
  }, [issue]);
  return read && read.issue === issue ? read.record : null;
}

export interface LiveDetailsProps extends Omit<
  LiveDetailsAt<LiveShared, LiveStation, 'hive'>,
  'pick'
> {
  /** What the words are made of: the pick, the parts' words, the wires and the page's clock. */
  input: Omit<LiveCardInput, 'tools' | 'detail' | 'review' | 'classification'>;
  /** What makes a group's records read again: the workspace list's read. */
  version: unknown;
}

/** The details: see the file's head. */
export function LiveDetails({ input, version, onPick, onClose, onJumps }: LiveDetailsProps) {
  const { pick } = input;
  const workspace =
    pick.kind === 'group'
      ? input.workspaces.find((w) => w.branch === pick.key && w.hive)
      : undefined;
  const branch = workspace?.branch ?? '';
  const { detail } = useHiveDetail(branch, version, workspace !== undefined);
  // A detail read for another group is not this one's.
  const own = detail && detail.branch === branch ? detail : null;
  const reads = liveCardReads(input, own);
  const tools = useTools(branch, version, reads?.tools === true);
  const review = useReviewLines(branch, reads?.log);
  const classification = useClassification(liveFormingRead(input));
  const card = useMemo(
    () =>
      liveCard({
        ...input,
        detail: own,
        ...(reads?.tools ? { tools: tools?.tools ?? null } : {}),
        ...(reads?.log ? { review } : {}),
        classification,
      }),
    [input, own, reads?.tools, reads?.log, tools, review, classification],
  );
  useEffect(() => onJumps(card.jumps), [card.jumps, onJumps]);
  return <LivePicked card={card} onPick={onPick} {...(onClose ? { onClose } : {})} />;
}
