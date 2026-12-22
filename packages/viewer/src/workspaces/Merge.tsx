import { useMemo, useState, type FormEvent } from 'react';
import type { MergeEntry, MergeList, WorkspaceList } from '@symbiote/core';
import { hrefOf } from '../shell/pages.js';
import { useShell } from '../shell/shell-context.js';
import { Capsule } from '../ui/Capsule.js';
import { postJson } from '../ui/http.js';
import { useInspector, InspectorButton } from '../ui/Inspector.js';
import { EditorIcon } from '../ui/icons.js';
import { MoreActions, type MenuAction } from '../ui/MoreActions.js';
import { Nothing, Reading } from '../ui/Nothing.js';
import { PageHead } from '../ui/PageHead.js';
import { tip } from '../ui/tip.js';
import { CAPSULE_SIGNS } from './AgentCapsule.js';
import { useChanges } from './ChangesPanel.js';
import { removeMerge } from './cleanup.js';
import { useSecondsWhile } from './clock.js';
import { mergeLog } from './log-stream.js';
import { LogPane } from './LogPane.js';
import { mergeCapsule } from './merge-capsule.js';
import { expectedCheck, mergePage } from './merge-steps.js';
import { MergeConflicts } from './MergeConflicts.js';
import { MergeInspector } from './MergeInspector.js';
import { conflictFiles, mergeButtons, mergeLive, type MergeAction } from './merges.js';
import { MergeSteps } from './MergeSteps.js';
import { replyMode } from './thread-items.js';
import { openReview } from './review-open.js';
import { reloadWorkspaces, useWorkspaces } from './useWorkspaces.js';

const ACTION_NAMES: Record<MergeAction, string> = {
  land: 'Land',
  approve: 'Approve',
  change: 'Request Changes',
  recheck: 'Check Again',
  send: 'Send to the Agent',
  'merge-commit': 'Merge Commit Instead',
  retry: 'Try Again',
  remove: 'Remove',
};

type View = 'steps' | 'log' | 'conflicts';
const VIEW_NAMES: Record<View, string> = { steps: 'Steps', log: 'Log', conflicts: 'Conflicts' };

/** The queue's entry for a branch: the one still in progress, else its last. */
export function mergeOf(merges: MergeList | null, branch: string): MergeEntry | undefined {
  const entries = merges?.merges.filter((e) => e.branch === branch) ?? [];
  return entries.find((e) => e.state !== 'landed') ?? entries.at(-1);
}

/**
 * A merge in Symbiote's queue (V26a, V29a, V93; V119): how it goes in the toolbar's middle; its steps, its
 * log (V46a) and, when it conflicted, its files with what the merger agent wrote or asks (V46c), one of them
 * at a time; beside it where it is in the queue and what it brings; at its foot a resolution to approve or a
 * question to answer (fix/merge-viewer-on-conflict).
 */
export function MergeView({ branch }: { branch: string }) {
  const { merges, list } = useWorkspaces();
  const entry = mergeOf(merges, branch);
  if (!merges || !entry) {
    return (
      <section className="page merge" aria-label={`Merge of ${branch}`}>
        <PageHead title="Merge" line={branch} />
        <div className="panes">
          <div className="pane">
            {merges ? (
              <Nothing title="No Merge">
                <p>{branch} is not in Symbiote’s merge queue.</p>
              </Nothing>
            ) : (
              <Reading>Reading the merges…</Reading>
            )}
          </div>
        </div>
      </section>
    );
  }
  return (
    <MergeEntryView
      key={entry.id}
      entry={entry}
      elsewhere={merges.elsewhere === true}
      send={entry.by !== 'hive' && sendable(list, entry.branch)}
    />
  );
}

/**
 * Whether a failed check can be sent to the branch's agent (AR2): its workspace's agent takes
 * messages (Claude Code or Codex with a session).
 */
function sendable(list: WorkspaceList | null, branch: string): boolean {
  const workspace = list?.workspaces.find((w) => w.branch === branch);
  if (!workspace) return false;
  return replyMode(workspace.agent) !== 'none';
}

