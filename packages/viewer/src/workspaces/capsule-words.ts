// The toolbar's middle in a workspace (V119, decision 1263; the bar under its terminal from V89,
// decisions 828, 829): in one line what waits or what goes on; opened, the agent's own words, and only
// keys measured to answer them. Never a button that answers the agent's prompt for the person. Pure.
import type { AgentKind, MergeEntry, ThreadEntry, WorkspaceSummary } from '@symbiote/core';
import { plural } from '../ui/plural.js';
import { liveWords } from './hive-live.js';
import { mergeCapsule } from './merge-capsule.js';
import { checkWords, leftWords } from './workspace-next.js';
import { rowWords } from './row-words.js';
import { asksToDo } from './thread-items.js';
import { hiveRowWords, type WorkspaceRow } from './workspace-groups.js';
import { AGENT_NAMES, shortAge } from './workspaces.js';
import { clockWords } from '../ui/clock-words.js';

/** A key, or a chord, and what it does. */
export interface CapsuleKey {
  keys: string[];
  what: string;
}

export interface CapsuleModel {
  /** Its sign: the person's turn, the agent's, failed, stopped by Hive, done, paused, nobody's,
   * something to know. */
  tone: 'you' | 'run' | 'error' | 'stop' | 'ok' | 'info' | 'idle' | 'note';
  /** The state in a word or two: "Asks permission". */
  word: string;
  /** What about, after it: "npm install pg". */
  detail?: string;
  /** Since when: its end counts the time since. */
  since?: string;
  /** A time of its own, in place of that: "4:14 of ~7 min". */
  at?: string;
  /** 0–1: how far a check is, by its last passing run. */
  progress?: number;
  /** Opened: a sentence, then what the agent says. */
  title: string;
  says?: string;
  /** What it says is a command: set in the terminal's font. */
  code?: true;
  questions?: { question: string; options: string[] }[];
  note?: string;
  /** The keys that answer what waits: only those measured on a real session. */
  keys: CapsuleKey[];
  /** Symbiote's own terminal keys fit here (opening a path, pasting an image). */
  terminalKeys?: true;
  /** A failure: its thread says why. */
  thread?: true;
  /** A plan waits for the person's OK. */
  plan?: true;
  /** Its merge goes on or waits: it has a page of its own. */
  merge?: true;
}

/**
 * A permission prompt's keys (decision 829), as V21's spike measured them on Claude Code: Enter
 * takes the choice picked (Yes, first), Esc denies and ends the turn. Its other choices are not
 * recorded, and "don't ask again" varies by tool: no numbers.
 */
const PERMISSION_KEYS: CapsuleKey[] = [
  { keys: ['Enter'], what: 'allows it' },
  { keys: ['Esc'], what: 'says no and ends its turn' },
];

/** What an agent's own terminal does with a key in its empty prompt: its other sessions, or its keys. */
export const promptKey = (kind: AgentKind | undefined): CapsuleKey =>
  kind === 'codex'
    ? { keys: ['?'], what: 'in an empty prompt lists Codex’s keys' }
    : { keys: ['←'], what: 'in an empty prompt lists all your agents' };

const capital = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
const firstLine = (text: string | undefined) => text?.split('\n')[0]?.trim() || undefined;

/** Claude Code's newest notice since the wait began: its own words (its `Notification` hook). */
function noticeSince(entries: readonly ThreadEntry[], since: string | undefined): string | null {
  const from = since ? Date.parse(since) : -Infinity;
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (!entry || Date.parse(entry.at) < from) break;
    if (entry.kind === 'notice' && entry.message) return entry.message;
  }
  return null;
}

