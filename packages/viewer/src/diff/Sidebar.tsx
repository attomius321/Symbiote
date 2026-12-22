// A review's own list, in the sidebar's place (V119, decision 1254), the same on Files and on Graph: the
// change's files with their findings and comments, or its changed symbols; how far the review is.
import { useCallback, useContext, useLayoutEffect, useMemo, useRef } from 'react';
import type { Finding, Graph, GraphNode, ReviewFile } from '@symbiote/core';
import { groupOf, label } from '../graph/flow.js';
import { projectOf } from '../graph/projects.js';
import { PageSidebar, SidebarPlaceContext } from '../shell/PageSidebar.js';
import { FindField } from '../ui/Nothing.js';
import { CheckIcon, CloseIcon, SpinIcon } from '../ui/icons.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';
import { ChangeList } from './ChangeList.js';
import type { Draft } from './comments.js';
import { FileList, useListFolds } from './FileList.js';
import {
  reviewItems,
  viewedIn,
  type FileChanges,
  type FindingFold,
  type Marks,
  type ProgressLine,
} from './review.js';
import { draftsByFile, fileHolding, findingsByFile } from './review-list.js';

/** The list's two sides. */
export type SidebarTab = 'files' | 'changes';

const NO_DRAFTS: readonly Draft[] = [];
const NONE: ReadonlySet<string> = new Set();
const NO_FINDINGS: ReadonlyMap<string, Finding[]> = new Map();
const NO_COMMENTS: ReadonlyMap<string, Draft[]> = new Map();

/** What a comment is on: its symbol; a line no symbol holds by its path and line (V60). */
function draftName(draft: Draft, nodes: ReadonlyMap<string, GraphNode>): string {
  if (draft.symbol !== undefined) {
    const node = nodes.get(draft.symbol);
    return node ? label(node) : draft.symbol;
  }
  const where = draft.anchor ?? draft.was;
  return where ? `${where.path}:${where.line}` : 'the change';
}

interface Props {
  graph: Graph;
  /** The change's files, in order of risk. */
  files: readonly ReviewFile[];
  /** The file shown, on the Files page; null on Graph, where the pick says it. */
  shownFile: string | null;
  marks: Marks;
  /** The findings listed, worst first, and the settled signature changes folded (V100). */
  findings: { shown: Finding[]; folds: FindingFold[] };
  /** How far the review is (V108). */
  line: ProgressLine;
  changes: FileChanges[];
  /** The changes the search leaves. */
  shown: FileChanges[];
  search: string;
  onSearch: (search: string) => void;
  /** `/` pressed so many times: the list shows, its find field takes the focus. */
  find: number;
  tab: SidebarTab;
  onTab: (tab: SidebarTab) => void;
  /** A finding asked for: its row, out of a fold, takes the focus; then `onAsked`. */
  asked: Finding | null;
  onAsked: () => void;
  reviewed: ReadonlySet<string>;
  stale: ReadonlySet<string>;
  selected: string | null;
  onToggleReviewed: (id: string) => void;
  /** With `--since`: the earlier head, while only what changed since it is listed. */
  since: string | null;
  onEverything: () => void;
  project: string | null;
  onProject: (folder: string | null) => void;
  collapsed: ReadonlySet<string>;
  onCollapse: (folder: string) => void;
  /** The review's comments; absent where the page takes none. */
  drafts?: readonly Draft[] | undefined;
  onOpenDraft: (draft: Draft) => void;
  onRemoveDraft: (id: string) => void;
  /** Shows a file's changes, a symbol's: on Files its lines, on Graph its card. */
  onFile: (path: string) => void;
  onSymbol: (id: string) => void;
}

