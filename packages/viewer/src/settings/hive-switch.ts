// What turning Hive mode on or off concerns, in words (HV4, decisions 771, 772): the workspaces
// in normal mode that keep it off, and what Hive off does to each Hive workspace in flight and,
// since HV13b, to the issues in its queue (decision 1112). Pure.
import type {
  HiveLandsBy,
  HivePacingSetting,
  HiveReviewReach,
  HiveState,
  HiveStep,
} from '@symbiote/core';
import { plural } from '../ui/plural.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (n: number) => String(n).padStart(2, '0');

/** When Hive was turned on, as Settings says it: "2 Nov, 09:02". */
export function sinceWords(iso: string): string {
  const at = new Date(iso);
  return `${at.getDate()} ${MONTHS[at.getMonth()]}, ${two(at.getHours())}:${two(at.getMinutes())}`;
}

/** A forge by its name. */
export const FORGE_NAMES = { github: 'GitHub', gitlab: 'GitLab' } as const;

/** A workspace as the questions name it: its title, else its branch. */
export const nameOf = (w: { branch: string; title?: string }) => w.title ?? w.branch;

const FORGES = {
  github: { name: FORGE_NAMES.github, request: 'pull request', sign: '#' },
  gitlab: { name: FORGE_NAMES.gitlab, request: 'merge request', sign: '!' },
} as const;

/**
 * What turning Hive off does to a workspace at `step`, and what turning it on again does; its
 * request, when one is open (HV8), stays open on the forge whatever the step.
 */
export function offWords(step: HiveStep, request?: HiveState['flight'][number]['request']): string {
  const open = request
    ? `its ${FORGES[request.forge].request} ${FORGES[request.forge].sign}${request.number} stays open on ${FORGES[request.forge].name}`
    : null;
  switch (step) {
    case 'writing':
      return `its agent is stopped; on again, Hive tells it to continue${open ? `; ${open}` : ''}`;
    case 'checking':
      return `its check is stopped; on again, the check runs again${open ? `; ${open}` : ''}`;
    case 'reviewing':
      return `its review is stopped; on again, a new review${open ? `; ${open}` : ''}`;
    case 'landing':
      return open
        ? `${open}: merge it there; Hive reads it again once on`
        : 'its landing goes on: the merge queue checks, lands and pushes it; Hive records it once on again';
    default:
      return open ? `nothing runs for it; ${open}` : 'nothing runs for it';
  }
}

/** The issue queue as Hive off pauses it (HV13b, decision 1112). */
type Queue = Pick<HiveState, 'waiting' | 'classifying'>;

/** The most waiting issues the dialog names; the rest in one line. */
const NAMED = 5;

const issueName = (issue: { number: number; title?: string }) =>
  issue.title ? `#${issue.number} ${issue.title}` : `#${issue.number}`;

/**
 * What turning Hive off does to the issue queue (decision 1112): a classification under way
 * finishes and is recorded; each waiting issue waits, and goes on in its label's order when Hive
 * is on again. Five named at most, the rest in one line.
 */
export function queueOffItems(queue: Queue): { name: string; words: string }[] {
  const waiting = queue.waiting ?? [];
  const named = waiting.length > NAMED + 1 ? waiting.slice(0, NAMED) : waiting;
  const rest = waiting.length - named.length;
  return [
    ...(queue.classifying
      ? [
          {
            name: issueName(queue.classifying),
            words: 'its classification finishes and is recorded',
          },
        ]
      : []),
    ...named.map((issue) => ({
      name: issueName(issue),
      words: 'waits in the queue; on again, it goes on in the order of its label',
    })),
    ...(rest > 0
      ? [{ name: `${rest} more issues`, words: 'wait in the queue as the others' }]
      : []),
  ];
}

/** The dialog's first line: the workspaces at work, and the issues in the queue. */
export function offHead(flight: number, queue: Queue): string {
  const issues = (queue.waiting?.length ?? 0) + (queue.classifying ? 1 : 0);
  const work = flight === 1 ? 'a workspace' : `${flight} workspaces`;
  if (flight > 0 && issues === 0) return `Hive is at work on ${work}. Turning it off:`;
  if (flight === 0) return `Hive’s queue holds ${plural(issues, 'issue')}. Turning it off:`;
  return `Hive is at work on ${work}, and ${plural(issues, 'issue')} ${issues === 1 ? 'is' : 'are'} in its queue. Turning it off:`;
}

