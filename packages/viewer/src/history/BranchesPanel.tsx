import { memo, useMemo, type MouseEvent, type ReactNode, type RefObject } from 'react';
import type { HistoryRefs, HistoryScope, RefList, StashEntry } from '@symbiote/core';
import { stashWords } from './actions.js';
import { branchTree, type PanelEntry } from './branches.js';
import { reviewTip, type ReviewMark } from './branchReviews.js';
import { longDate, relativeDate } from './commits.js';
import { WorkspaceMark } from '../workspaces/WorkspaceMark.js';
import { shortAge } from '../workspaces/workspaces.js';
import type { FirstBranch } from '../workspaces/workspace-groups.js';
import type { AgentChip } from '../workspaces/workspace-next.js';
import { BranchIcon, ChevronIcon, FolderIcon, StashIcon, TagIcon } from '../ui/icons.js';
import { FindField, Reading } from '../ui/Nothing.js';
import { tip } from '../ui/tip.js';

type BranchEntry = Extract<PanelEntry, { kind: 'branch' }>;
type TagEntry = Extract<PanelEntry, { kind: 'tag' }>;

/** `↑2 ↓1`, and what it means. */
function tracking(entry: BranchEntry): { text: string; title: string } | null {
  if (!entry.upstream) return null;
  if (entry.gone) return { text: 'Gone', title: `${entry.upstream} was deleted` };
  const parts: string[] = [];
  const says: string[] = [];
  if (entry.ahead) {
    parts.push(`↑${entry.ahead}`);
    says.push(
      `${entry.ahead} commit${entry.ahead === 1 ? '' : 's'} not pushed to ${entry.upstream}`,
    );
  }
  if (entry.behind) {
    parts.push(`↓${entry.behind}`);
    says.push(`${entry.behind} not pulled`);
  }
  return parts.length === 0 ? null : { text: parts.join(' '), title: says.join(', ') };
}

/** What the pane's rows do, from the page. */
interface Does {
  onToggle: (key: string) => void;
  /** A click: to the branch's tip. */
  onGo: (entry: BranchEntry) => void;
  /** A double-click: checks the branch out (V66d). */
  onCheckout: (entry: BranchEntry) => void;
  /** A right-click: the branch's menu at a point of the window (V66d). */
  onMenu: (entry: BranchEntry, x: number, y: number) => void;
  /** The same for a tag (V119). */
  onGoTag: (tag: TagEntry) => void;
  onCheckoutTag: (tag: TagEntry) => void;
  onTagMenu: (tag: TagEntry, x: number, y: number) => void;
}

/**
 * The branches (V10b), the page's left pane (V119, decision 1255): Local, each remote, by folder, and
 * the tags, a group each, then the stashes (decision 639), a filter at the foot. A click goes to a
 * branch's or a tag's commit, a double-click checks it out and a right-click opens its menu (V66d); a
 * click on a stash opens its. Local lists the workspaces that need the person first (V23, `first`).
 * Where the page has no room for it, it is shown only while `open`, over the rows.
 */
