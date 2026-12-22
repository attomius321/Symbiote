// Compare mode's bar (V13): what Compare will analyze, then Swap (diverged picks, V10c), Clear,
// Cancel, which leaves the mode (V119), and Compare.
import { shortSha, type Comparison, type Pair } from './commits.js';
import { tip } from '../ui/tip.js';
import { Loading } from '../ui/Loading.js';

/** The bar under the rows while compare mode is on. */
export function CompareBar({
  current,
  swapped,
  defaultBranch,
  error,
  picked,
  starting,
  onJump,
  onSwap,
  onClear,
  onCancel,
  onCompare,
}: {
  current: Comparison | null;
  swapped: boolean;
  /** The default branch's name, for why the other pick is the base's side. */
  defaultBranch: string | null;
  /** Why the last comparison could not start. */
  error: string | null;
  /** Whether a commit is picked: Clear is offered. */
  picked: boolean;
  starting: boolean;
  onJump: (row: number) => void;
  onSwap: () => void;
  onClear: () => void;
  onCancel: () => void;
  onCompare: (pair: Pair) => void;
}) {
  return (
    <footer className="compare-bar">
      <CompareLabel
        current={current}
        swapped={swapped}
        defaultBranch={defaultBranch}
        onJump={onJump}
      />
      {error && <span className="error">{error}</span>}
      <span className="compare-buttons">
        {current?.diverged && (
          <button
            type="button"
            className="button secondary"
            {...tip('Compare the other pick from the fork point')}
            onClick={onSwap}
          >
            Swap
          </button>
        )}
        {picked && (
          <button type="button" className="button secondary" onClick={onClear}>
            Clear
          </button>
        )}
        <button
          type="button"
          className="button secondary"
          {...tip('Stop comparing', { keys: 'Esc' })}
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="button"
          className="button compare"
          disabled={!current?.pair || starting}
          {...tip('Compare them', { keys: 'Enter' })}
          onClick={() => current?.pair && onCompare(current.pair)}
        >
          {starting ? <Loading inline>Starting…</Loading> : 'Compare'}
        </button>
      </span>
    </footer>
  );
}

/**
 * What Compare will analyze: the SHAs as code, the words plain. Diverged picks (V10c): the fork
 * point's SHA goes to its row, and a note names the other pick, whose commits since the fork are
 * not in the diff.
 */
function CompareLabel({
  current,
  swapped,
  defaultBranch,
  onJump,
}: {
  current: Comparison | null;
  swapped: boolean;
  /** The default branch's name, for why the other pick is the base's side. */
  defaultBranch: string | null;
  onJump: (row: number) => void;
}) {
  if (!current?.pair) {
    const why = current?.label ?? 'Pick two commits, or one to compare with its parent';
    return (
      <span className="compare-label">
        {current?.finding ? <Loading inline>{why}</Loading> : why}
      </span>
    );
  }
  const { pair, diverged, label } = current;
  const base = shortSha(pair.base);
  const head = shortSha(pair.head);
  const other = diverged && shortSha(diverged.other);
  const why =
    diverged &&
    (swapped
      ? 'Swapped'
      : {
          default: `${other} is on ${defaultBranch ?? 'the default branch'}`,
          head: `${other} is on the branch checked out`,
          older: `${other} is the older pick`,
        }[diverged.by]);
  return (
    <span className="compare-label">
      <span>
        <span className="compare-pair">
          {diverged ? (
            <button
              type="button"
              className="link fork-sha"
              {...tip('Their fork point\nGo to its row')}
              onClick={() => onJump(diverged.forkRow)}
            >
              {base}
            </button>
          ) : (
            base
          )}{' '}
          → {head}
        </span>
        {label.includes(',') && label.slice(label.indexOf(','))}
      </span>{' '}
      {diverged && (
        <span
          className="compare-diverged"
          {...tip(
            `${why}\nThis diff shows what ${head} adds since they forked at ${base}. Swap compares ${other} instead.`,
          )}
        >
          Diverged from {other}: its {diverged.otherCommits} commit
          {diverged.otherCommits === 1 ? '' : 's'} since the fork{' '}
          {diverged.otherCommits === 1 ? 'is' : 'are'} not in this diff
        </span>
      )}
    </span>
  );
}
