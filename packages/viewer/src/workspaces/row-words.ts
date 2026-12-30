// Normal mode's sidenav rows (V93, decisions 876, 877; V119): two lines — the state's sign, the title
// and its time, then the branch and the state in few words. What the row leaves out (the kind, the
// model, the facts in words, the whole state) is its tip. Pure: tested in `test/row-words.test.ts`.
import type { BranchMerge, MergeEntry } from '@symbiote/core';
import { clockWords } from './hive-live.js';
import { AGENT_NAMES, shortAge, workspaceName } from './workspaces.js';
import type { LandedRow, WorkspaceRow } from './workspace-groups.js';
import { activityVerb, checkWords, leftWords, workspaceFacts } from './workspace-next.js';
import { runsOnWords } from './run-choices.js';
import { mergeState } from './merges.js';
import { plural } from '../ui/plural.js';

/** Whose turn it is, or how it ended; the row's sign (V119): one for each, whatever its words. */
export type RowTone = 'run' | 'you' | 'fail' | 'gone' | 'idle' | 'ok';

export interface RowWords {
  tone: RowTone;
  /** The state's word: "Plan ready", "3 commits", "Editing". */
  word: string;
  /** What a tool works on, right after its verb, no dot between: "Editing list.ts". */
  object?: string;
  /** After it: "npm test", "1 error". */
  detail: string[];
  /** How long it has waited ("4m"), or worked ("7:40"). */
  time?: string;
  /** The rest, for the row's tip: its name, its state whole, kind and branch, model, facts. */
  tip: string;
  /**
   * What a review row says in their place: its change's findings, when its graph is known (decision
   * 892); once it was checked, its errors and what waits for the person (V120).
   */
  counted?: string[];
}

export interface RowFindings {
  errors: number;
  warnings: number;
}

/**
 * The state in the few words a row has room for beside its branch (V119): "Editing list.ts",
 * "1 error, 4 warnings", "Merged into main", "Check failed, pnpm check".
 */
export function rowState({ word, object, detail, counted }: RowWords): string {
  if (counted) return counted.join(', ');
  if (object) return `${word} ${object}`;
  const [first] = detail;
  if (first === undefined) return word;
  return /^(into|with) /.test(first) ? `${word} ${first}` : `${word}, ${first}`;
}

const basename = (path: string) => path.slice(path.lastIndexOf('/') + 1) || path;
const FILE_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'Read', 'NotebookEdit']);

/** "A: b" → ["A", "b"]; a text without a colon is its word alone. */
function split(text: string): [string, string[]] {
  const at = text.indexOf(': ');
  return at < 0 ? [text, []] : [text.slice(0, at), [text.slice(at + 2)]];
}

/** Its agent and what it runs on: "Claude Code, Opus 5.5, xhigh effort". */
function runsOn(workspace: WorkspaceRow['workspace']): string | undefined {
  const kind = workspace.agent.kind;
  const words = runsOnWords(workspace.agent)?.text;
  return kind && words ? `${AGENT_NAMES[kind]}, ${words}` : words;
}

/** The row's tip: what its two lines leave out. */
function tipOf(row: WorkspaceRow, merge: BranchMerge | null): string {
  const { workspace, next } = row;
  const facts = workspaceFacts(workspace, merge)
    .filter((fact) => fact.kind !== 'hive')
    .map((fact) => fact.words);
  return [
    workspaceName(workspace),
    next.doing ?? next.text,
    next.blocked,
    [workspace.kind, workspace.branch].filter(Boolean).join(', '),
    runsOn(workspace),
    facts.length > 0 && workspace.ahead > 0 ? facts.join(', ') : undefined,
  ]
    .filter((line): line is string => !!line)
    .join('\n');
}

/**
 * What a normal-mode row says at `now`. `merge` is its merge check (V17), `findings` its change's
 * findings when its graph was analyzed (decision 892).
 */
