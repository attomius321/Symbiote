import type { MergeStrategy } from '@symbiote/core';
import { mergeState, mergeTip } from './merges.js';
import { useMergeInto } from './useMergeInto.js';
import { AlertIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';

/**
 * Merge into ▾ (V26a, decision 149): offered when the branch's last verdict approves and its tip
 * is the approved commit; the target preselected (the branch it is reviewed against, V65; its
 * `from`, the verdict's `into`, the default branch) and any other branch to pick; how it lands,
 * with a merge commit or by fast-forward (V67, `merge.strategy` preselected), a fast-forward the
 * target cannot take said and not offered. Once queued, the entry's state instead. In a review's
 * Merge section (V76) the button beside the two dropdowns stacked; on a workspace's toolbar and the
 * Overview, `MergeButton`.
 */
export function MergeControl({ branch }: { branch: string }) {
  const { queued, into } = useMergeInto(branch);
  if (queued) {
    const { text, tone } = mergeState(queued);
    return (
      <p className={`merge-control merge-tone-${tone}`} role="status">
        {text}
      </p>
    );
  }
  if (!into) return null;
  const { targets, target, strategy, cannot, busy, error, pickTarget, pickStrategy, merge } = into;
  return (
    <div className="merge-control">
      <button
        type="button"
        className="button"
        disabled={busy || cannot !== null}
        {...tip(mergeTip(targets, target, strategy))}
        onClick={merge}
      >
        Merge into
      </button>{' '}
      <select
        className="merge-control-target"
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
      </select>{' '}
      <select
        className="merge-control-how"
        aria-label="How it lands"
        value={strategy}
        disabled={busy}
        onChange={(event) => pickStrategy(event.target.value as MergeStrategy)}
      >
        <option value="merge">with a merge commit</option>
        <option value="fast-forward">by fast-forward</option>
      </select>
      {/* An icon in the workspace's one-row head (words there wrapped it); why in its tip. */}
      {cannot && (
        <span
          className="merge-control-why"
          role="img"
          aria-label={`${target} cannot fast-forward`}
          tabIndex={0}
          {...tip(cannot, { tone: 'warn' })}
        >
          <AlertIcon />
        </span>
      )}
      {error && (
        <span className="error" role="alert">
          {' '}
          {error}
        </span>
      )}
    </div>
  );
}