export const BranchesPanel = memo(function BranchesPanel({
  refs,
  failed,
  tags,
  scope,
  current,
  marks,
  agents,
  first,
  open,
  filter,
  onFilter,
  toggled,
  filterRef,
  stashes,
  onStash,
  ...does
}: Does & {
  /** Null until the branches are listed; `failed`: they will not be. */
  refs: HistoryRefs | null;
  failed: boolean;
  tags: RefList['tags'];
  scope: HistoryScope;
  current: string | null;
  /** Each reviewed branch's mark, by ref name (V15, V16). */
  marks: ReadonlyMap<string, ReviewMark>;
  /** Each workspace's mark by ref name, a link to the workspace (V18b). */
  agents: ReadonlyMap<string, AgentChip & { href: string }>;
  /** The workspaces' branches Local lists first, with when their agent last acted (V23). */
  first: readonly FirstBranch[];
  open: boolean;
  /** The filter, and what is flipped open or closed: kept by the page across listings. */
  filter: string;
  onFilter: (filter: string) => void;
  toggled: ReadonlySet<string>;
  filterRef: RefObject<HTMLInputElement | null>;
  /** The stashes, newest first (decision 639). */
  stashes: readonly StashEntry[];
  /** A stash's menu at a point of the window: apply, pop, drop. */
  onStash: (stash: StashEntry, x: number, y: number) => void;
}) {
  const entries = useMemo(
    () =>
      refs
        ? branchTree(refs, { current, filter, toggled, first: first.map((f) => f.branch), tags })
        : [],
    [refs, current, filter, toggled, first, tags],
  );
  // Remote branches' names hold their remote: only the local entries match.
  const ages = useMemo(() => new Map(first.map((f) => [f.branch, f.at] as const)), [first]);
  const needle = filter.trim().toLowerCase();
  const shownStashes = stashes.filter((s) => stashWords(s).toLowerCase().includes(needle));
  const stashesOpen = needle !== '' || !toggled.has('stashes');
  return (
    <aside
      className={open ? 'pane list-pane branches open' : 'pane list-pane branches'}
      aria-label="Branches"
    >
      {!refs && !failed ? (
        <Reading>Listing branches…</Reading>
      ) : !refs ? (
        <div className="nothing branches-none">
          <p>The branches are not listed</p>
        </div>
      ) : entries.length === 0 && shownStashes.length === 0 ? (
        <div className="nothing branches-none">
          <p>
            {needle ? `No branch or tag has “${filter.trim()}” in its name` : 'No branches yet'}
          </p>
        </div>
      ) : (
        <ul className="list-rows branches-list">
          {entries.map((entry) => {
            // A workspace's mark: its own link beside the entry (no link inside a button).
            const agent = entry.kind === 'branch' ? agents.get(entry.name) : undefined;
            return (
              <li key={entry.key} className={agent ? 'has-workspace' : undefined}>
                <Entry
                  entry={entry}
                  scope={scope}
                  mark={entry.kind === 'branch' ? marks.get(entry.name) : undefined}
                  acted={entry.kind === 'branch' ? ages.get(entry.name) : undefined}
                  {...does}
                />
                {agent && <WorkspaceMark chip={agent} />}
              </li>
            );
          })}
          {shownStashes.length > 0 && (
            <li>
              <Group
                label="Stashes"
                count={shownStashes.length}
                open={stashesOpen}
                onToggle={() => does.onToggle('stashes')}
              />
              {stashesOpen && (
                <ul className="branches-stashes" aria-label="Stashes">
                  {shownStashes.map((stash) => (
                    <li key={stash.sha}>
                      <Stash stash={stash} onStash={onStash} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )}
        </ul>
      )}
      <div className="list-foot">
        <FindField filter>
          <input
            ref={filterRef}
            type="text"
            className="branches-filter"
            placeholder="Filter branches"
            aria-label="Filter branches"
            aria-keyshortcuts="/"
            spellCheck={false}
            value={filter}
            {...tip('Filter branches and tags', { keys: '/' })}
            onChange={(event) => onFilter(event.target.value)}
            onKeyDown={(event) => {
              // Enter goes to the first one listed: type a few letters, then Enter. (Escape
              // leaves the field, keeping the filter, as everywhere in the viewer.)
              if (event.key !== 'Enter') return;
              const found = entries.find((e) => e.kind === 'branch' || e.kind === 'tag');
              if (found?.kind === 'tag') does.onGoTag(found);
              else if (found?.kind === 'branch' && !(found.row === null && scope === 'all'))
                does.onGo(found);
            }}
          />
        </FindField>
      </div>
    </aside>
  );
});

/** A group's name, which folds it, and how many it has. */
function Group({
  label,
  count,
  open,
  onToggle,
}: {
  label: string;
  count: number;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <h2 className="list-group branches-section">
      <button type="button" className="branches-fold" aria-expanded={open} onClick={onToggle}>
        <span className="branches-name">{label}</span>
        <ChevronIcon open={open} />
      </button>
      <span className="count">{count}</span>
    </h2>
  );
}

function Stash({
  stash,
  onStash,
}: {
  stash: StashEntry;
  onStash: (stash: StashEntry, x: number, y: number) => void;
}) {
  const menu = (event: MouseEvent) => {
    event.preventDefault();
    onStash(stash, event.clientX, event.clientY);
  };
  return (
    <button
      type="button"
      className="list-row branches-stash"
      aria-haspopup="menu"
      {...tip(
        `${stash.message}${stash.branch ? `\nMade on ${stash.branch}` : ''}\n${longDate(stash.date)}`,
      )}
      onClick={menu}
      onContextMenu={menu}
    >
      <StashIcon />
      <span className="list-name branches-name">{stashWords(stash)}</span>
      <span className="list-end branches-age">{shortAge(stash.date, Date.now())}</span>
    </button>
  );
}

function Entry({
  entry,
  scope,
  mark,
  acted,
  onToggle,
  onGo,
  onCheckout,
  onMenu,
  onGoTag,
  onCheckoutTag,
  onTagMenu,
}: Does & {
  entry: PanelEntry;
  scope: HistoryScope;
  mark: ReviewMark | undefined;
  /** When its workspace's agent last acted (V23). */
  acted: string | undefined;
}) {
  if (entry.kind === 'section') {
    return (
      <Group
        label={entry.label}
        count={entry.count}
        open={entry.open}
        onToggle={() => onToggle(entry.key)}
      />
    );
  }
  if (entry.kind === 'more') {
    return (
      <button type="button" className="list-row branches-more" onClick={() => onToggle(entry.key)}>
        Show All {entry.count} Tags
      </button>
    );
  }
  if (entry.kind === 'tag') {
    return (
      <button
        type="button"
        className="list-row branches-tag"
        {...tip(entry.name)}
        onClick={() => onGoTag(entry)}
        onDoubleClick={() => onCheckoutTag(entry)}
        onContextMenu={(event) => {
          event.preventDefault();
          onTagMenu(entry, event.clientX, event.clientY);
        }}
      >
        <TagIcon />
        <span className="list-name branches-name">{entry.name}</span>
      </button>
    );
  }
  // A folder's rows under its name: past its icon.
  const indent = { paddingLeft: 10 + entry.depth * 26 };
  if (entry.kind === 'folder') {
    return (
      <button
        type="button"
        className="list-row branches-folder"
        style={indent}
        aria-expanded={entry.open}
        onClick={() => onToggle(entry.key)}
      >
        <FolderIcon />
        <span className="list-name branches-name">{entry.label}</span>
        <span className="list-end branches-count">{entry.count}</span>
        <ChevronIcon open={entry.open} />
      </button>
    );
  }
  return <Branch {...{ entry, scope, mark, acted, indent, onGo, onCheckout, onMenu }} />;
}

/** A branch: its name; at its end how it stands, the one checked out saying so. */
function Branch({
  entry,
  scope,
  mark,
  acted,
  indent,
  onGo,
  onCheckout,
  onMenu,
}: Pick<Does, 'onGo' | 'onCheckout' | 'onMenu'> & {
  entry: BranchEntry;
  scope: HistoryScope;
  mark: ReviewMark | undefined;
  acted: string | undefined;
  indent: { paddingLeft: number };
}) {
  const track = tracking(entry);
  // Under "This Branch" a tip not listed is in every branch's history: the click goes there.
  const unlisted = entry.row === null && scope === 'all';
  const hint = entry.hidden
    ? `${entry.name}\nHidden from the graph: right-click to show it again`
    : unlisted
      ? `${entry.name}\nIts commits are not in this clone's history`
      : acted
        ? `${entry.name}\nLast agent action ${relativeDate(acted, Date.now())}, ${longDate(acted)}`
        : entry.name;
  const says: ReactNode = entry.current ? 'Checked out' : entry.hidden ? 'Hidden' : null;
  return (
    <button
      type="button"
      className={`list-row branches-branch${entry.current ? ' current' : ''}${unlisted ? ' unlisted' : ''}`}
      style={indent}
      {...tip(hint)}
      // A hidden branch is not listed either, but its menu shows it again.
      aria-disabled={(unlisted && !entry.hidden) || undefined}
      onClick={() => !unlisted && onGo(entry)}
      onDoubleClick={() => onCheckout(entry)}
      onContextMenu={(event) => {
        event.preventDefault();
        onMenu(entry, event.clientX, event.clientY);
      }}
    >
      <BranchIcon />
      <span className="list-name branches-name">{entry.label}</span>
      {mark && (
        <span className={`ref-review ref-review-${mark.tone}`} {...reviewTip(mark)}>
          {mark.mark}
        </span>
      )}
      {track && (
        <span
          className={entry.gone ? 'list-end branches-track gone' : 'list-end branches-track'}
          {...tip(track.title, { tone: entry.gone ? 'bad' : undefined })}
        >
          {track.text}
        </span>
      )}
      {says && <span className="list-end branches-says">{says}</span>}
    </button>
  );
}
