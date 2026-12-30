// The sidebar's rows (V93, decisions 876, 877; V119, decision 1257), one shape in both modes: a sign
// for whose turn it is, the workspace's title and how long; under them its branch and its state in
// few words. Done is one line, its title and when. The words are `row-words.ts`'s and
// `workspace-groups.ts`'s (pure).
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { MergeEntry, WorkspaceSummary } from '@symbiote/core';
import {
  DoneIcon,
  FailedIcon,
  IdleIcon,
  PausedIcon,
  SpinIcon,
  StoppedIcon,
  TrashIcon,
  WaitingIcon,
  WarningIcon,
} from '../ui/icons.js';
import { clockClass } from '../ui/clock-words.js';
import { tip } from '../ui/tip.js';
import { useSecondsWhile } from '../workspaces/clock.js';
import { cleanUp, removeMerge } from '../workspaces/cleanup.js';
import { removableOnCard } from '../workspaces/merges.js';
import { mergeKey, useRemoving, workspaceKey } from '../workspaces/removing.js';
import {
  mergeRowWords,
  rowState,
  rowWords,
  type RowFindings,
  type RowTone,
} from '../workspaces/row-words.js';
import type { StartUnderWay } from '../workspaces/starting.js';
import { useMergeCheck } from '../workspaces/WorkspaceFacts.js';
import { workspaceName } from '../workspaces/workspaces.js';
import {
  hiveRowState,
  hiveRowWords,
  type HiveRowWords,
  type WorkspaceRow,
} from '../workspaces/workspace-groups.js';
import { mergedForCard } from '../workspaces/workspace-next.js';
import { hrefOf } from './pages.js';
import { useShell, type Notice } from './shell-context.js';

/** Whose turn it is, or how it ended (decision 1257): shape and colour both say it. */
const SIGNS: Record<RowTone, () => ReactNode> = {
  run: SpinIcon,
  you: WaitingIcon,
  fail: FailedIcon,
  gone: WarningIcon,
  idle: IdleIcon,
  ok: DoneIcon,
};

/** Hive's: what it stopped is stopped, not failed; a pause goes on by itself. */
const HIVE_SIGNS: Record<HiveRowWords['tone'], () => ReactNode> = {
  run: SpinIcon,
  you: WaitingIcon,
  fail: StoppedIcon,
  info: PausedIcon,
  idle: IdleIcon,
  ok: DoneIcon,
};

