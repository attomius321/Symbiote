import { useEffect, useState } from 'react';
import type { OrchestratorState } from '@symbiote/core';
import { useHive } from '../shell/hive.js';
import { useNucleusName } from '../shell/names.js';
import { useShell } from '../shell/shell-context.js';
import { Help } from '../ui/Help.js';
import { getJson } from '../ui/http.js';
import { ActivityIcon, CopyIcon, DownloadIcon } from '../ui/icons.js';
import { MoreActions } from '../ui/MoreActions.js';
import { PageHead } from '../ui/PageHead.js';
import { tip } from '../ui/tip.js';
import { Views } from '../ui/Views.js';
import type { Mode } from '../workspaces/activity/ActivityTimeline.js';
import { copyFrom, exportAddress } from '../workspaces/activity/ExportMenu.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import {
  folderName,
  PageAgentBody,
  PageAgentCapsule,
  RENEW_TIP,
  usePageAgent,
} from './Conversation.js';
import { NucleusActivity, useNucleusWork } from './NucleusActivity.js';
import { nucleusMay } from './page-agent.js';

/** Nucleus's two views (NU2): its terminal, and what it did. */
type View = 'terminal' | 'activity';
const VIEWS = { terminal: 'Terminal', activity: 'Activity' } as const;

/** `?activity` opens its Activity (NU2), as a workspace's address does its thread. */
const viewOfUrl = (): View =>
  new URLSearchParams(window.location.search).has('activity') ? 'activity' : 'terminal';

const API = '/api/nucleus';
const EXPORT = `${API}/activity/export`;

/** Whether the person keeps limits on Alpha Ceph (NU12), Hive on; null while it is not known. */
function useLimits(hive: boolean): boolean | null {
  const [limits, setLimits] = useState<boolean | null>(null);
  useEffect(() => {
    if (!hive) return;
    let live = true;
    getJson<OrchestratorState>('/api/hive/orchestrator')
      .then((read) => live && setLimits(read.limits))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [hive]);
  return hive ? limits : null;
}

/**
 * Nucleus (V35; Scout until NU1): an agent in the checkout; since MC1 it carries workspaces from a
 * start to a merge through Symbiote's tools, asking the person to confirm what changes a branch's
 * fate; since NU1 it searches the web and reads pages. The page is its terminal (V50), opened with no
 * question, which the terminal takes, and what it did (NU2). Nothing on it picks its agent, model or
 * level (V78, decision 569): Settings does, and the line under its name says what the conversation
 * runs on; New Conversation starts the next on Settings'. While Hive mode is on it is Alpha Ceph
 * (decision 682). What it does, waits for, or was started as stands in the toolbar's middle (V119).
 */
export function NucleusPage() {
  const { nucleus: read } = useWorkspaces();
  const shell = useShell();
  const name = useNucleusName();
  const hive = useHive();
  const limits = useLimits(hive);
  const [view, setView] = useState<View>(viewOfUrl);
  const [shows, setShows] = useState<Mode>('timeline');
  const show = (next: View) => {
    setView(next);
    const url = new URL(window.location.href);
    url.search = next === 'activity' ? '?activity' : '';
    window.history.replaceState(window.history.state, '', url);
  };
  const agent = usePageAgent(API, read);
  const work = useNucleusWork(read, view === 'activity');
  const copy = () =>
    copyFrom(exportAddress(EXPORT, 'markdown')).then(
      () => shell?.notify({ text: 'Copied the activity as Markdown' }),
      (e: unknown) => shell?.notify({ text: (e as Error).message, error: true }),
    );
  return (
    <section
      className={view === 'activity' ? 'page nucleus under' : 'page nucleus'}
      aria-labelledby="nucleus-title"
    >
      <PageHead
        title={name}
        titleId="nucleus-title"
        beside={
          <Help label={`About ${name}`}>
            <p>
              Where something is decided, why it works this way, what touches it; and your
              workspaces from a start to a merge: what waits for you, a plan to answer, a branch’s
              review, its merge.{' '}
              {nucleusMay(name, {
                hive,
                free: limits === false && agent.conversation?.free === true,
              })}
            </p>
            <p>
              Ask in its terminal. Settings sets the model and effort each conversation starts on: a
              running one keeps its own, and New Conversation starts the next on Settings’.
            </p>
          </Help>
        }
        line={
          read ? (
            <span {...tip(read.checkout, { code: true, side: 'bottom' })}>
              In {folderName(read.checkout)}
              {agent.on ? `, ${agent.on}` : ''}
            </span>
          ) : null
        }
        activity={
          <PageAgentCapsule
            conversation={agent.conversation}
            name={name}
            live={work.live}
            limits={limits}
            starting={agent.busy && agent.live}
            {...(view === 'activity' ? { onTerminal: () => show('terminal') } : {})}
            onRenew={agent.renew}
          />
        }
        actions={
          <>
            <Views names={VIEWS} shown={view} onShow={show} />
            <span className="tools">
              <MoreActions
                actions={[
                  {
                    label: 'Show Raw Events',
                    icon: ActivityIcon,
                    title: 'In its activity, every line as Symbiote recorded it',
                    checked: shows === 'raw',
                    onSelect: () => {
                      setShows(shows === 'raw' ? 'timeline' : 'raw');
                      show('activity');
                    },
                  },
                  null,
                  {
                    label: 'Export Activity as Markdown',
                    icon: DownloadIcon,
                    download: exportAddress(EXPORT, 'markdown'),
                  },
                  {
                    label: 'Export Activity as JSON Lines',
                    icon: DownloadIcon,
                    download: exportAddress(EXPORT, 'jsonl'),
                  },
                  {
                    label: 'Copy Activity as Markdown',
                    icon: CopyIcon,
                    onSelect: () => void copy(),
                  },
                ]}
              />
            </span>
            {agent.conversation && (
              <button
                type="button"
                className="button secondary"
                disabled={agent.busy}
                {...tip(RENEW_TIP, { side: 'bottom' })}
                onClick={agent.renew}
              >
                New Conversation
              </button>
            )}
          </>
        }
      />
      <div className="panes">
        <div className="pane">
          {view === 'activity' ? (
            <NucleusActivity
              work={work}
              worktree={read?.checkout ?? ''}
              name={name}
              shows={shows}
            />
          ) : (
            <PageAgentBody name={name} api={API} agent={agent} />
          )}
        </div>
      </div>
    </section>
  );
}