export function rowWords(
  row: WorkspaceRow,
  now: number,
  { merge = null, findings }: { merge?: BranchMerge | null; findings?: RowFindings } = {},
): RowWords {
  const { workspace, next } = row;
  const tip = tipOf(row, merge);
  const since = workspace.activity?.since;
  // Without its agent's events, since its last commit or message.
  const seen = since ?? workspace.lastAction;
  const age = seen ? shortAge(seen, now) : undefined;
  const words = (tone: RowTone, word: string, detail: string[] = [], time?: string): RowWords => ({
    tone,
    word,
    detail,
    ...(time ? { time } : {}),
    tip,
  });

  if (workspace.tip === null) return words('fail', 'Branch gone');
  if (next.group === 'done')
    return words('ok', 'Merged', [`into ${workspace.from ?? 'its branch'}`]);
  // What stops its merge or its work takes the line, in its colour (V79's facts, now in words).
  if (merge && 'conflicts' in merge && next.group !== 'working') {
    return words('fail', plural(merge.conflicts.length, 'conflict'), [`with ${merge.into}`]);
  }
  if (!workspace.worktree.exists) return words('gone', 'Worktree gone');

  switch (next.group) {
    case 'waiting': {
      const { agent, activity } = workspace;
      if (agent.state === 'plan-ready') return words('you', 'Plan ready', [], age);
      if (agent.interrupted) return words('you', 'Interrupted', [], age);
      if (activity?.asks?.questions) return words('you', 'Asks a question', [], age);
      if (activity?.asks) return words('you', 'Asks permission', [], age);
      if (workspace.hive?.step === 'stuck') return words('you', 'Hive stopped', [], age);
      return words('you', 'Waiting', [], age);
    }
    case 'review': {
      const ready = next.text === 'Ready for review';
      const again = /^(\d+) commits? since your review/.exec(next.text);
      const left = ready || again ? leftWords(workspace.check) : undefined;
      const { errors, warnings } = findings ?? { errors: 0, warnings: 0 };
      const counted = [
        ...(errors > 0 ? [plural(errors, 'error')] : []),
        ...(left === undefined && warnings > 0 ? [plural(warnings, 'warning')] : []),
        ...(left !== undefined && (errors === 0 || workspace.check?.left) ? [left] : []),
      ];
      const review = (word: string, detail: string[]) => ({
        ...words('you', word, detail, age),
        ...(counted.length > 0 ? { counted } : {}),
      });
      const commits = plural(workspace.ahead, 'commit');
      if (workspace.ahead === 0) {
        // A spike's end is its answer; another kind's says that it committed nothing.
        return workspace.activity?.report
          ? review('Answered', workspace.kind === 'spike' ? [] : ['no commits'])
          : review('Finished', ['no commits']);
      }
      if (again) return review('Review again', [`${plural(Number(again[1]), 'commit')} since`]);
      if (next.text.startsWith('Approved')) return review('Approved', [commits]);
      if (next.text.startsWith('Changes requested')) return review('Changes requested', [commits]);
      if (next.text.startsWith('Commented')) return review('Commented', [commits]);
      if (next.text === 'Review in progress') return review('In review', [commits]);
      if (ready) return review(left ?? commits, left === undefined ? counted : []);
      const [word, rest] = split(next.text);
      return review(word, rest);
    }
    case 'working':
    case 'hive': {
      if (workspace.agent.state === 'checking') {
        // The check's own clock (V120), not its agent's turn's, which ended.
        const { state, since: began } = workspace.check ?? {};
        const ran = state === 'running' && began ? clockWords(now - Date.parse(began)) : undefined;
        return words('run', checkWords(workspace.check).word, [], ran);
      }
      const clock = since ? clockWords(now - Date.parse(since)) : undefined;
      const doing = workspace.activity?.doing;
      if (!doing || !next.doing) return words('run', 'Working', [], clock);
      if ('thinking' in doing) return words('run', 'Thinking', [], clock);
      const verb = activityVerb(doing.tool);
      if (verb && next.doing.startsWith(`${verb} `)) {
        const subject = next.doing.slice(verb.length + 1);
        const shown = FILE_TOOLS.has(doing.tool) ? basename(subject) : subject;
        return { ...words('run', verb.replace(/:$/, ''), [], clock), object: shown };
      }
      return words('run', next.doing, [], clock);
    }
    case 'stopped': {
      const { agent } = workspace;
      const first = (text?: string) => (text ? [text.split('\n')[0] ?? ''].filter(Boolean) : []);
      if (agent.state === 'failed') return words('fail', 'Failed', first(agent.error));
      if (agent.state === 'not-started') return words('fail', 'Not started', first(agent.error));
      if (agent.state === 'no-agent') return words('fail', 'No agent', ['give it the prompt']);
      if (agent.state === 'unknown') return words('idle', 'Unknown', first(agent.error));
      const [word, rest] = split(next.text);
      return words('idle', word, rest);
    }
    default:
      return words('idle', next.text);
  }
}

