// Merging a branch into another (V26a, decision 149; V67): what the toolbar's button and a review's
// Merge section share: where it can go, how it lands, whether it can, and the asking.
import { useEffect, useState } from 'react';
import type { MergeEntry, MergeStrategy, MergeTargets } from '@symbiote/core';
import { getJson, postJson } from '../ui/http.js';
import { fastForwardBlocked } from './merges.js';
import { reloadWorkspaces, useWorkspaces } from './useWorkspaces.js';

/** A merge that can be asked for: the branch it goes into and how, both the person's to change. */
export interface MergeInto {
  targets: MergeTargets;
  target: string;
  strategy: MergeStrategy;
  /** A fast-forward the target cannot take: why. */
  cannot: string | null;
  busy: boolean;
  error: string | null;
  pickTarget: (target: string) => void;
  pickStrategy: (strategy: MergeStrategy) => void;
  merge: () => void;
}

/**
 * `queued`, its entry once it is in the merge queue; `into`, what can be asked for, null while it is
 * read for the first time (`reading`) and where its last verdict does not approve its tip.
 */
export function useMergeInto(branch: string): {
  queued: MergeEntry | undefined;
  into: MergeInto | null;
  reading: boolean;
} {
  const { merges } = useWorkspaces();
  const [targets, setTargets] = useState<MergeTargets | null>();
  const [into, setInto] = useState<string | null>(null);
  const [how, setHow] = useState<MergeStrategy | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const queued = merges?.merges.find((e) => e.branch === branch && e.state !== 'landed');
  // Read again when the queue changes: a landed or removed entry offers Merge again.
  const version = merges?.merges.map((e) => `${e.id}:${e.state}`).join() ?? '';
  useEffect(() => {
    let live = true;
    getJson<MergeTargets>(`/api/merges/targets?branch=${encodeURIComponent(branch)}`)
      .then((found) => live && setTargets(found))
      .catch(() => live && setTargets(null));
    return () => {
      live = false;
    };
  }, [branch, version]);
  if (queued || !targets || targets.blocked || !targets.head || targets.branches.length === 0) {
    return { queued, into: null, reading: !queued && targets === undefined };
  }
  const target = into ?? targets.into ?? targets.branches[0] ?? '';
  const strategy = how ?? targets.strategy;
  return {
    queued,
    reading: false,
    into: {
      targets,
      target,
      strategy,
      cannot: strategy === 'fast-forward' ? fastForwardBlocked(targets, branch, target) : null,
      busy,
      error,
      pickTarget: setInto,
      pickStrategy: setHow,
      merge: () => {
        setBusy(true);
        setError(null);
        postJson<MergeEntry>('/api/merges', { branch, into: target, strategy })
          .then(() => reloadWorkspaces())
          .catch((e: unknown) => setError((e as Error).message))
          .finally(() => setBusy(false));
      },
    },
  };
}
