// Git's toolbar (V66; V119: the window's one toolbar), in every state of the page.
import type { RefObject } from 'react';
import type { HistoryPage, HistoryScope, PullMode, SyncState } from '@symbiote/core';
import { BranchIcon } from '../ui/icons.js';
import { InspectorButton, type InspectorState } from '../ui/Inspector.js';
import { MoreActions, type MenuAction } from '../ui/MoreActions.js';
import { PageHead } from '../ui/PageHead.js';
import { tip } from '../ui/tip.js';
import { headLine } from './details.js';
import { FindBox } from './FindBox.js';
import { SyncBar, type SyncRun } from './SyncBar.js';

/**
 * The page's toolbar (V119, decision 1254): Git, and under it the branch checked out and how it stands
 * with its upstream; at the right what is listed, the remotes and what has no button (`more`), what
 * finds a commit, the details' button. While the commits are read, or cannot be, the same, with
 * nothing to press yet.
 */
export function GitHead({
  first,
  failed,
  sync,
  scope,
  onScope,
  panelOpen,
  onPanel,
  findRef,
  find,
  query,
  matches,
  cursor,
  step,
  syncing,
  runSync,
  more,
  details,
}: {
  /** The listing's first rows; null until they are read. */
  first: HistoryPage | null;
  /** They cannot be read. */
  failed: boolean;
  sync: SyncState | null;
  scope: HistoryScope;
  onScope: (scope: HistoryScope) => void;
  /** The branches over the commits, where the page has no room for them beside. */
  panelOpen: boolean;
  onPanel: () => void;
  findRef: RefObject<HTMLInputElement | null>;
  /** The search's words, kept by the page across listings. */
  find: { query: string; onQuery: (query: string) => void };
  /** The words searched, trimmed: the matches are shown only with some. */
  query: string;
  matches: number[] | null;
  cursor: number;
  step: (forward: boolean) => void;
  syncing: SyncRun | null;
  runSync: (run: SyncRun, mode?: PullMode) => void;
  /** The ⋯ menu: comparing, a branch at the commit picked, a checkout, the keys. */
  more: readonly (MenuAction | null)[];
  /** The details pane, which the toolbar's last button hides. */
  details: InspectorState;
}) {
  return (
    <PageHead
      className="git-bar"
      title="Git"
      line={
        first ? headLine(first.branch, sync, first.head ?? undefined) : failed ? undefined : null
      }
      actions={
        <>
          <button
            type="button"
            className="icon-button branches-toggle"
            aria-label="Branches"
            aria-expanded={panelOpen}
            {...tip('Branches', { keys: '/', side: 'bottom' })}
            onClick={onPanel}
          >
            <BranchIcon />
          </button>
          <select
            className="git-scope"
            aria-label="Commits of"
            value={scope}
            onChange={(event) => {
              onScope(event.target.value as HistoryScope);
              // The page's own keys (j, k) are the pop-up's while it has the focus.
              event.target.blur();
            }}
          >
            <option value="all">All Branches</option>
            <option value="current">This Branch{first?.branch ? ` (${first.branch})` : ''}</option>
          </select>
          <div className="tools">
            <SyncBar sync={sync} running={syncing} onRun={runSync} />
            <MoreActions actions={more} />
          </div>
          <FindBox
            inputRef={findRef}
            query={find.query}
            matches={query ? matches : null}
            at={matches ? matches.indexOf(cursor) : -1}
            onQuery={find.onQuery}
            onStep={step}
          />
        </>
      }
      end={<InspectorButton state={details} />}
    />
  );
}