/** A merge's subject after "Merge <branch>: ", the workspace's title as the merger wrote it. */
function mergeSubject(entry: MergeEntry): string | undefined {
  const prefix = `Merge ${entry.branch}: `;
  return entry.title.startsWith(prefix) ? entry.title.slice(prefix.length) : undefined;
}

/**
 * A row of the Merging group (V93): its workspace's title, the merge's state, its check's clock; in
 * its tip the branches and the state in full, of a check the command that runs.
 */
export function mergeRowWords(
  entry: MergeEntry,
  title: string | undefined,
  now: number,
): RowWords & { title: string } {
  const name = title ?? mergeSubject(entry) ?? entry.branch;
  const { check } = entry;
  const running = check?.commands[check.steps?.length ?? 0] ?? check?.commands.join(' && ');
  const state =
    entry.state === 'checking' && running ? `Checking: ${running}` : mergeState(entry).text;
  const words = (tone: RowTone, word: string, detail: string[] = [], time?: string) => ({
    title: name,
    tone,
    word,
    detail,
    ...(time ? { time } : {}),
    tip: `${name}\n${entry.branch} → ${entry.into}\n${state}`,
  });
  switch (entry.state) {
    case 'queued':
      return words('run', 'Queued', [`into ${entry.into}`]);
    case 'merging':
      return words('run', 'Merging', [`into ${entry.into}`]);
    case 'resolving':
      return words('run', 'Resolving', [plural(entry.conflicts?.length ?? 0, 'conflict')]);
    case 'checking': {
      const clock = check?.started ? clockWords(now - Date.parse(check.started)) : undefined;
      // The command is the tip's: beside its branch the row has room for the state.
      return words('run', 'Checking', [], clock);
    }
    case 'ready':
      return words('you', 'Ready to land', [`into ${entry.into}`]);
    case 'failed':
      return check?.ok === false
        ? words('fail', 'Check failed', check.failed ? [check.failed] : [])
        : words('fail', 'Failed', entry.message ? [entry.message.split('\n')[0] ?? ''] : []);
    case 'landed':
      return words('ok', 'Landed', [`in ${entry.into}`]);
    case 'needs-you':
      return words('you', 'Needs you', entry.message ? [entry.message.split('\n')[0] ?? ''] : []);
    default:
      return words('idle', entry.state);
  }
}

/** The browser's local midnight of `now`'s day (V91, decision 850). */
const midnight = (now: number) => new Date(now).setHours(0, 0, 0, 0);

/**
 * Normal mode's Done (V93, decision 877): Done today, merged since local midnight — when its merge
 * landed, else its agent's last act —, the newest first; Earlier, the rest, in their order.
 */
export function doneGroups(
  done: readonly WorkspaceRow[],
  merges: readonly MergeEntry[],
  now: number,
): { today: LandedRow[]; earlier: WorkspaceRow[] } {
  const today: LandedRow[] = [];
  const earlier: WorkspaceRow[] = [];
  for (const row of done) {
    const landed = merges.find(
      (entry) => entry.branch === row.workspace.branch && entry.state === 'landed' && entry.landed,
    )?.landed;
    const at = landed ?? row.workspace.lastAction;
    if (at !== undefined && Date.parse(at) >= midnight(now)) today.push({ ...row, at });
    else earlier.push(row);
  }
  today.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return { today, earlier };
}