/** How Hive lands, the two choices of Hive Mode's section (HV8, decision 788). */
export const LANDS_BY: readonly { value: HiveLandsBy; label: string }[] = [
  { value: 'queue', label: 'Merge Queue' },
  { value: 'request', label: 'Pull Request' },
];

/** What the running reviewer reaches, the two choices of Hive Mode's section (decision 1380). */
export const REACHES: readonly { value: HiveReviewReach; label: string }[] = [
  { value: 'confined', label: 'Confined' },
  { value: 'check', label: 'Like the Check' },
];

/** What the choice in force means, and what the other would let a reviewer do. */
export const reachHelp = (reach: HiveReviewReach) =>
  reach === 'check'
    ? 'Its commands and its tests have this machine’s network, its servers and Docker, as the check has. It is told to touch only what it starts, but it could also change containers it did not start. An issue’s work is always reviewed confined.'
    : 'Its commands and its tests have no network, no server of this machine and no Docker: what needs one is only read. Like the check, it would have them all, and could also change containers it did not start.';

/** The thresholds Settings offers (HV5, decision 797); 90 % is the default. */
const PAUSE_AT = [50, 60, 70, 80, 90, 95, 100];

/** Settings' choices for `hive.usage.pauseAt`: never, then the thresholds, the project's own too. */
export function pauseChoices(current: number | false): { value: string; label: string }[] {
  const listed =
    current === false || PAUSE_AT.includes(current)
      ? PAUSE_AT
      : [...PAUSE_AT, current].sort((a, b) => a - b);
  return [
    { value: 'off', label: 'Never' },
    ...listed.map((n) => ({ value: String(n), label: n === 90 ? '90 % (default)' : `${n} %` })),
  ];
}

/** The rounds, and Alpha Ceph's restarts, Settings offers (decisions 1358, 1359). */
const ROUNDS = [1, 2, 3, 4, 5, 6, 8, 10];
const RESTARTS = [0, 1, 2, 3, 5, 10];

/** Settings' choices of a count, the project's own among them; the default says so. */
function countChoices(offered: readonly number[], current: number, by: number) {
  const listed = offered.includes(current) ? offered : [...offered, current].sort((a, b) => a - b);
  return listed.map((n) => ({
    value: String(n),
    label: `${n === 0 ? 'None' : n}${n === by ? ' (default)' : ''}`,
  }));
}

/** Settings' choices for `hive.rounds`: 5 unless set. */
export const roundChoices = (current: number) => countChoices(ROUNDS, current, 5);

/** Settings' choices for `hive.restarts`: 1 unless set. */
export const restartChoices = (current: number) => countChoices(RESTARTS, current, 1);

/** What the threshold does, or why nothing pauses Hive (HV5, decisions 797, 799). */
export function pauseAtWords(setting: Pick<HivePacingSetting, 'pauseAt' | 'read'>): string {
  if (!setting.read) {
    return 'Symbiote reads no usage here (SYMBIOTE_USAGE=off): Hive does not pause for it.';
  }
  if (setting.pauseAt === false) {
    return 'Hive starts agents whatever your subscription’s usage says.';
  }
  return `While any window of your Claude subscription (the 5-hour session, the week, a model’s week) is at ${setting.pauseAt} % or more, Hive starts no agent for any workspace until it resets, then goes on by itself. A turn or review already running finishes. Usage that cannot be read for 15 minutes pauses Hive too.`;
}

/** The budget as typed (HV5): dollars above 0, or empty for none; else why not. */
export function budgetOf(text: string): { value: number | null } | { problem: string } {
  const typed = text.trim().replace(/^\$\s*/, '');
  if (typed === '') return { value: null };
  const value = Number(typed);
  return /^\d+(\.\d+)?$/.test(typed) && value > 0 && value <= 1_000_000
    ? { value }
    : { problem: 'A budget is an amount in dollars above 0, or empty for none.' };
}

/** What the budget does (HV5, decision 801). */
export function budgetWords(budget: number | null): string {
  if (budget === null) return 'No budget: a workspace spends what its rounds take.';
  return `A workspace that has spent $${budget.toFixed(2)} (its writer’s sessions and its running reviews, by Claude Code’s own count) stops, with why. A turn or review already running finishes first.`;
}

/**
 * Why Nucleus keeps Hive from switching (decision 1152), by its name: what it is doing, and what
 * the person does. Both questions say it; the server refuses with the same words.
 */
