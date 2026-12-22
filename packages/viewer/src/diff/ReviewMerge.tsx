// Whether the reviewed branch merges, and merging it (V17, V26a; V119): in the panel that finishes
// the review.
import { useEffect, useState, type ReactNode } from 'react';
import type { BranchMerge } from '@symbiote/core';
import { DoneIcon, WarningIcon } from '../ui/icons.js';
import { Loading } from '../ui/Loading.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';
import { MergeChoices } from '../workspaces/MergeButton.js';
import { mergeState, mergeTip } from '../workspaces/merges.js';
import { useMergeInto, type MergeInto } from '../workspaces/useMergeInto.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { checkMerge } from './comments.js';
import { openInEditor } from './open.js';

export type MergeAnswer = BranchMerge | { failed: string };

/** Whether the branch merges cleanly into the default one (V17); null while git works on it. */
export function useMergeCheck(asked: boolean): MergeAnswer | null {
  const [merge, setMerge] = useState<MergeAnswer | null>(null);
  useEffect(() => {
    if (!asked) return;
    let live = true;
    checkMerge()
      .then((result) => live && result && setMerge(result))
      .catch((error: unknown) => live && setMerge({ failed: (error as Error).message }));
    return () => {
      live = false;
    };
  }, [asked]);
  return merge;
}

/**
 * That answer in a line; with conflicts, each file on its own: its name, its folder, a click opens it
 * in VS Code. The merger agent gets them (V26c, decision 142).
 */
export function MergeCheck({
  answer,
  into,
  canOpen,
}: {
  answer: MergeAnswer | null;
  into: string;
  canOpen: boolean;
}) {
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  if (!answer) {
    return (
      <Loading className="merge-check merge-checking">
        Checking whether it merges into {into}…
      </Loading>
    );
  }
  if ('failed' in answer || 'error' in answer) {
    return (
      <p className="merge-check">
        <WarningIcon />
        <span>Could not check the merge: {'failed' in answer ? answer.failed : answer.error}</span>
      </p>
    );
  }
  if ('clean' in answer) {
    return (
      <p className="merge-check merge-check-clean">
        <DoneIcon />
        <span>Merges cleanly into {answer.into}.</span>
      </p>
    );
  }
  const open = (file: string) =>
    void openInEditor({ side: 'head', file, line: 1, column: 1 }).then((opened) =>
      setNote(
        opened.ok
          ? { text: `Opened ${file} in VS Code`, error: false }
          : { text: opened.error, error: true },
      ),
    );
  return (
    <div className="merge-check conflicts">
      <WarningIcon />
      <div>
        <p className="merge-check-head">
          Conflicts with {answer.into} in {plural(answer.conflicts.length, 'file')}. The merger
          agent gets them, and you review its resolution before it lands.
        </p>
        <ul className="merge-files">
          {answer.conflicts.map((path) => {
            const slash = path.lastIndexOf('/');
            const words = (
              <>
                <span className="merge-file">{path.slice(slash + 1)}</span>
                {slash > 0 && <span className="merge-dir">{path.slice(0, slash)}</span>}
              </>
            );
            return (
              <li key={path}>
                {canOpen ? (
                  <button
                    type="button"
                    aria-label={`Open ${path} in VS Code`}
                    {...tip(`Open ${path} in VS Code`)}
                    onClick={() => open(path)}
                  >
                    {words}
                  </button>
                ) : (
                  words
                )}
              </li>
            );
          })}
        </ul>
        {canOpen && (
          <p className={`open-note${note?.error ? ' open-error' : ''}`} role="status">
            {note?.text}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Merging an approved branch (V26a): where it goes and how it lands, preselected, and the button
 * that queues it; once queued, how it goes and its page, and that it landed (V119): another branch
 * can take it still. `before`: what is said until it is queued; `children`: what else follows an
 * approval.
 */
export function MergeNow({
  branch,
  head,
  before,
  children,
}: {
  branch: string;
  /** The commit reviewed: one that landed before it says nothing of it. */
  head: string;
  before: ReactNode;
  children: ReactNode;
}) {
  const { queued, into, reading } = useMergeInto(branch);
  const { merges } = useWorkspaces();
  const [again, setAgain] = useState(false);
  const landed = merges?.merges.find(
    (e) => e.branch === branch && e.head === head && e.state === 'landed',
  );
  const entry = queued ?? (again ? undefined : landed);
  const state = entry && mergeState(entry);
  const choose = entry ? null : into;
  // One order whatever it says, so that `children` keep what they said of a press. Until it is known
  // where the branch can go, nothing stands where the choices will.
  return (
    <>
      {state ? (
        <p className={`merge-control merge-tone-${state.tone}`} role="status">
          {state.text}
        </p>
      ) : (
        before
      )}
      {choose && <MergeChoices into={choose} />}
      {(entry || !reading) && children}
      {entry ? (
        <div className="finish-foot">
          <span className="finish-drafted">
            {entry === landed && into && into.targets.branches.length > 1 && (
              <button type="button" className="link" onClick={() => setAgain(true)}>
                Merge into another branch
              </button>
            )}
          </span>
          <a className="button secondary" href={`/?merge=${encodeURIComponent(branch)}`}>
            Show the Merge
          </a>
        </div>
      ) : (
        choose && <MergeFoot into={choose} />
      )}
    </>
  );
}

/** The button that queues it, once it can be asked for. */
function MergeFoot({ into }: { into: MergeInto }) {
  const { targets, target, strategy, cannot, busy, merge } = into;
  return (
    <div className="finish-foot">
      <span className="finish-drafted" />
      <button
        type="button"
        className="button"
        disabled={busy || cannot !== null}
        {...tip(cannot ?? mergeTip(targets, target, strategy), cannot ? { tone: 'warn' } : {})}
        onClick={merge}
      >
        Merge into {target}
      </button>
    </div>
  );
}