/** "12:44". */
export const hourMinute = (iso: string): string => {
  const date = new Date(iso);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

/** What a done row's bin does: its words, and the act. */
interface Remove {
  label: string;
  title: string;
  run: () => Promise<Notice>;
}

/**
 * A row. A click anywhere on it, or Enter on its title, opens it. What it leaves out (its tip) is
 * said whole for screen readers.
 */
function Row({
  sign: Sign,
  title,
  issue,
  when,
  branch,
  state,
  tipText,
  picked = false,
  flashed = false,
  busy = false,
  href,
  remove,
  onOpen,
  ...data
}: {
  sign: () => ReactNode;
  title: string;
  /** The issue it was started from (HV10b), before its name. */
  issue?: number | undefined;
  /** How long it has waited or worked, or when it ended. */
  when?: string | undefined;
  /** Its branch (V116); a row without one is one line. */
  branch?: string | undefined;
  /** Its state, in the words its line has room for. */
  state?: string | undefined;
  tipText: string;
  picked?: boolean;
  /** Just started: flashed once. */
  flashed?: boolean;
  /** Being made, cleaned up or removed: not to open. */
  busy?: boolean;
  /** A merge's address: its title is a link (V26). */
  href?: string | undefined;
  remove?: Remove | undefined;
  onOpen?: (() => void) | undefined;
  'data-branch'?: string;
  'data-merge'?: string;
  'data-group'?: string;
  'data-tone'?: string;
}) {
  const item = useRef<HTMLLIElement>(null);
  const [flash, setFlash] = useState(false);
  useLayoutEffect(() => {
    if (picked) item.current?.scrollIntoView({ block: 'nearest' });
  }, [picked]);
  useLayoutEffect(() => {
    if (!flashed) return;
    setFlash(true);
    const timer = setTimeout(() => setFlash(false), 1200);
    return () => clearTimeout(timer);
  }, [flashed]);
  const open = busy ? undefined : onOpen;
  const name = (
    <>
      {issue !== undefined && <span className="ws-row-issue">#{issue}</span>}
      {title}
    </>
  );
  const about = {
    className: 'workspace-about ws-row-title',
    'aria-current': picked ? ('true' as const) : undefined,
  };
  const [, ...rest] = tipText.split('\n');
  return (
    <li
      ref={item}
      className={[
        'workspace-row',
        'ws-row',
        state === undefined && 'small',
        picked && 'picked',
        flash && 'flash',
        busy && 'busy',
        remove && !busy && 'removable',
      ]
        .filter(Boolean)
        .join(' ')}
      {...data}
      {...(busy ? { 'aria-busy': true, 'aria-disabled': true } : {})}
      {...tip(tipText, { side: 'right' })}
      onClick={open}
    >
      <span className="ws-row-icon" aria-hidden="true">
        <Sign />
      </span>
      <span className="ws-row-head">
        {onOpen === undefined ? (
          // Not a row's button (`.workspace-about`): the arrows and the focus skip it.
          <span className="ws-row-title">{name}</span>
        ) : href !== undefined ? (
          <a
            {...about}
            {...(busy ? { 'aria-disabled': true } : { href })}
            onClick={(event) => {
              event.stopPropagation();
              event.preventDefault();
              open?.();
            }}
          >
            {name}
          </a>
        ) : (
          <button
            type="button"
            {...about}
            disabled={busy}
            onClick={(event) => {
              event.stopPropagation();
              open?.();
            }}
          >
            {name}
          </button>
        )}
        {when && <span className={clockClass('ws-row-when', when)}>{when}</span>}
      </span>
      {state !== undefined && (
        <span className="ws-row-line">
          <span className="ws-row-branch">{branch}</span>
          <span className="ws-row-state">{state}</span>
        </span>
      )}
      <span className="unseen">{rest.join('. ')}</span>
      {remove && !busy && <RowRemove {...remove} shown={picked} />}
    </li>
  );
}

/** What a clean-up takes with it, for the words of a row under way. */
const goesWith = (workspace: WorkspaceSummary): string =>
  mergedForCard(workspace) ? 'its worktree and its branch' : 'its worktree; the branch stays';

/**
 * A workspace's row in normal mode. One that waits for the person opens with its terminal focused
 * (V48's Respond, `onRespond`).
 */
export function WorkspaceRowItem({
  row,
  picked,
  flashed,
  findings,
  onPick,
  onRespond,
}: {
  row: WorkspaceRow;
  picked: boolean;
  flashed: boolean;
  findings?: RowFindings | undefined;
  onPick: () => void;
  onRespond: () => void;
}) {
  const { workspace, next } = row;
  const merge = useMergeCheck(workspace);
  // A working agent's turn, or its change's check (V120), ticks each second.
  const ticking =
    next.group === 'working' && (!!workspace.activity?.since || workspace.check !== undefined);
  const clock = useSecondsWhile(ticking);
  const words = rowWords(row, ticking ? clock : Date.now(), {
    merge,
    ...(findings ? { findings } : {}),
  });
  const name = workspaceName(workspace);
  // Being cleaned up (V57): disabled, saying so, until the list drops it; Clean up anyway from
  // its page reaches a row of any group.
  const cleaning = useRemoving(workspaceKey(workspace.branch));
  return (
    <Row
      sign={cleaning ? SpinIcon : SIGNS[words.tone]}
      title={name}
      issue={workspace.issue?.number}
      when={cleaning ? undefined : words.time}
      branch={workspace.branch}
      state={cleaning ? 'Cleaning up' : rowState(words)}
      tipText={cleaning ? `${name}\nCleaning up, ${goesWith(workspace)}` : words.tip}
      picked={picked}
      flashed={flashed}
      busy={cleaning}
      onOpen={next.group === 'waiting' ? onRespond : onPick}
      data-branch={workspace.branch}
      data-group={next.group}
      data-tone={cleaning ? 'idle' : words.tone}
    />
  );
}

/** A workspace's row in Hive mode (V92, decision 869): what Hive runs now ticks each second. */
export function HiveRowItem({
  workspace,
  picked,
  onPick,
}: {
  workspace: WorkspaceSummary;
  picked: boolean;
  onPick: () => void;
}) {
  const ticking = !!workspace.hive?.live || !!workspace.activity?.since;
  const clock = useSecondsWhile(ticking);
  const now = ticking ? clock : Date.now();
  const words = hiveRowWords(workspace, now);
  const { state, time } = hiveRowState(workspace, now);
  const name = workspaceName(workspace);
  return (
    <Row
      sign={HIVE_SIGNS[words.tone]}
      title={name}
      issue={workspace.issue?.number}
      when={time}
      branch={workspace.branch}
      state={state}
      tipText={`${name}\n${words.word}, ${words.detail}\n${workspace.branch}`}
      picked={picked}
      onOpen={onPick}
      data-branch={workspace.branch}
      data-tone={words.tone}
    />
  );
}

/** A merge in Symbiote's queue (V26): its workspace's title, its state and its check's clock. */
export function MergeRowItem({
  entry,
  title,
  picked,
  onPick,
}: {
  entry: MergeEntry;
  title: string | undefined;
  picked: boolean;
  onPick: () => void;
}) {
  const ticking = entry.state === 'checking' && !!entry.check?.started;
  const clock = useSecondsWhile(ticking);
  const words = mergeRowWords(entry, title, ticking ? clock : Date.now());
  // Being removed (V57): disabled, saying so, until the list drops it.
  const removing = useRemoving(mergeKey(entry.id));
  return (
    <Row
      sign={removing ? SpinIcon : SIGNS[words.tone]}
      title={words.title}
      when={removing ? undefined : words.time}
      branch={entry.branch}
      state={removing ? 'Leaving the queue' : rowState(words)}
      tipText={words.tip}
      picked={picked}
      busy={removing}
      href={hrefOf({ page: 'merge', branch: entry.branch })}
      onOpen={onPick}
      remove={
        removableOnCard(entry)
          ? {
              label: `Remove the merge of ${entry.branch}`,
              title: `Remove it from the queue\nWith its log: ${entry.into} keeps the merge`,
              run: () => removeMerge(entry),
            }
          : undefined
      }
      data-merge={entry.branch}
      data-tone={removing ? 'idle' : words.tone}
    />
  );
}

/** A done workspace's one line: its title, when it merged (today's), and a bin. */
export function DoneRowItem({
  workspace,
  at,
  picked,
  onPick,
  cleanable = true,
}: {
  workspace: WorkspaceSummary;
  /** When it merged, landed or was answered: today's rows show it. */
  at?: string | undefined;
  picked: boolean;
  onPick: () => void;
  /** Normal mode's: Hive cleans up its own. */
  cleanable?: boolean;
}) {
  const name = workspaceName(workspace);
  const cleaning = useRemoving(workspaceKey(workspace.branch));
  const answered = workspace.hive?.step === 'answered';
  const how = answered
    ? 'Answered: read its report'
    : `Merged into ${workspace.from ?? 'its branch'}`;
  return (
    <Row
      sign={cleaning ? SpinIcon : DoneIcon}
      title={name}
      issue={workspace.issue?.number}
      when={at ? hourMinute(at) : undefined}
      tipText={
        cleaning
          ? `${name}\nCleaning up, ${goesWith(workspace)}`
          : `${name}\n${how}\n${workspace.branch}`
      }
      picked={picked}
      busy={cleaning}
      onOpen={onPick}
      remove={
        cleanable
          ? {
              label: `Clean up ${name}`,
              title: 'Clean up\nRemove its sessions, its worktree and its merged branch',
              run: () => cleanUp(workspace.branch),
            }
          : undefined
      }
      data-branch={workspace.branch}
      data-group="done"
      data-tone={cleaning ? 'idle' : 'ok'}
    />
  );
}

/**
 * A workspace being made (V48): its row while Symbiote makes its branch and worktree and starts its
 * agent (~1 s); its own row takes its place once listed.
 */
export function StartingRow({ start }: { start: StartUnderWay }) {
  return (
    <Row
      sign={SpinIcon}
      title={start.name}
      branch={start.branch}
      state={start.agent ? `Starting ${start.agent}` : 'Starting'}
      tipText={`${start.name}\n${start.kind ? `${start.kind}, ` : ''}${start.branch}\nIts branch and worktree${start.agent ? `, then ${start.agent}` : ''}`}
      busy
      data-branch={start.branch}
      data-tone="run"
    />
  );
}

/**
 * A done workspace's or a landed merge's way out of the sidebar (V55): a bin over the row's end, on
 * its hover or focus. It runs at once; the row is disabled until the list drops it (V57). The one
 * shown gives way to the Overview (V91).
 */
function RowRemove({ label, title, run, shown }: Remove & { shown: boolean }) {
  const shell = useShell();
  return (
    <button
      type="button"
      className="icon-button card-remove"
      aria-label={label}
      {...tip(title)}
      onClick={(event) => {
        event.stopPropagation();
        run().then(
          (notice) => {
            shell?.notify(notice);
            if (shown) shell?.navigate({ page: 'overview' });
          },
          (e: unknown) => shell?.notify({ text: (e as Error).message, error: true }),
        );
      }}
    >
      <TrashIcon />
    </button>
  );
}