/** A workspace Hive drives: what it runs now, else its step; stopped, held or landed. */
function hiveCapsule(workspace: WorkspaceSummary, now: number): CapsuleModel | null {
  const { hive, activity } = workspace;
  if (!hive || hive.off) return null;
  const { word, tone, detail } = hiveRowWords(workspace, now);
  if (hive.step === 'stuck' || workspace.tip === null) {
    return {
      tone: 'stop',
      word,
      detail,
      title: 'Hive stopped',
      says: hive.note ?? capital(detail),
      keys: [],
      thread: true,
    };
  }
  if (tone === 'ok') {
    const title = `${word}${/^(into|by) /.test(detail) ? ` ${detail}` : ''}`;
    return { tone, word, detail, title, keys: [] };
  }
  if (tone === 'you') {
    return { tone, word, detail, title: `Hive waits for you`, says: capital(detail), keys: [] };
  }
  // HV5: its next start held for usage, until when.
  if (tone === 'info') {
    return {
      tone,
      word,
      detail,
      title: 'Hive waits',
      says: capital(detail),
      keys: [],
      terminalKeys: true,
    };
  }
  const drives = {
    tone: 'run' as const,
    title: 'Hive drives this writer',
    says: 'It answers the writer’s questions and sends it what the check and the reviewer found.',
    note: 'What you type reaches the writer too, recorded as yours.',
    keys: [],
    terminalKeys: true as const,
  };
  const live = liveWords(hive, now);
  if (live && hive.live) {
    const expected = hive.live.kind === 'check' ? hive.live.expected?.ms : undefined;
    return {
      ...drives,
      word: live.head.replace(/ (\d+)\/(\d+)$/, ' $1 of $2'),
      ...(live.detail ? { detail: live.detail } : {}),
      at: live.time,
      ...(expected
        ? { progress: Math.min(1, Math.max(0, now - Date.parse(hive.live.started)) / expected) }
        : {}),
    };
  }
  return {
    ...drives,
    word: word.replace(/ (\d+)\/(\d+)$/, ' $1 of $2'),
    detail: `round ${hive.round} of ${hive.rounds}`,
    ...(word === 'Writing' && activity?.since ? { since: activity.since } : {}),
  };
}

/** What stands in the toolbar's middle for a workspace, and in what it opens. */
export function capsuleOf({
  row,
  entries,
  merge,
  merges = [],
  now,
}: {
  row: WorkspaceRow;
  /** Its thread, for the agent's own notices. */
  entries: readonly ThreadEntry[];
  /** Its newest entry in the merge queue. */
  merge?: MergeEntry | undefined;
  /** The queue: how long the last check that passed took. */
  merges?: readonly MergeEntry[];
  now: number;
}): CapsuleModel {
  const { workspace, next } = row;
  const { agent, activity } = workspace;
  const hive = hiveCapsule(workspace, now);
  if (hive) return hive;
  // Whatever its agent does, but for what it waits on.
  const asks = agent.state === 'needs-you' || agent.state === 'plan-ready';
  if (merge && merge.state !== 'landed' && !asks) return mergeCapsule(merge, merges, now);
  const since = activity?.since;
  const at = since ? { since } : {};
  const into = `into ${workspace.from ?? 'its branch'}`;
  if (workspace.tip === null) {
    return { tone: 'error', word: 'Branch gone', title: 'Its branch is gone', keys: [] };
  }
  if (next.group === 'done') {
    return { tone: 'ok', word: 'Merged', detail: into, title: `Merged ${into}`, keys: [] };
  }
  const name = agent.kind ? AGENT_NAMES[agent.kind] : 'Its agent';
  switch (agent.state) {
    case 'needs-you': {
      if (agent.interrupted) {
        return {
          tone: 'you',
          word: 'Interrupted',
          detail: 'at its prompt',
          ...at,
          title: `${name} was interrupted`,
          says: 'It waits at its prompt.',
          keys: [],
          terminalKeys: true,
        };
      }
      const asks = activity?.asks;
      const [asked] = asks?.questions ?? [];
      if (asks?.questions && asked) {
        return {
          tone: 'you',
          word: 'Asks a question',
          detail: asked.question,
          ...at,
          title: `${name} asks`,
          questions: asks.questions.map(({ question, options }) => ({ question, options })),
          note: 'Answer in its terminal.',
          keys: [],
        };
      }
      if (asks) {
        const { verb, subject } = asksToDo(asks, workspace.worktree.path);
        const run = verb === 'run';
        return {
          tone: 'you',
          word: 'Asks permission',
          detail: run ? subject : `${verb} ${subject}`,
          ...at,
          title: `${name} asks permission`,
          says: run ? subject : `${capital(verb)} ${subject}`,
          ...(run ? { code: true as const } : {}),
          keys: agent.kind === 'claude' ? PERMISSION_KEYS : [],
        };
      }
      const says = noticeSince(entries, since) ?? next.blocked ?? capital(agent.waitingFor ?? '');
      return {
        tone: 'you',
        word: 'Waiting',
        ...(agent.waitingFor ? { detail: agent.waitingFor } : {}),
        ...at,
        title: `${name} waits for you`,
        ...(says ? { says } : {}),
        keys: [],
      };
    }
    case 'plan-ready':
      return {
        tone: 'you',
        word: 'Plan ready',
        detail: 'Read it and answer',
        ...at,
        title: 'The plan waits for your OK',
        says: 'Approve it under the plan, or say there what to change.',
        keys: [],
        plan: true,
      };
    case 'working': {
      const words = rowWords(row, now);
      const doing = next.doing?.startsWith(`${words.word} `)
        ? next.doing.slice(words.word.length + 1)
        : undefined;
      return {
        tone: 'run',
        word: words.word,
        ...(doing ? { detail: doing } : {}),
        ...at,
        title: `${name} is working`,
        ...(next.doing ? { says: next.doing } : {}),
        keys: [],
        terminalKeys: true,
      };
    }
    case 'checking': {
      const { check } = workspace;
      const { word, says } = checkWords(check);
      return {
        tone: 'run',
        word,
        detail: 'the change',
        ...(check?.state === 'running' && check.since ? { since: check.since } : {}),
        title: 'Symbiote checks the change',
        says:
          check?.state === 'waiting'
            ? `${says}.`
            : 'It breaks each changed line on purpose and runs the tests. What no test notices is ' +
              'yours to look at.',
        keys: [],
      };
    }
    case 'failed':
    case 'not-started':
    case 'unknown': {
      const [word, title] = {
        failed: ['Failed', 'Its agent failed'],
        'not-started': ['Not started', 'Its agent did not start'],
        unknown: ['Unknown', 'What its agent does is not known'],
      }[agent.state] as [string, string];
      const why = firstLine(agent.error);
      return {
        tone: 'error',
        word,
        ...(why ? { detail: why } : {}),
        title,
        ...(agent.error ? { says: agent.error.trim() } : {}),
        keys: [],
        thread: true,
      };
    }
    case 'no-agent':
      return {
        tone: 'error',
        word: 'No agent',
        detail: 'give it the prompt',
        title: 'No agent took it',
        says: 'Copy the prompt from the ⋯ menu, and give it to an agent in its worktree.',
        keys: [],
      };
    default:
      break;
  }
  if (next.group === 'review') return reviewCapsule(row);
  const [word, detail] = next.text.split(': ');
  return {
    tone: 'idle',
    word: word ?? next.text,
    ...(detail ? { detail } : {}),
    title: next.text,
    keys: [],
    terminalKeys: true,
  };
}

