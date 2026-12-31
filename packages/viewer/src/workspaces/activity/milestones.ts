// The milestones between the phases (V73): a prompt, the person's message, a question, a report,
// the verdict, a session's end; Nucleus's own (NU2) and its Confirms.
import type { PromptFrom, ThreadEntry } from '@symbiote/core';
import { AGENT_NAMES } from '../workspaces.js';
import { GROUP_NAMES } from '../../settings/orchestrator-words.js';
import { askedFor, promptFrom } from '../thread-items.js';
import { taskEnd, taskWords } from './task-end.js';
import { verdictWords } from '../hive-rounds.js';
import type { ActivityEvent, NucleusOwn } from './events.js';
import {
  type ActivityGroup,
  type Context,
  type WorkEvent,
  firstLine,
  times,
} from './group-parts.js';

const VERDICTS = {
  approve: 'Approved',
  'request-changes': 'Changes requested',
  comment: 'Commented',
} as const;

/** How a session ended, in words; a Codex run's other reasons are its failure (V20a). */
function endGroup(entry: Extract<ThreadEntry, { kind: 'end' }>, codex: boolean) {
  const reason = entry.reason;
  if (reason === 'completed') return { title: 'Its run completed', status: 'done' as const };
  if (reason === 'stopped') return { title: 'Stopped', status: 'cancelled' as const };
  if (!reason || ['other', 'clear', 'logout', 'prompt_input_exit'].includes(reason)) {
    return { title: 'Its session ended', status: 'done' as const };
  }
  return codex
    ? { title: `Failed: ${firstLine(reason)}`, status: 'failed' as const }
    : { title: `Its session ended: ${firstLine(reason)}`, status: 'done' as const };
}

type ConfirmEvent = Extract<ActivityEvent, { kind: 'confirm' }>;

/** A Confirm's end in words and tone (NU2). */
const CONFIRM_ENDS = {
  confirmed: { text: 'Confirmed', tone: 'ok' },
  declined: { text: 'Declined', tone: 'muted' },
  expired: { text: 'No answer in time', tone: 'warning' },
  gone: { text: 'Its call ended first', tone: 'muted' },
  // A lapsed one's later end (MC3, decision 994).
  late: { text: 'Confirmed after it lapsed', tone: 'ok' },
  dismissed: { text: 'Dismissed after it lapsed', tone: 'muted' },
  replaced: { text: 'Asked again', tone: 'muted' },
} as const;

/** An item done, by the tool that did it (MC3). */
const DID: Record<string, string> = {
  start_workspace: 'started',
  clean_workspace: 'cleaned up',
};

/**
 * A batch's items (MC3, decision 989), a line each: once done, what became of each; else as
 * asked. A single ask confirmed late that failed: why. Undefined for a single ask.
 */
function itemsDetail(event: ConfirmEvent): string | undefined {
  const done = event.done?.stage === 'done' ? event.done : undefined;
  if (done && !done.items) return done.error ? `Failed: ${done.error}` : undefined;
  const first = event.asked ?? event.ended;
  const asked = first?.stage === 'asked' || first?.stage === 'skipped' ? (first.items ?? []) : [];
  const items = done?.items ?? asked;
  if (items.length === 0) return undefined;
  const did = DID[first?.tool ?? ''] ?? 'done';
  return items
    .map((item) => {
      const why = item.error ?? item.cant;
      const what =
        item.outcome === 'done'
          ? did
          : item.outcome === 'failed'
            ? `failed: ${why ?? ''}`
            : item.outcome === 'declined'
              ? 'declined'
              : item.outcome === 'cant' || item.cant
                ? `can’t: ${why ?? ''}`
                : (item.words ?? '');
      return `${item.name}: ${what}`;
    })
    .join('\n');
}

/**
 * Why a call went without a Confirm, in words and tone: a start (NU8), Alpha Ceph by the group the
 * person turned on (NU10, decision 1126), or without limits, which stands out where it went past
 * one of Hive's (NU12, decision 1400).
 */