export function Sidebar({
  graph,
  files,
  shownFile,
  marks,
  findings,
  line,
  changes,
  shown,
  search,
  onSearch,
  find,
  tab,
  onTab,
  asked,
  onAsked,
  reviewed,
  stale,
  selected,
  onToggleReviewed,
  since,
  onEverything,
  project,
  onProject,
  collapsed,
  onCollapse,
  drafts = NO_DRAFTS,
  onOpenDraft,
  onRemoveDraft,
  onFile,
  onSymbol,
}: Props) {
  const nodes = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph]);
  const total = useMemo(() => reviewItems(changes).length, [changes]);
  const under = useMemo(
    () => findingsByFile(files, graph, findings.shown),
    [files, graph, findings.shown],
  );
  const comments = useMemo(() => draftsByFile(files, graph, drafts), [files, graph, drafts]);
  const commented = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { symbol } of drafts) {
      if (symbol !== undefined) counts.set(symbol, (counts.get(symbol) ?? 0) + 1);
    }
    return counts;
  }, [drafts]);
  const viewed = useMemo(
    () => new Set(files.filter((f) => viewedIn(marks, f.path)).map((f) => f.path)),
    [files, marks],
  );
  const pickedFile = useMemo(
    () => (selected === null ? null : fileHolding(files, graph, selected)),
    [files, graph, selected],
  );
  const onGraph = shownFile === null;
  const grouped = changes.some((f) => f.project);
  const name = useCallback((draft: Draft) => draftName(draft, nodes), [nodes]);
  const onFinding = useCallback((finding: Finding) => onSymbol(finding.symbol), [onSymbol]);

  const folds = useListFolds();
  const askedIn = asked && files.find((file) => under.get(file.path)?.includes(asked))?.path;
  if (askedIn && folds.folded.has(askedIn)) folds.onFold(askedIn);

  // `/` (V9a's search, on both pages since V119): the field once the list shows, which may take the
  // frame a render of its own.
  const context = useContext(SidebarPlaceContext);
  const place = useRef(context);
  useLayoutEffect(() => {
    place.current = context;
  });
  useLayoutEffect(() => {
    if (find === 0) return;
    place.current?.show();
    const focus = () => document.getElementById('change-search')?.focus();
    focus();
    const later = requestAnimationFrame(focus);
    return () => cancelAnimationFrame(later);
  }, [find]);

  return (
    <PageSidebar
      label="Review"
      head={
        <>
          <ListSwitch tab={tab} onTab={onTab} total={total} />
          {tab === 'changes' && (
            <ChangeSearch
              search={search}
              onSearch={onSearch}
              matches={reviewItems(shown).length}
              total={total}
              onFirst={() => {
                const first = shown[0]?.symbols[0];
                if (first) onSymbol(first.id);
              }}
            />
          )}
        </>
      }
      foot={<ReviewProgress line={line} tab={tab} />}
    >
      {tab === 'changes' ? (
        <ChangeList
          changes={changes}
          shown={shown}
          search={search}
          reviewed={reviewed}
          stale={stale}
          // On Files, the pick only while its file is the one shown.
          selected={onGraph || pickedFile === shownFile ? selected : null}
          commented={commented}
          since={since}
          onEverything={onEverything}
          project={project}
          onProject={onProject}
          collapsed={collapsed}
          onCollapse={onCollapse}
          onSelect={onSymbol}
          onToggleReviewed={onToggleReviewed}
        />
      ) : files.length === 0 ? (
        <p className="list-none">No file changed.</p>
      ) : (
        <FileList
          files={files}
          viewed={viewed}
          current={shownFile ?? pickedFile}
          selected={onGraph ? selected : null}
          findings={under}
          drafts={comments.under}
          loose={comments.rest}
          settled={findings.folds}
          {...folds}
          asked={asked}
          onAsked={onAsked}
          projectOf={(finding) => {
            const node = nodes.get(finding.symbol);
            const file = node && groupOf(node).file;
            return grouped && file ? projectOf(file, graph.projects ?? []) : undefined;
          }}
          grouped={grouped}
          draftName={name}
          onOpen={onFile}
          onFinding={onFinding}
          onOpenDraft={onOpenDraft}
          onRemoveDraft={onRemoveDraft}
        />
      )}
    </PageSidebar>
  );
}

/** The list while the pair is analyzed (V90): git's files; the rest comes with the graph. */
export function FilesOnly({
  files,
  shownFile,
  waits,
  onFile,
}: {
  files: readonly ReviewFile[];
  shownFile: string | null;
  /** The graph is being built: the comments wait for it. */
  waits: boolean;
  onFile: (path: string) => void;
}) {
  const folds = useListFolds();
  return (
    <PageSidebar
      label="Review"
      {...(waits
        ? {
            foot: (
              <span className="files-waiting">
                <SpinIcon /> Comments open once the graph is built.
              </span>
            ),
          }
        : {})}
    >
      <h2 className="list-group files-alone">
        Files <span className="count">{files.length > 0 && files.length}</span>
      </h2>
      <FileList
        files={files}
        viewed={NONE}
        current={shownFile}
        selected={null}
        findings={NO_FINDINGS}
        drafts={NO_COMMENTS}
        loose={NO_DRAFTS}
        settled={[]}
        {...folds}
        projectOf={() => undefined}
        grouped={false}
        draftName={() => ''}
        onOpen={onFile}
        onFinding={() => {}}
        onOpenDraft={() => {}}
        onRemoveDraft={() => {}}
      />
    </PageSidebar>
  );
}

function ListSwitch({
  tab,
  onTab,
  total,
}: {
  tab: SidebarTab;
  onTab: (tab: SidebarTab) => void;
  total: number;
}) {
  return (
    <div className="scopes box list-switch" role="tablist" aria-label="List">
      <button
        type="button"
        role="tab"
        className={`scope${tab === 'files' ? ' active' : ''}`}
        aria-selected={tab === 'files'}
        {...tip('The files, their findings and comments')}
        onClick={() => onTab('files')}
      >
        Files
      </button>
      <button
        type="button"
        role="tab"
        className={`scope${tab === 'changes' ? ' active' : ''}`}
        aria-selected={tab === 'changes'}
        {...tip('Every changed function, type and constant')}
        onClick={() => onTab('changes')}
      >
        Changes <span className="count">{total}</span>
      </button>
    </div>
  );
}

