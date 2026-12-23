import { useCallback, useRef, useState } from 'react';
import type { MergeStrategy } from '@symbiote/core';
import { mergeTip } from './merges.js';
import { useMergeInto, type MergeInto } from './useMergeInto.js';
import { glassRim } from '../ui/glass-rim.js';
import { ChevronIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import { useDismiss } from '../ui/useDismiss.js';

/**
 * Merge into main ▾ (V26a, V67; V119): one button that says where it merges, on a workspace's toolbar
 * and on the Overview; its arrow opens what can be changed: the branch, and how it lands. Nothing
 * while its last verdict does not approve its tip; once queued, the merge says how it goes.
 */
export function MergeButton({ branch, primary = false }: { branch: string; primary?: boolean }) {
  const { into } = useMergeInto(branch);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);
  if (!into) return null;
  const { targets, target, strategy, cannot, busy, error, merge } = into;
  const kind = primary ? 'button' : 'button secondary';
  return (
    <div className="split-button merge-button" ref={box}>
      <button
        type="button"
        className={kind}
        disabled={busy || cannot !== null}
        {...tip(cannot ?? mergeTip(targets, target, strategy), cannot ? { tone: 'warn' } : {})}
        onClick={() => {
          close();
          merge();
        }}
      >
        <span>
          Merge<span className="merge-into"> into {target}</span>
        </span>
      </button>
      <button
        type="button"
        className={`${kind} split-more`}
        aria-label="How it merges"
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={busy}
        onClick={() => setOpen((o) => !o)}
      >
        <ChevronIcon open />
      </button>
      {(open || error) && (
        <div className="over split-pop" role="dialog" aria-label="How it merges" ref={glassRim}>
          <MergeChoices into={into} />
        </div>
      )}
    </div>
  );
}

/**
 * What can be changed of a merge: the branch it goes into, and how it lands; why it cannot, or what
 * went wrong. In the button's pop-over, and in the panel that finishes a review.
 */
export function MergeChoices({ into }: { into: MergeInto }) {
  const { targets, target, strategy, cannot, busy, error, pickTarget, pickStrategy } = into;
  return (
    <div className="merge-choices">
      <label>
        <span>Into</span>
        <select
          aria-label="Branch to merge into"
          value={target}
          disabled={busy}
          onChange={(event) => pickTarget(event.target.value)}
        >
          {targets.branches.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Lands</span>
        <select
          aria-label="How it lands"
          value={strategy}
          disabled={busy}
          onChange={(event) => pickStrategy(event.target.value as MergeStrategy)}
        >
          <option value="merge">With a merge commit</option>
          <option value="fast-forward">By fast-forward</option>
        </select>
      </label>
      {cannot && <p className="muted">{cannot}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