function withoutConfirm(
  skipped: Extract<NonNullable<ConfirmEvent['ended']>, { stage: 'skipped' }>,
): NonNullable<ActivityGroup['said']> {
  switch (skipped.why) {
    case 'setting':
      return { text: 'Your setting', tone: 'muted' };
    case 'hive':
      return { text: 'Hive mode', tone: 'muted' };
    case 'orchestrator': {
      const group = GROUP_NAMES[skipped.group ?? 'agents'];
      return { text: `Alpha Ceph as orchestrator, ${group}`, tone: 'muted' };
    }
    case 'no-limits':
      return skipped.past
        ? { text: 'Past a limit', tone: 'warning' }
        : { text: 'No limits', tone: 'muted' };
  }
}

type Base = Pick<ActivityGroup, 'key' | 'start' | 'end' | 'failures' | 'events'>;

/** A Confirm (NU2): asked, waiting for the person until it ends; what the yes did, its detail. */
function confirmGroup(event: ConfirmEvent, base: Base, context: Context): ActivityGroup {
  const words = (event.asked ?? event.ended)?.words ?? '';
  const did = itemsDetail(event) ?? event.did?.output;
  // None asked (NU8, decision 785).
  if (event.ended?.stage === 'skipped') {
    const skipped = event.ended;
    const start = skipped.why === 'setting' || skipped.why === 'hive';
    const past = skipped.past ? `Past Hive’s own limit: ${skipped.past}` : undefined;
    const detail = [past, did].filter((text) => text !== undefined).join('\n');
    return {
      ...base,
      ...times([event]),
      kind: 'confirm',
      milestone: true,
      title: `${start ? 'Started' : 'Done'} without a Confirm: ${words}`,
      summary: skipped.tool,
      ...(detail ? { detail } : {}),
      status: 'done',
      said: withoutConfirm(skipped),
    };
  }
  // Asked although its group goes without one (NU10): not proven Alpha Ceph's, or past a limit.
  const because =
    event.asked?.stage === 'asked' && event.asked.because
      ? `Asked because: ${event.asked.because}`
      : undefined;
  const end = event.later ?? event.ended;
  const answer = end?.stage === 'ended' ? end.answer : undefined;
  // Unanswered while Nucleus works on: it waits for the person; else its end was never recorded.
  const live = context.agent.state === 'working' || context.agent.state === 'needs-you';
  return {
    ...base,
    ...times([event, ...(event.ended ? [{ ...event, at: event.ended.at }] : [])]),
    kind: 'confirm',
    milestone: true,
    title: `Confirm: ${words}`,
    ...((event.asked ?? event.ended) ? { summary: (event.asked ?? event.ended)?.tool ?? '' } : {}),
    ...((answer === 'confirmed' ||
      answer === 'late' ||
      (!answer && event.asked?.stage === 'asked' && event.asked.items)) &&
    did
      ? { detail: because ? `${because}\n${did}` : did }
      : because
        ? { detail: because }
        : {}),
    status: !answer
      ? live
        ? 'waiting'
        : 'open'
      : answer === 'declined' ||
          answer === 'gone' ||
          answer === 'dismissed' ||
          answer === 'replaced'
        ? 'cancelled'
        : 'done',
    ...(answer ? { said: CONFIRM_ENDS[answer] } : {}),
  };
}

/** A verdict's tone as a group's. */
const VERDICT_TONES = { ok: 'ok', bad: 'error', warn: 'warning' } as const;

/**
 * Hive's running review's start and end (V114, decision 1209): its start with its Claude Code and
 * model; its end standing on the spine in its verdict's words and tone.
 */
function reviewerGroup(
  event: Extract<ActivityEvent, { kind: 'reviewer' }>,
  base: Base,
): ActivityGroup {
  const { round } = event.reviewer;
  if (event.stage === 'start') {
    return {
      ...base,
      kind: 'reviewer',
      milestone: true,
      title: `Running review of round ${round} started`,
      ...(event.model ? { summary: event.model } : {}),
      status: 'done',
    };
  }
  const review = event.review;
  const verdict = review ? verdictWords(review) : { text: 'Stopped', tone: 'warn' as const };
  return {
    ...base,
    kind: 'reviewer',
    milestone: true,
    title: `Running review of round ${round}: ${verdict.text}`,
    ...(review?.summary ? { detail: review.summary } : {}),
    ...(review?.error ? { detail: review.error } : {}),
    status: 'done',
    said: { text: verdict.text, tone: VERDICT_TONES[verdict.tone] },
  };
}