/** Its work is the person's to look at: what the review says, and how much there is. */
function reviewCapsule({ workspace, next }: WorkspaceRow): CapsuleModel {
  const yours = { tone: 'you' as const, keys: [], terminalKeys: true as const };
  if (workspace.ahead === 0) {
    return {
      ...yours,
      word: 'Finished',
      detail: 'without commits',
      title: 'It finished without commits',
      says: 'Its report is in its thread.',
      thread: true,
    };
  }
  const commits = plural(workspace.ahead, 'commit');
  const [said = next.text, then] = next.text.split(': ');
  if (next.text === 'Ready for review' || next.text === 'Review in progress') {
    const left = next.text === 'Ready for review' ? leftWords(workspace.check) : undefined;
    const detail = left?.toLowerCase() ?? commits;
    return { ...yours, word: next.text, detail, title: `${next.text}, ${commits}` };
  }
  return {
    ...yours,
    word: said,
    ...(then ? { detail: then } : { detail: commits }),
    title: said,
    ...(then ? { says: `${capital(then)}.` } : {}),
  };
}

/** Its end counts seconds: what works, a wait's first minute. */
export const capsuleTicks = ({ tone, since, at }: CapsuleModel, now: number): boolean =>
  (at !== undefined && tone !== 'ok') ||
  (since !== undefined && (tone !== 'you' || now - Date.parse(since) < 60_000));

/**
 * How long, at the capsule's end: what works by the second; what waits by the second for its first
 * minute, then by its age, as the sidebar does.
 */
export function capsuleAt(
  { tone, since, at }: Pick<CapsuleModel, 'tone' | 'since' | 'at'>,
  now: number,
): string | undefined {
  if (at) return at;
  if (!since) return undefined;
  const ms = now - Date.parse(since);
  return tone === 'you' && ms >= 60_000 ? shortAge(since, now) : clockWords(ms);
}
