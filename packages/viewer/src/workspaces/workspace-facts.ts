// The inspector's facts of a workspace (V119; V93's side card, V92's Run): its agent and what it runs
// on, when it started and through what; for a Hive workspace who reviews it, where it lands and what it
// spent. Pure: `test/workspace-facts.test.ts`.
import type {
  HiveSpend,
  WorkspaceHiveDetail,
  WorkspaceShell,
  WorkspaceSummary,
} from '@symbiote/core';
import { clockWords } from '../ui/clock-words.js';
import { listTime } from '../ui/when-words.js';
import { plural } from '../ui/plural.js';
import { costWords, requestKind } from './hive-rounds.js';
import { modelName, ranOn, runsOnWords, viaName } from './run-choices.js';
import { hm, short } from './run-words.js';
import { shellName } from './shells.js';
import { sentence } from './workspace-steps.js';
import { AGENT_NAMES } from './workspaces.js';

/** A line of the inspector's facts: a name, its value, and the rest in a tip. */
export interface Fact {
  name: string;
  value: string;
  tip?: string;
  /** Something is wrong with it. */
  bad?: true;
  /** A program's name, set as the terminal writes it. */
  code?: true;
}

/** Its agent, its model and level, when it started, and the programs its shells run. */
export function agentFacts(
  workspace: Pick<WorkspaceSummary, 'agent' | 'branch' | 'created' | 'kind' | 'planFirst' | 'via'>,
  { nucleus, shells = [] }: { nucleus: string; shells?: readonly WorkspaceShell[] },
): Fact[] {
  const { agent, branch, kind, via } = workspace;
  const runs = ranOn(agent);
  const tip = runsOnWords(agent)?.tip;
  const started = [
    listTime(workspace.created, Date.now()),
    workspace.planFirst ? 'plan first' : null,
    via ? `by ${viaName(via, nucleus)}` : null,
  ].filter((part) => part !== null);
  return [
    ...(agent.kind ? [{ name: 'Agent', value: AGENT_NAMES[agent.kind] }] : []),
    ...(runs
      ? [
          { name: 'Model', value: runs.model, ...(tip ? { tip } : {}) },
          { name: 'Effort', value: runs.effort, ...(tip ? { tip } : {}) },
        ]
      : []),
    { name: 'Started', value: started.join(', ') },
    // Its branch's name says it for the ones Symbiote named.
    ...(kind && !branch.startsWith(`${kind}/`) ? [{ name: 'Kind', value: sentence(kind) }] : []),
    ...shells.flatMap((shell) =>
      shell.running
        ? [{ name: shellName(shell.number), value: shell.running, code: true as const }]
        : [],
    ),
  ];
}

/** What a Hive workspace adds: its reviewer, how it lands, what was pushed. */
export function hiveFacts(detail: WorkspaceHiveDetail): Fact[] {
  const review = detail.reviews.at(-1);
  const { pushed } = detail;
  return [
    ...(review?.model
      ? [
          {
            name: 'Reviewer',
            value: [modelName(review.model), review.effort].filter(Boolean).join(', '),
          },
        ]
      : []),
    {
      name: 'Lands by',
      value: detail.request ? sentence(requestKind(detail.request)) : 'The merge queue',
    },
    ...(pushed
      ? [
          pushed.ok
            ? { name: 'Pushed', value: `${short(pushed.sha)}, ${hm(pushed.at)}` }
            : { name: 'Pushed', value: 'Refused', bad: true as const },
        ]
      : []),
  ];
}

/** Hive's spend: the total, its budget, and who spent it over how long. */
export function spendWords(
  spend: HiveSpend,
  { created, ended, end, now }: { created: string; ended?: string; end?: string; now: number },
): { total: string; budget?: string; share?: number; about: string } {
  const { budget, reviewed } = spend;
  const who = [
    spend.writer === undefined ? 'Writer not read' : `Writer ${costWords(spend.writer)}`,
    reviewed > 0
      ? `${reviewed === 1 ? 'one review' : plural(reviewed, 'review')} ${costWords(spend.reviews)}`
      : 'no review yet',
  ].join(', ');
  const time = clockWords((ended ? Date.parse(ended) : now) - Date.parse(created));
  return {
    total: costWords(spend.total),
    ...(budget === undefined
      ? {}
      : { budget: costWords(budget), share: Math.min(1, budget > 0 ? spend.total / budget : 1) }),
    about: `${who}. ${time} ${ended ? `from the brief to ${end ?? 'its end'}` : 'since the brief'}`,
  };
}