/** Nucleus's own events (NU2): an error, a turn interrupted, a conversation opened or ended. */
function nucleusGroup(entry: NucleusOwn, base: Base, context: Context): ActivityGroup {
  const agent = AGENT_NAMES[entry.agent ?? context.agent.kind ?? 'claude'];
  switch (entry.kind) {
    case 'error':
      return {
        ...base,
        kind: 'error',
        milestone: true,
        title: `Error: ${firstLine(entry.error)}`,
        ...(entry.details ? { detail: entry.details } : {}),
        status: 'failed',
      };
    case 'interrupted':
      return {
        ...base,
        kind: 'interrupted',
        milestone: false,
        title: 'Interrupted',
        status: 'cancelled',
      };
    case 'opened': {
      const on = [entry.model, entry.effort ? `${entry.effort} effort` : ''].filter(Boolean);
      return {
        ...base,
        kind: 'session',
        milestone: true,
        title: `A conversation opened on ${agent}`,
        ...(on.length > 0 ? { summary: on.join(', ') } : {}),
        status: 'done',
      };
    }
    default:
      return {
        ...base,
        kind: 'end',
        milestone: true,
        title: 'New conversation: this one ended',
        status: 'done',
      };
  }
}

/** What a question asks, its questions alone: "Which store?; Which plan?". */
export const questionsOf = (entry: Extract<ThreadEntry, { kind: 'asks' }>) =>
  (entry.questions ?? []).map((q) => q.question).join('; ');

/** Who sent a message, as its row on the Thread's spine heads it (V111, decision 1133). */
function senderName(from: PromptFrom, context: Context): string {
  if (from === 'person') return 'You';
  if (from === 'verdict') return 'Your verdict';
  return senderOf(from, context);
}

/** The first heading of a text, else its first line: what a folded brief shows. */
const headingOf = (text: string) => /^#{1,6}\s+(.+?)\s*#*\s*$/m.exec(text)?.[1] ?? firstLine(text);

/** Who sent a message, as a milestone's title starts (AR2, decision 741). */
function senderOf(from: PromptFrom, context: Context): string {
  switch (from) {
    case 'hive':
      return 'Hive';
    case 'nucleus':
      return context.nucleusName ?? 'Nucleus';
    case 'verdict':
      return 'The verdict';
    case 'merger':
    case 'check':
      return 'Symbiote';
    default:
      return 'You';
  }
}