function MergeEntryView({
  entry,
  elsewhere,
  send,
}: {
  entry: MergeEntry;
  elsewhere: boolean;
  send: boolean;
}) {
  const shell = useShell();
  const { merges, list, reviews } = useWorkspaces();
  const inspector = useInspector('symbiote.viewer.merge', 'changes');
  const [busy, setBusy] = useState(false);
  const [words, setWords] = useState('');
  // The person's pick, else the conflicts once there is a resolution to read or a question to answer.
  const [picked, setPicked] = useState<View | null>(null);
  /** The check's command its log is opened at. */
  const [command, setCommand] = useState<number | undefined>(undefined);
  const [file, setFile] = useState<{ path: string } | null>(null);
  const live = mergeLive([entry]);
  const now = useSecondsWhile(live) || Date.now();
  const { branch, into } = entry;
  const workspace = list?.workspaces.find((w) => w.branch === branch);
  const review = reviews?.reviews.find((r) => r.branch === branch);
  const verdict = review?.verdict?.event === 'approve' ? review.verdict : undefined;
  const queue = merges?.merges ?? [entry];
  const page = mergePage(entry, {
    queue,
    verdict,
    title: workspace?.title,
    expected: entry.check ? expectedCheck(queue, entry.check.commands) : undefined,
    push: merges?.push === true,
    now,
  });
  const changes = useChanges(branch, entry.updated, 0, workspace !== undefined);
  const files = useMemo(() => conflictFiles(entry), [entry]);
  const { button, foot, more } = mergeButtons(entry, { send });
  const views: View[] = files.length > 0 ? ['steps', 'conflicts', 'log'] : ['steps', 'log'];
  const view =
    picked && views.includes(picked) ? picked : foot && files.length > 0 ? 'conflicts' : 'steps';

  const say = (text: string, error = false) => shell?.notify({ text, ...(error ? { error } : {}) });
  const run = (work: Promise<unknown>) => {
    setBusy(true);
    work.catch((e: unknown) => say((e as Error).message, true)).finally(() => setBusy(false));
  };
  const post = (path: string, body: Record<string, string> = {}) =>
    postJson(path, { id: entry.id, ...body }).then(() => {
      setWords('');
      return reloadWorkspaces();
    });
  const act = (action: MergeAction) => {
    if (action === 'remove') {
      // Removed, its page gives way to the Overview (V91); `removeMerge` reads the list again (V57).
      run(
        removeMerge(entry).then((notice) => {
          shell?.notify(notice);
          shell?.navigate({ page: 'overview' });
        }),
      );
    } else if (action === 'send') {
      // The failed check typed into the branch's agent (AR2, decision 742): its workspace opens, where it
      // answers (fix/failed-merge-hides-workspace).
      run(
        postJson('/api/merges/send', { id: entry.id }).then(() => {
          say(`Sent the failed check to ${branch}’s agent`);
          shell?.navigate({ page: 'workspace', branch });
          return reloadWorkspaces();
        }),
      );
    } else {
      run(post(`/api/merges/${action}`));
    }
  };
  const ask = (event: FormEvent) => {
    event.preventDefault();
    if (!busy && words.trim() !== '') run(post('/api/merges/request-changes', { comments: words }));
  };
  const showLog = (at: number | undefined) => {
    setCommand(at);
    setPicked('log');
  };

  const model = mergeCapsule(entry, queue, now);
  const Sign = CAPSULE_SIGNS[model.tone];
  const menu: (MenuAction | null)[] = [
    ...(workspace
      ? [
          {
            label: 'Open Workspace',
            onSelect: () => shell?.navigate({ page: 'workspace', branch }),
          },
        ]
      : []),
    ...(review ? [{ label: 'Open Review', onSelect: () => run(openReview(branch)) }] : []),
    null,
    ...more.map((action) => ({
      label: action === 'remove' && live ? 'Take Out of the Queue' : ACTION_NAMES[action],
      disabled: busy,
      onSelect: () => act(action),
    })),
  ];
  // Approve lands a resolution whatever its check said: its button says so when it failed.
  const though =
    entry.check?.ok === false
      ? `Land the merge, though its check failed (${entry.check.failed ?? ''})`
      : undefined;
  return (
    <section
      className={view === 'log' ? 'page merge' : 'page merge under'}
      aria-label={`Merge of ${branch}`}
    >
      <PageHead
        title={page.title}
        line={
          <>
            {/* Its workspace's page, while it has one (fix/failed-merge-hides-workspace). */}
            {workspace ? (
              <a
                className="ref-branch"
                href={hrefOf({ page: 'workspace', branch })}
                {...tip('Open its workspace')}
              >
                {branch}
              </a>
            ) : (
              <span className="ref-branch">{branch}</span>
            )}{' '}
            into {into}
            {entry.strategy === 'fast-forward' && ', by fast-forward'}
          </>
        }
        activity={
          <Capsule
            className="merge-capsule"
            sign={<Sign />}
            word={model.word}
            label={model.title}
            progress={model.progress}
            {...(model.detail ? { detail: model.detail } : {})}
            {...(model.at ? { at: model.at } : {})}
          >
            <h2>{model.title}</h2>
            {model.says && <p>{model.says}</p>}
            {model.note && <p className="muted">{model.note}</p>}
          </Capsule>
        }
        actions={
          <>
            <div className="scopes" role="tablist" aria-label="Views">
              {views.map((name) => (
                <button
                  key={name}
                  type="button"
                  role="tab"
                  className={view === name ? 'scope active' : 'scope'}
                  aria-selected={view === name}
                  onClick={() => (name === 'log' ? showLog(undefined) : setPicked(name))}
                >
                  {VIEW_NAMES[name]}
                </button>
              ))}
            </div>
            <span className="tools">
              {workspace?.worktree.exists && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Open in VS Code"
                  {...tip('Open its worktree in VS Code', { side: 'bottom' })}
                  onClick={() =>
                    run(
                      postJson('/api/workspaces/open', { branch }).then(() =>
                        say('Opened in VS Code'),
                      ),
                    )
                  }
                >
                  <EditorIcon />
                </button>
              )}
              <MoreActions actions={menu} />
            </span>
            {button && (
              <button
                type="button"
                className={button === 'remove' ? 'button secondary' : 'button'}
                disabled={busy}
                onClick={() => act(button)}
              >
                {ACTION_NAMES[button]}
              </button>
            )}
          </>
        }
        end={<InspectorButton state={inspector} />}
      />
      <div className="panes">
        <div className="pane merge-main">
          {view === 'steps' && <MergeSteps entry={entry} page={page} onLog={showLog} />}
          {view === 'conflicts' && <MergeConflicts entry={entry} files={files} at={file} />}
          {view === 'log' && (
            <LogPane
              id={entry.id}
              source={mergeLog(entry.id)}
              label={`The log of ${branch}’s merge`}
              at={command}
              state={{
                running: ['merging', 'resolving', 'checking'].includes(entry.state),
                checking: entry.state === 'checking',
                ...(entry.check ? { commands: entry.check.commands } : {}),
              }}
              {...(entry.state === 'queued'
                ? {
                    nothing: (
                      <Nothing title="Nothing Written Yet">
                        <p>Its log starts when it is its turn to merge.</p>
                      </Nothing>
                    ),
                  }
                : {})}
            />
          )}
          {foot && (
            <form className="reply" onSubmit={ask}>
              <textarea
                aria-label={
                  foot === 'answer'
                    ? 'Your answer to the merger agent'
                    : 'What to change in the resolution'
                }
                placeholder={
                  foot === 'answer' ? 'Your answer to the merger agent' : 'What to change in it'
                }
                rows={1}
                value={words}
                onChange={(event) => setWords(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) ask(event);
                }}
              />
              <button
                type="submit"
                className={foot === 'answer' ? 'button' : 'button secondary'}
                disabled={busy || words.trim() === ''}
                {...tip(
                  foot === 'answer'
                    ? 'It resolves the conflicts again, with your answer'
                    : 'The merger agent answers again, with your words',
                  { keys: 'Ctrl+Enter', side: 'top' },
                )}
              >
                {foot === 'answer' ? 'Answer' : ACTION_NAMES.change}
              </button>
              {foot === 'review' && (
                <button
                  type="button"
                  className="button"
                  disabled={busy}
                  {...tip(though, { tone: 'warn', side: 'top' })}
                  onClick={() => act('approve')}
                >
                  Approve
                </button>
              )}
            </form>
          )}
        </div>
        <MergeInspector
          state={inspector}
          entry={entry}
          page={page}
          files={files}
          changes={workspace ? changes : undefined}
          send={send}
          elsewhere={elsewhere}
          onFile={(path) => {
            setFile({ path });
            setPicked('conflicts');
          }}
          onSaid={say}
        />
      </div>
    </section>
  );
}
