// A workspace's inspector (V119, decision 1254; V29d's changes, V89's side card): where it is, a Hive
// run's spend, what its branch changed, its brief and its agent.
import { Fragment } from 'react';
import type {
  ThreadEntry,
  WorkspaceChanges,
  WorkspaceHiveDetail,
  WorkspaceShell,
} from '@symbiote/core';
import { Inspector, type InspectorState } from '../ui/Inspector.js';
import { StepList } from '../ui/StepList.js';
import { tip } from '../ui/tip.js';
import { listTime } from '../ui/when-words.js';
import { ChangesSections } from './ChangesPanel.js';
import { useSecondsWhile } from './clock.js';
import { hiveEnded, hiveProgress } from './hive-progress.js';
import { agentFacts, hiveFacts, spendWords, type Fact } from './workspace-facts.js';
import type { WorkspaceRow } from './workspace-groups.js';
import { planTimes, progressRows, type StepsModel } from './workspace-steps.js';
import { briefFirst } from './workspace-words.js';

function Facts({ facts }: { facts: readonly Fact[] }) {
  return (
    <dl className="fact-list">
      {facts.map(({ name, value, tip: more, bad, code }) => (
        <Fragment key={name}>
          <dt>{name}</dt>
          <dd
            className={[bad && 'error', code && 'mono'].filter(Boolean).join(' ') || undefined}
            {...tip(more)}
          >
            {value}
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

/** What a Hive run spent of its budget, ticking its time while it runs. */
function Spend({
  detail,
  created,
  landed,
}: {
  detail: WorkspaceHiveDetail;
  created: string;
  landed: string | undefined;
}) {
  const stopped = hiveEnded(detail);
  const ended = landed ?? stopped;
  const now = useSecondsWhile(ended === undefined && detail.spend !== undefined);
  if (!detail.spend) return null;
  const words = spendWords(detail.spend, {
    created,
    now: now || Date.now(),
    ...(ended ? { ended, end: landed ? 'landed' : 'its stop' } : {}),
  });
  return (
    <section className="inspector-section" aria-label="Spend">
      <h2 className="section-head">Spend</h2>
      <p className="spend-line">
        {words.total}
        <span className="muted">{words.budget ? `of ${words.budget}` : 'No budget'}</span>
      </p>
      {words.share !== undefined && (
        <div
          className={words.share >= 1 ? 'gauge tone-full' : 'gauge plain'}
          role="meter"
          aria-label="Spent of the budget"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, Math.round(words.share * 100))}
        >
          <i style={{ width: `${words.share * 100}%` }} />
        </div>
      )}
      <p className="muted small">{words.about}</p>
    </section>
  );
}

export function WorkspaceInspector({
  state,
  row,
  steps,
  detail,
  landed,
  entries,
  changes,
  planWaits,
  approval,
  shells,
  nucleus,
  onPicked,
  onSaid,
}: {
  state: InspectorState;
  row: WorkspaceRow;
  steps: StepsModel;
  /** Hive's record of it, once read; null for a workspace it does not drive. */
  detail: WorkspaceHiveDetail | null;
  /** When Hive landed it. */
  landed: string | undefined;
  entries: readonly ThreadEntry[];
  changes: WorkspaceChanges | string | null;
  /** A plan waits for the person's OK. */
  planWaits: boolean;
  /** The approval of its tip in full: who gave it, where it merged. */
  approval: string | undefined;
  shells: readonly WorkspaceShell[];
  nucleus: string;
  /** What it is reviewed against was picked: the changes are read again. */
  onPicked: () => void;
  onSaid: (words: string, error?: boolean) => void;
}) {
  const { workspace } = row;
  const into = workspace.from ?? 'its branch';
  const doing = workspace.activity?.doing;
  const brief = briefFirst(workspace.brief);
  const times = workspace.planFirst ? planTimes(entries) : {};
  const rows = detail
    ? hiveProgress(steps, detail, { into, commits: workspace.ahead })
    : progressRows(steps, {
        into,
        commits: workspace.ahead,
        planned: times.planned && listTime(times.planned, Date.now()),
        answered: times.answered && listTime(times.answered, Date.now()),
        approval,
      });
  return (
    // The terminal beside it keeps 480 px, about 55 columns (V34).
    <Inspector state={state} label="Inspector" className="workspace-inspector" room={480}>
      <section className="inspector-section" aria-label="Progress">
        <h2 className="section-head">
          Progress
          {workspace.hive && (
            <span className="end muted">
              Round {workspace.hive.round} of {workspace.hive.rounds}
            </span>
          )}
        </h2>
        <StepList label="Its steps" steps={rows} />
      </section>
      {detail && <Spend detail={detail} created={workspace.created} landed={landed} />}
      <ChangesSections
        branch={workspace.branch}
        changes={changes}
        planned={planWaits}
        editing={doing && 'tool' in doing ? doing.subject : undefined}
        onPicked={onPicked}
        onSaid={onSaid}
      />
      {brief && (
        <section className="inspector-section" aria-label="Brief">
          <h2 className="section-head">Brief</h2>
          <p className="inspector-words">{brief}</p>
        </section>
      )}
      <section className="inspector-section" aria-label="Agent">
        <h2 className="section-head">Agent</h2>
        <Facts
          facts={[
            ...agentFacts(workspace, { nucleus, shells }),
            ...(detail ? hiveFacts(detail) : []),
          ]}
        />
      </section>
    </Inspector>
  );
}
