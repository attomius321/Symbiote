// The finished workspace picked in History (V77, decision 562; V119), read only: its name, what ran,
// how long and what became of its branch in a line, then its Thread (its activity in it since V111),
// Brief and Changes. No terminal, no reply, no Clean up.
import { useEffect, useState } from 'react';
import type { FinishedWorkspace, WorkspaceSummary } from '@symbiote/core';
import { longDate } from '../history/commits.js';
import { startDiff } from '../history/api.js';
import type { MergedRow } from '../overview/normal-overview.js';
import { useNucleusName } from '../shell/names.js';
import { useShell } from '../shell/shell-context.js';
import { getJson } from '../ui/http.js';
import { Loading } from '../ui/Loading.js';
import { Nothing, Reading } from '../ui/Nothing.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';
import type { Mode } from './activity/ActivityTimeline.js';
import { ExportMenu } from './activity/ExportMenu.js';
import { BriefTab } from './BriefTab.js';
import { ChangesSections, useChanges } from './ChangesPanel.js';
import { costWords, HISTORY_VIEWS, outcomeText, spanWords, type HistoryView } from './history.js';
import { startedWith } from './run-choices.js';
import { ThreadTab, useThread } from './ThreadTab.js';
import { AGENT_NAMES, briefTip, workspaceName } from './workspaces.js';

const VIEW_NAMES: Record<HistoryView, string> = {
  thread: 'Thread',
  brief: 'Brief',
  changes: 'Changes',
};

/** A finished workspace as its views read it (V77); null until read, the server's words if not. */
function useFinished(branch: string): WorkspaceSummary | string | null {
  const [read, setRead] = useState<WorkspaceSummary | string | null>(null);
  useEffect(() => {
    let gone = false;
    setRead(null);
    getJson<WorkspaceSummary>(`/api/workspaces/history?branch=${encodeURIComponent(branch)}`).then(
      (summary) => !gone && setRead(summary),
      (e: unknown) => !gone && setRead((e as Error).message),
    );
    return () => {
      gone = true;
    };
  }, [branch]);
  return read;
}

/** What is said in its thread when Symbiote kept none of its messages. */
function unrecorded(summary: WorkspaceSummary): string {
  const kind = summary.agent.kind;
  if (!kind || kind === 'claude') {
    return 'Its messages were not kept: Symbiote did not record them yet when it ran.';
  }
  return `${AGENT_NAMES[kind]} keeps its messages, not Symbiote.`;
}

export function FinishedPane({
  entry,
  merge,
  now,
  view,
  onView,
  mode,
  onMode,
}: {
  entry: FinishedWorkspace;
  /** Its merge, when it is one of the week's. */
  merge: MergedRow | undefined;
  now: number;
  view: HistoryView;
  onView: (view: HistoryView) => void;
  /** The thread as its timeline or as the events recorded. */
  mode: Mode;
  onMode: (mode: Mode) => void;
}) {
  const shell = useShell();
  const summary = useFinished(entry.branch);
  const nucleusName = useNucleusName();
  const workspace = summary && typeof summary !== 'string' ? summary : null;
  const [thread] = useThread(entry.branch, entry);
  const changes = useChanges(entry.branch, entry);
  const [opening, setOpening] = useState(false);

  const read = changes && typeof changes !== 'string' ? changes : null;
  const commits = read?.tip ? read.commits.count : 0;
  const agent = entry.agent && AGENT_NAMES[entry.agent.kind];
  const facts = [
    agent,
    spanWords(Date.parse(entry.finished) - Date.parse(entry.created)),
    commits > 0 ? plural(commits, 'commit') : '',
  ].filter(Boolean);
  const cost = entry.hive ? costWords(entry.hive, agent) : null;

  const say = (text: string, error = false) => shell?.notify({ text, ...(error ? { error } : {}) });
  const openChange = () => {
    if (!read?.tip) return;
    setOpening(true);
    startDiff({ base: read.base, head: read.tip }).then(
      (url) => window.location.assign(url),
      (e: unknown) => {
        setOpening(false);
        say((e as Error).message, true);
      },
    );
  };

  return (
    <section className="pane history-workspace" aria-label={`Workspace ${entry.branch}`}>
      <header className="history-head">
        <h2>
          <span {...tip(`${entry.branch}\n${briefTip(entry.brief)}`, { side: 'bottom' })}>
            {workspaceName(entry)}
          </span>
        </h2>
        <p className="history-facts">
          {facts.join(', ')}
          {cost && (
            <>
              {facts.length > 0 && ', '}
              <span className="history-cost" {...tip(cost.tip, { side: 'bottom' })}>
                {cost.total}
              </span>
            </>
          )}
          {(facts.length > 0 || cost) && '. '}
          <span
            className="history-outcome"
            {...tip(`Finished ${longDate(entry.finished)}\nStarted ${longDate(entry.created)}`, {
              side: 'bottom',
            })}
          >
            {outcomeText(entry, merge, now)}
          </span>
        </p>
        <div className="history-bar">
          <div className="scopes" role="tablist" aria-label="What it did">
            {HISTORY_VIEWS.map((name) => (
              <button
                key={name}
                type="button"
                role="tab"
                className={view === name ? 'scope active' : 'scope'}
                aria-selected={view === name}
                onClick={() => onView(name)}
              >
                {VIEW_NAMES[name]}
              </button>
            ))}
          </div>
          <div className="history-bar-end">
            {view === 'thread' && (
              <select
                aria-label="Show"
                value={mode}
                onChange={(event) => onMode(event.target.value as Mode)}
              >
                <option value="timeline">Timeline</option>
                <option value="raw">Raw Events</option>
              </select>
            )}
            <ExportMenu
              from={`/api/workspaces/activity/export?branch=${encodeURIComponent(entry.branch)}`}
            />
            <button
              type="button"
              className="button secondary"
              disabled={commits === 0 || opening}
              {...tip(
                commits === 0 && changes !== null
                  ? 'It has no commits to open'
                  : 'Its commits as a change: its files, and the graph of what changed',
              )}
              onClick={openChange}
            >
              {opening ? <Loading inline>Opening…</Loading> : 'Open the Change'}
            </button>
          </div>
        </div>
      </header>
      {typeof summary === 'string' && view !== 'changes' && (
        <Nothing title="It was not read">
          <p>{summary}</p>
        </Nothing>
      )}
      {summary === null && view !== 'changes' && <Reading>Reading it…</Reading>}
      {workspace && view === 'thread' && (
        <div className="workspace-activity">
          <ThreadTab
            workspace={workspace}
            thread={thread}
            version={entry}
            unrecorded={unrecorded(workspace)}
            shows={mode}
          />
        </div>
      )}
      {workspace && view === 'brief' && (
        <BriefTab
          text={workspace.brief}
          started={startedWith(workspace.agent, workspace.via, nucleusName)}
          documents={workspace.documents}
          removed
        />
      )}
      {view === 'changes' && (
        <div className="history-changes" role="group" aria-label="Changes">
          <ChangesSections
            branch={entry.branch}
            changes={changes}
            finished
            onPicked={() => {}}
            onSaid={say}
          />
        </div>
      )}
    </section>
  );
}
