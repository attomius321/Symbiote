// Where a new workspace starts from (V33) and its branch: the first group of how it runs (V119).
import type { WorkspaceOptions } from '@symbiote/core';
import { Group, Row } from '../ui/Group.js';
import { FailedIcon, ShuffleIcon } from '../ui/icons.js';
import { shortSha } from '../history/commits.js';
import { tip } from '../ui/tip.js';
import type { BriefForm } from './brief.js';
import type { RunChoices } from './run-choices.js';
import { StartFrom } from './StartFrom.js';

/**
 * Where it starts: a branch at its tip, or the row's commit `at`; the branch, named after the title until
 * edited, and where its worktree goes.
 */
export function StartSource({
  options,
  at,
  base,
  run,
  choose,
  setOnCommit,
  form,
  edit,
  branch,
  problem,
}: {
  options: Pick<WorkspaceOptions, 'branches' | 'worktrees'>;
  at: string | undefined;
  base: { sha: string; from?: string };
  run: RunChoices;
  choose: (next: RunChoices) => void;
  /** The row's commit picked (no branch), or a branch. */
  setOnCommit: (onCommit: boolean) => void;
  form: BriefForm;
  edit: (next: BriefForm) => void;
  branch: string;
  problem: string | null;
}) {
  const folder = options.worktrees.replace('<branch>', branch.replaceAll('/', '-'));
  const wrong = form.title.trim() !== '' && problem !== null;
  return (
    <Group
      title="Source"
      note={
        wrong && (
          <p id="start-branch-wrong" className="start-said error">
            <FailedIcon />
            <span>{problem}</span>
          </p>
        )
      }
    >
      <Row name="Start from" id="start-from-label" control="start-from">
        <StartFrom
          id="start-from"
          labelId="start-from-label"
          branches={options.branches}
          at={at}
          value={base.from ?? ''}
          onPick={(name) => {
            setOnCommit(name === '');
            if (name !== '') choose({ ...run, from: name });
          }}
        />
      </Row>
      <Row name="Branch" control="start-branch" className="start-branch">
        {form.branch !== null && (
          <button
            type="button"
            className="icon-button plain"
            aria-label="Name it after the title"
            {...tip('Name it after the title')}
            onClick={() => edit({ ...form, branch: null })}
          >
            <ShuffleIcon />
          </button>
        )}
        <input
          id="start-branch"
          className="field"
          type="text"
          aria-label="Branch name"
          autoComplete="off"
          value={branch}
          spellCheck={false}
          aria-invalid={wrong}
          aria-describedby={wrong ? 'start-branch-wrong' : 'start-base'}
          {...tip(
            `Will be created from ${base.from ? `${base.from} at` : 'the commit'} ${shortSha(base.sha)} as ${branch}\nIts worktree: ${folder}`,
            { code: true },
          )}
          onChange={(event) => edit({ ...form, branch: event.target.value })}
        />
        {/* Where it starts, for screen readers: the field's tip says it to the pointer. */}
        <span id="start-base" className="start-base">
          Will be created from {base.from ? `${base.from} at` : 'the commit'} {shortSha(base.sha)}{' '}
          as {branch}
        </span>
      </Row>
    </Group>
  );
}
