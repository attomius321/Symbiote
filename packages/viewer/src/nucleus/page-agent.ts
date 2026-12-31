import type {
  AgentKind,
  AgentModel,
  PageAgentConversation,
  PageAgentStateName,
  WorkspaceAgentState,
} from '@symbiote/core';
import { nucleusName } from '../shell/names.js';
import type { LiveActivity } from '../workspaces/activity/live.js';
import type { CapsuleModel } from '../workspaces/capsule-words.js';
import { AGENT_NAMES } from '../workspaces/workspaces.js';

/**
 * What the sidenav says of Nucleus (V35, decision 238): `working` while it answers; `answered` when
 * an answer came while the person was on another page, until they open Nucleus; nothing otherwise.
 */
export type NucleusMark = 'working' | 'answered' | null;

/** Turns that end on the person: an answer, a dialog, a turn ended by Esc. */
const ENDED: readonly PageAgentStateName[] = ['answered', 'needs-you', 'interrupted'];

/** The mark after a new read of Nucleus's state (`state`: none without a conversation). */
export function nextNucleusMark(
  shown: NucleusMark,
  state: PageAgentStateName | undefined,
  onNucleus: boolean,
): NucleusMark {
  if (state === 'working') return 'working';
  if (onNucleus || state === undefined || !ENDED.includes(state)) return null;
  return shown === 'working' || shown === 'answered' ? 'answered' : null;
}

/** What stands in the toolbar's middle for a page agent, and in what that opens. */
export interface PageAgentWords extends Pick<
  CapsuleModel,
  'tone' | 'word' | 'detail' | 'since' | 'says'
> {
  /** It goes on in its terminal. */
  terminal?: true;
  /** A new conversation is the way on. */
  renew?: true;
}

/**
 * A page agent in the toolbar's middle (V119, decision 1263): what it does or waits for, by its name
 * (Nucleus on its page, Scribe on Skills); nothing while its terminal just takes the next question.
 * A conversation started under another name says so once nothing is more urgent: Scout's (NU1,
 * decision 591) keeps that one's tools, without the web; Alpha Ceph's and Nucleus's (decision 686)
 * the name its prompt gave it. So does Alpha Ceph's of Claude Code when it started with limits the
 * person has since taken off (NU12): `limits`, whether they are kept, null while it is not known.
 * `live`: what it does now, where its activity is read.
 */
export function pageAgentCapsule(
  conversation: PageAgentConversation | null,
  name: string,
  live?: LiveActivity | null,
  limits: boolean | null = null,
): PageAgentWords | null {
  if (!conversation) return null;
  const now = live
    ? { detail: live.text, ...(live.since ? { since: live.since } : {}) }
    : undefined;
  switch (conversation.state) {
    case 'working':
      return { tone: 'run', word: `${name} is answering`, ...now };
    case 'needs-you':
      return {
        tone: 'you',
        word: `${name} waits for you`,
        ...now,
        says: 'Answer it in its terminal.',
        terminal: true,
      };
    case 'interrupted':
      return {
        tone: 'you',
        word: `${name} was interrupted`,
        says: 'It waits at its prompt, in its terminal.',
        terminal: true,
      };
    case 'failed':
      return {
        tone: 'error',
        word: `${name} failed`,
        says: 'A new conversation starts it again.',
        renew: true,
      };
    case 'unknown': {
      const why = conversation.error?.trim();
      return {
        tone: 'error',
        word: `What ${name} does is not known`,
        ...(why ? { detail: why.split('\n')[0] ?? why, says: why } : {}),
      };
    }
    // Its page opens the next by itself.
    case 'gone':
      return null;
    default:
      break;
  }
  const former = conversation.startedAs;
  // Unnamed, it was started under its own name: Alpha Ceph is Nucleus's second.
  const own = name === nucleusName(true) ? nucleusName(false) : name;
  const started = former ?? conversation.name ?? own;
  if (started !== name) {
    return {
      tone: 'note',
      word: `Started as ${started}`,
      ...(former ? { detail: 'without the web' } : {}),
      says: `A new conversation starts ${name}.`,
      renew: true,
    };
  }
  const alpha = name === nucleusName(true);
  if (alpha && limits === false && conversation.kind === 'claude' && !conversation.free) {
    return {
      tone: 'note',
      word: 'Started with limits',
      says: 'Its session still has only the tools that read. A new conversation has every tool.',
      renew: true,
    };
  }
  if (conversation.state !== 'stopped') return null;
  return {
    tone: 'idle',
    word: `${name} is stopped`,
    says: 'Opening its terminal continues the conversation.',
    terminal: true,
  };
}

/**
 * What Nucleus may do, as its page's "?" says it: by Confirms with Hive off; as Alpha Ceph by what
 * Settings lets it do at once, or anything, in a conversation without limits (`free`, NU12).
 */
export function nucleusMay(name: string, { hive, free }: { hive: boolean; free: boolean }): string {
  if (hive && free) {
    return `${name} stands in for you while Hive mode is on: it can do on this machine what you can, and nothing it does waits for your Confirm. It is told to go outside Hive’s way only when you ask or in an emergency. Its Activity shows every call.`;
  }
  const asks = hive
    ? 'what Settings → Hive Mode does not let it do at once'
    : 'a start, a verdict, a merge or a clean-up first';
  return `${name} reads this checkout’s files and history, searches the web and reads pages, and changes no file; it acts through Symbiote, and asks you to confirm ${asks}.`;
}

/**
 * What a page agent's conversation runs on, as its head's line says it (V78, decision 569): "with
 * Claude Code on Sonnet 5.5 at high effort". The model by its name in the agent's list, else its ID;
 * the agent's own model or level is left unsaid. Settings sets them; the page only says them.
 */
export function runsOn(
  kind: AgentKind,
  conversation: Pick<PageAgentConversation, 'model' | 'effort'> | null,
  models: readonly Pick<AgentModel, 'id' | 'name'>[] | undefined,
): string {
  const model = conversation?.model;
  const name = model ? (models?.find((m) => m.id === model)?.name ?? model) : '';
  return [
    `with ${AGENT_NAMES[kind]}`,
    name ? `on ${name}` : '',
    conversation?.effort ? `at ${conversation.effort} effort` : '',
  ]
    .filter((w) => w !== '')
    .join(' ');
}

/**
 * Nucleus's conversation as its Activity tab reads an agent's state (NU2): working while it
 * answers, waiting on a dialog or after Esc, else done, stopped, failed or not running.
 */
export function nucleusAgent(conversation: PageAgentConversation | null): WorkspaceAgentState {
  if (!conversation) return { state: 'not-running' };
  const kind = { kind: conversation.kind };
  switch (conversation.state) {
    case 'working':
      return { state: 'working', ...kind };
    case 'needs-you':
      return { state: 'needs-you', ...kind };
    case 'interrupted':
      return { state: 'needs-you', interrupted: true, ...kind };
    case 'ready':
    case 'answered':
      return { state: 'done', ...kind };
    case 'stopped':
      return { state: 'stopped', ...kind };
    case 'failed':
      return { state: 'failed', ...kind };
    default:
      return { state: 'not-running', ...kind };
  }
}