/** A milestone event as its group; null for one the timeline leaves to the raw stream. */
export function milestone(
  event: Exclude<ActivityEvent, WorkEvent>,
  context: Context,
): ActivityGroup | null {
  const base = { key: event.key, ...times([event]), failures: 0, events: [event] };
  switch (event.kind) {
    case 'made': {
      const { from, base: sha } = event.workspace;
      const short = sha.slice(0, 7);
      const title = from ? `Workspace made from ${from} at ${short}` : `Workspace made at ${short}`;
      return { ...base, kind: 'made', milestone: false, title, status: 'done' };
    }
    case 'start': {
      const { entry, first } = event;
      const title = first
        ? `${AGENT_NAMES[context.agent.kind ?? 'claude']} started`
        : entry.source === 'resume'
          ? 'Continued'
          : entry.source === 'compact'
            ? 'Continued after compacting'
            : entry.source === 'clear'
              ? 'Started again: context cleared'
              : entry.source === 'fork'
                ? 'A copy of the session started'
                : 'Started again';
      return { ...base, kind: 'session', milestone: false, title, status: 'done' };
    }
    case 'prompt': {
      const { entry, first } = event;
      const from = promptFrom(entry, first);
      if (from === 'start') {
        return {
          ...base,
          kind: 'prompt',
          milestone: true,
          title: 'Symbiote’s prompt',
          summary: headingOf(entry.text),
          detail: entry.text,
          status: 'done',
          sender: 'Symbiote’s prompt',
          side: 'brief',
          text: entry.text,
        };
      }
      if (from === 'subagent') {
        return {
          ...base,
          kind: 'notice',
          milestone: false,
          title: 'A subagent handed back its report',
          detail: entry.text,
          status: 'done',
        };
      }
      if (from === 'task') {
        // In words, its entities decoded (V111, decision 1135): the call's own description first.
        const task = taskEnd(entry.text);
        const about = task?.call ? context.calls?.get(task.call)?.about : undefined;
        const words = task ? taskWords(task, about) : { text: 'A background task ended' };
        return {
          ...base,
          kind: 'notice',
          milestone: false,
          title: words.text,
          ...(words.code ? { summary: words.code } : {}),
          detail: entry.text,
          status: 'done',
        };
      }
      // Pasted text is said by its own first line, not its tag.
      const line = firstLine(entry.text.replace(/<\/?pasted_content[^>]*>/g, ''));
      return {
        ...base,
        kind: 'message',
        milestone: true,
        title: `${senderOf(from, context)}: ${line}`,
        ...(entry.text.trim() !== line ? { detail: entry.text } : {}),
        status: 'done',
        sender: senderName(from, context),
        from,
        side: from === 'person' || from === 'verdict' ? 'person' : 'symbiote',
        text: entry.text.replace(/<\/?pasted_content[^>]*>/g, '').trim(),
      };
    }
    case 'asks': {
      const { entry } = event;
      const waiting =
        context.lastAsks === event.key &&
        context.agent.state === 'needs-you' &&
        !context.agent.interrupted;
      const asked = askedFor(entry, context.worktree);
      const options = entry.questions?.[0]?.options ?? [];
      return {
        ...base,
        kind: 'asks',
        milestone: true,
        title: entry.questions ? `Asked: ${questionsOf(entry)}` : `Asked for p${asked.slice(1)}`,
        ...(options.length > 0 ? { summary: options.join(', ') } : {}),
        status: waiting ? 'waiting' : 'done',
        sender: AGENT_NAMES[context.agent.kind ?? 'claude'],
        side: 'agent',
        text: entry.questions ? questionsOf(entry) : asked,
      };
    }
    case 'report':
      return {
        ...base,
        kind: 'report',
        milestone: true,
        title: context.nucleus ? 'Answered' : 'Reported',
        summary: firstLine(event.entry.text).replace(/^#+\s*/, ''),
        detail: event.entry.text,
        status: 'done',
        sender: context.nucleus
          ? (context.nucleusName ?? 'Nucleus')
          : AGENT_NAMES[context.agent.kind ?? 'claude'],
        side: 'agent',
        text: event.entry.text,
        ...(event.tokens ? { tokens: event.tokens } : {}),
        ...(event.ms !== undefined ? { took: event.ms } : {}),
      };
    case 'confirm':
      return confirmGroup(event, base, context);
    case 'compact': {
      const done = event.after !== undefined;
      const trigger = (event.before ?? event.after)?.trigger;
      return {
        ...base,
        ...times([event, ...(event.after ? [{ ...event, at: event.after.at }] : [])]),
        kind: 'compact',
        milestone: false,
        title: done ? 'Its context compacted' : 'Compacting its context',
        ...(trigger ? { summary: trigger === 'auto' ? 'automatically' : 'asked' } : {}),
        ...(event.after?.summary ? { detail: event.after.summary } : {}),
        status: 'done',
      };
    }
    case 'nucleus':
      return nucleusGroup(event.entry, base, context);
    case 'end': {
      const said = endGroup(
        event.entry,
        context.agent.kind === 'codex' || event.entry.run !== undefined,
      );
      return { ...base, kind: 'end', milestone: said.status !== 'done', ...said };
    }
    case 'verdict':
      return {
        ...base,
        kind: 'verdict',
        milestone: true,
        title: `Review: ${VERDICTS[event.verdict.event]}`,
        detail: event.verdict.text,
        status: 'done',
      };
    case 'said':
      // Hive's running reviewer's words (V114, decision 1205): a message, as the writer's report.
      return {
        ...base,
        kind: 'message',
        milestone: true,
        title: `${event.reviewer.sender}: ${firstLine(event.text)}`,
        status: 'done',
        sender: event.reviewer.sender,
        side: 'reviewer',
        text: event.text,
      };
    case 'reviewer':
      return reviewerGroup(event, base);
    case 'unknown':
      return {
        ...base,
        kind: 'unknown',
        milestone: false,
        title: `Recorded: ${event.entry.kind}`,
        status: 'done',
      };
    default:
      // Claude Code's notices: the raw stream's; the question or the wait they announce has its own.
      return null;
  }
}