function ChangeSearch({
  search,
  onSearch,
  matches,
  total,
  onFirst,
}: {
  search: string;
  onSearch: (search: string) => void;
  matches: number;
  total: number;
  /** Enter: the first match; j and k then walk the rest. */
  onFirst: () => void;
}) {
  return (
    <div className="search">
      <FindField>
        <input
          id="change-search"
          className="search-input"
          type="text"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || matches === 0) return;
            onFirst();
            e.currentTarget.blur();
          }}
          placeholder="Find a change"
          aria-label="Search changes"
          autoComplete="off"
          spellCheck={false}
        />
        {search && (
          <span className="search-end">
            <span className="search-count" aria-live="polite">
              {matches} of {total}
            </span>
            <button
              type="button"
              className="icon-button search-clear"
              onClick={() => onSearch('')}
              aria-label="Clear search"
            >
              <CloseIcon />
            </button>
          </span>
        )}
      </FindField>
    </div>
  );
}

/**
 * How far the review is (V108, decision 984), at the list's foot (V119): files viewed under the files,
 * changes reviewed under the changes, both in the tooltip; done once nothing is left.
 */
function ReviewProgress({ line, tab }: { line: ProgressLine; tab: SidebarTab }) {
  const { files, items, bar } = line;
  const done = bar.total > 0 && bar.done === bar.total;
  const viewed = `${files.done} of ${plural(files.total, 'file')} viewed`;
  const reviewed = `${items.done} of ${plural(items.total, 'change')} reviewed`;
  const now = tab === 'files' || items.total === 0 ? files : items;
  // A stylesheet counts once (V105, decision 980), a test file too (V118, decision 1250).
  const cards = items.sheets + items.tests > 0 ? `\n${cardWords(items)}: each counts as one` : '';
  return (
    <div
      className={`review-progress${done ? ' done' : ''}`}
      {...tip(`${viewed}, ${reviewed}${cards}`, { side: 'top' })}
    >
      {done ? (
        <span className="review-progress-words">
          <CheckIcon />
          {plural(files.total, 'file')} viewed
          {items.total > 0 && `, ${plural(items.total, 'change')} reviewed`}
        </span>
      ) : (
        <>
          <span className="review-progress-words">{now === files ? viewed : reviewed}</span>
          <span
            className="progress"
            role="progressbar"
            aria-label="Review progress"
            aria-valuemin={0}
            aria-valuemax={now.total}
            aria-valuenow={now.done}
          >
            <span style={{ width: `${now.total ? (now.done / now.total) * 100 : 0}%` }} />
          </span>
        </>
      )}
    </div>
  );
}

/** "12 symbols, 1 stylesheet and 2 test files": what a change counts, by kind. */
function cardWords({ total, sheets, tests }: ProgressLine['items']): string {
  const parts = [
    plural(total - sheets - tests, 'symbol'),
    ...(sheets > 0 ? [plural(sheets, 'stylesheet')] : []),
    ...(tests > 0 ? [plural(tests, 'test file')] : []),
  ];
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1) ?? ''}`;
}

/**
 * A diff's keys, in its toolbar's help (V37): `p` when the list is by project, `c` when there is a
 * review to comment in, `o` when VS Code can open a line.
 */
export function DiffKeys({
  grouped,
  review,
  canOpen,
  files = false,
}: {
  grouped: boolean;
  review: boolean;
  canOpen: boolean;
  /** The Files page is a key away (V60). */
  files?: boolean;
}) {
  return (
    <Keys
      keys={[
        [['j', 'k'], 'next/previous change'],
        [['r'], 'reviewed'],
        // The pick's whole file (V108, decision 985).
        [['R'], 'its file reviewed'],
        [['f'], 'only its links'],
        [['F'], 'the whole change, or its worst finding'],
        ...(grouped ? [[['p'], 'one project'] as [string[], string]] : []),
        [['/'], 'find a change'],
        ...(review ? [[['c'], 'comment'] as [string[], string]] : []),
        ...(canOpen ? [[['o'], 'open in VS Code'] as [string[], string]] : []),
        ...(files ? [[['g'], 'its lines on Files'] as [string[], string]] : []),
        [['Esc'], 'nothing picked'],
      ]}
    />
  );
}

/** Keys and their words, a line each. */
export function Keys({ keys }: { keys: [string[], string][] }) {
  return (
    <dl className="page-keys">
      {keys.map(([names, words]) => (
        <div key={words}>
          <dt>
            {names.map((name) => (
              <kbd key={name}>{name}</kbd>
            ))}
          </dt>
          <dd>{words}</dd>
        </div>
      ))}
    </dl>
  );
}