export function nucleusBusyWords(nucleus: NonNullable<HiveState['nucleus']>): {
  text: string;
  detail: string;
} {
  const { name, busy } = nucleus;
  switch (busy) {
    case 'answering':
      return {
        text: `${name} is answering`,
        detail: 'wait for its turn to end, or stop it in its terminal',
      };
    case 'dialog':
      return { text: `${name} waits on a dialog in its terminal`, detail: 'answer it first' };
    case 'confirm':
      return { text: `${name} waits for your Confirm`, detail: 'answer it first' };
  }
}

/** One thing Hive checks before it turns on (V92, decision 872). */
export interface ReadyItem {
  key: 'check' | 'normal' | 'nucleus' | 'trust' | 'limits' | 'access';
  /** `fail` keeps Turn on Hive off; `warn` is said, never blocks. */
  mark: 'ok' | 'fail' | 'warn';
  text: string;
  detail: string;
  /** Still read: `detail` is drawn as a loading (fix/static-loadings). */
  reading?: true;
  /** The workspaces in normal mode that keep it off, named. */
  names?: string[];
}

/** Where the check comes from, short: `merge.checks`, else the file it was found in. */
export const checkSource = (source: string) =>
  source.includes('(merge.checks)') ? 'merge.checks' : source;

/**
 * What Hive checks before it starts (V92, decision 872), only what Symbiote can know: a check is
 * set, no workspace in normal mode is open (772), Nucleus not busy (1152), its limits as they are,
 * and the full access it gives, a warning. `ready` while none fails; nothing read yet is not ready.
 */
export function hiveReadiness({
  state,
  pacing,
}: {
  state:
    | (Pick<HiveState, 'normal' | 'check'> & Partial<Pick<HiveState, 'untrusted' | 'nucleus'>>)
    | null;
  pacing:
    (Pick<HivePacingSetting, 'pauseAt' | 'budget' | 'rounds'> & Partial<HivePacingSetting>) | null;
}): { items: ReadyItem[]; ready: boolean } {
  const check: ReadyItem = !state
    ? { key: 'check', mark: 'fail', text: 'A check is set', detail: 'reading…', reading: true }
    : state.check
      ? {
          key: 'check',
          mark: 'ok',
          text: 'A check is set',
          detail: `${state.check.commands.join(', ')}, from ${checkSource(state.check.source)}`,
        }
      : {
          key: 'check',
          mark: 'fail',
          text: 'No check is set',
          detail: 'set merge.checks in symbiote/config.json',
        };
  const open = state?.normal ?? [];
  const one = open.length === 1;
  const normal: ReadyItem =
    open.length === 0
      ? {
          key: 'normal',
          mark: state ? 'ok' : 'fail',
          text: 'No workspace in normal mode is open',
          detail: '',
        }
      : {
          key: 'normal',
          mark: 'fail',
          text: `${plural(open.length, 'workspace')} in normal mode ${one ? 'is' : 'are'} open`,
          detail: `finish or clean ${one ? 'it' : 'them'} up first`,
          names: open.map(nameOf),
        };
  const limits: ReadyItem = {
    key: 'limits',
    mark: 'ok',
    text: 'Limits',
    detail: [
      !pacing || pacing.pauseAt === false ? 'no pause' : `pauses at ${pacing.pauseAt} %`,
      pacing?.budget != null ? `$${pacing.budget.toFixed(2)} a workspace` : 'no budget',
      ...(pacing ? [plural(pacing.rounds, 'round')] : []),
    ].join(', '),
  };
  const access: ReadyItem = {
    key: 'access',
    mark: 'warn',
    text: 'Full access',
    detail: 'its agents can run anything on this machine',
  };
  // HV7a (decision 1098): Hive turns on, but its writers wait until Claude Code trusts the folder.
  const trust: ReadyItem[] = state?.untrusted
    ? [
        {
          key: 'trust',
          mark: 'warn',
          text: 'Claude Code does not trust this folder',
          detail: `${state.untrusted}: writers wait until you run claude there once and accept`,
        },
      ]
    : [];
  // Decision 1152: Nucleus busy, said only then; turning on would end its conversation.
  const nucleus: ReadyItem[] = state?.nucleus
    ? [{ key: 'nucleus', mark: 'fail', ...nucleusBusyWords(state.nucleus) }]
    : [];
  const items = [check, normal, ...nucleus, ...trust, limits, access];
  return { items, ready: state !== null && items.every((item) => item.mark !== 'fail') };
}
