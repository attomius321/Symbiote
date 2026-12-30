// The Files page (V60; V119): one file's diff on the page's own ground, its comments under their lines
// and its findings on them. The list of the files is the review's own (`Sidebar.tsx`).
import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import type { Finding, Graph, ReviewFile } from '@symbiote/core';
import { label } from '../graph/flow.js';
import { SeveritySign } from '../graph/SeveritySign.js';
import { FileIcon } from '../ui/icons.js';
import { Nothing, Reading, Unread } from '../ui/Nothing.js';
import { fetchChangeFiles, readChangeFiles } from './change-files.js';
import { CodeText, useTokens } from '../ui/CodeText.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';
import { capital } from '../ui/title-case.js';
import { Lines } from '../workspaces/FileRow.js';
import { describeAnchor, type Anchor, type Draft } from './comments.js';
import { hangOf, type DiffRow } from './detail.js';
import { LineNumber } from './DetailPanel.js';
import {
  anchorKey,
  changeWords,
  draftsByLine,
  firstChangedRow,
  foldRows,
  foldsDrawn,
  lineAnchor,
  rowKey,
  type FileFocus,
  type Fold,
} from './file-diff.js';
import { riskOrder } from './file-order.js';
import { findingMessage } from './finding-message.js';
import { CommentForm, DraftNote } from './LineComment.js';
import { rowOpen, type OpenTarget } from './open.js';
import { findingsByRow, onItsLine } from './review-list.js';
import { Keys } from './Sidebar.js';
import type { marksOn } from './to-check.js';
import { useFileDiff, type DiffState } from './useFileDiff.js';
import { useOpenNote } from './useOpenNote.js';

/** Rows drawn before "Show all" (decision 436): a generated file's diff stays quick to draw. */
const MAX_ROWS = 2000;

/** The review's comments on the Files page: the drafts, and which lines take one. */
export interface FileComments {
  drafts: readonly Draft[];
  /** Unchanged lines take comments (a branch review); a forge's only its changed ones. */
  unchanged: boolean;
  onAdd: (anchor: Anchor, body: string) => void;
  /** A draft's text written again (V90): Edit on a comment under its line. */
  onEdit: (id: string, body: string) => void;
  onRemove: (id: string) => void;
}

/**
 * The change's files with git's lines (`./api/files`), read once per graph; meanwhile, and where
 * the server has none (a graph opened from a file), the graph's own files without lines. While the
 * pair is analyzed (`analyzing`, its key), git's files from the pair, in git's order (V90, decision
 * 847); once the graph is there, in order of risk (V102, decision 973): what `j`/`k` walk too.
 */
export function useReviewFiles(
  graph: Graph | undefined,
  served: boolean,
  analyzing?: string,
): ReviewFile[] {
  const [files, setFiles] = useState<ReviewFile[]>(graph?.files ?? []);
  useEffect(() => {
    setFiles(graph?.files ?? []);
    if ((!graph && !analyzing) || !served) return;
    let live = true;
    // The graph's read is the review's too (V108): one request for both.
    void (graph ? readChangeFiles(graph) : fetchChangeFiles()).then((read) => {
      if (live && read) setFiles(read);
    });
    return () => {
      live = false;
    };
  }, [graph, served, analyzing]);
  return useMemo(() => (graph ? riskOrder(files, graph) : files), [files, graph]);
}

/** Where a file opens in VS Code from its head: its first change, head's side if it has one. */
function firstChange(file: ReviewFile, rows: readonly DiffRow[]): OpenTarget {
  const row = rows.find((r) => r.type !== 'same');
  if (row?.type === 'del' || file.status === 'deleted') {
    return { side: 'base', file: file.previousPath ?? file.path, line: row?.base ?? 1, column: 1 };
  }
  return { side: 'head', file: file.path, line: row?.head ?? 1, column: 1 };
}

/** What stands in the diff's place: why there are no rows, or that they are being read. */
function noRows(file: ReviewFile, state: DiffState): ReactNode {
  if (state.status === 'loading') return <Reading>Reading its diff…</Reading>;
  if (state.status === 'none') {
    return (
      <Nothing icon={<FileIcon />} title="No Diff Here">
        <p>Its diff shows when the change is opened with symbiote view.</p>
      </Nothing>
    );
  }
  if (state.status === 'failed') {
    return <Unread icon={<FileIcon />} title="Its diff cannot be read" why={state.error} />;
  }
  if (state.diff.kind === 'binary') {
    return (
      <Nothing icon={<FileIcon />} title="A Binary File">
        <p>It has no lines to show.</p>
      </Nothing>
    );
  }
  if (state.diff.kind === 'none') {
    return (
      <Nothing icon={<FileIcon />} title="No line changed">
        <p>
          {file.previousPath && file.previousPath !== file.path
            ? `It moved from ${file.previousPath}.`
            : 'Only its mode changed.'}
        </p>
      </Nothing>
    );
  }
  return null;
}

/** Its folders, then its name: one line of text, picked and copied as the path it is. */
function FilePath({ path }: { path: string }) {
  const folders = path.split('/');
  const name = folders.pop();
  return (
    <h2 className="file-path" {...tip(path, { code: true })}>
      <span dir="ltr">
        {folders.map((folder, i) => (
          <Fragment key={i}>
            {folder}
            <span className="file-sep">/</span>
          </Fragment>
        ))}
        <b>{name}</b>
      </span>
    </h2>
  );
}

/**
 * The findings on a line, at its right end (V119): the worst in a few words, how many more, all of
 * them whole in the tip. It has its own room: the code beside it wraps, never under it.
 */
function LineFindings({ findings }: { findings: readonly Finding[] }) {
  const [first, ...more] = findings;
  if (!first) return null;
  return (
    <span
      className={`file-issue issue-${first.severity}`}
      {...tip(findings.map((finding) => findingMessage(finding.message)).join('\n'), {
        tone: TIP_TONES[first.severity],
      })}
    >
      <SeveritySign severity={first.severity} />
      <span className="file-issue-words">{onItsLine(first)}</span>
      {more.length > 0 && <span className="file-issue-more">and {more.length} more</span>}
    </span>
  );
}

/** A severity as a tooltip's tone. */
const TIP_TONES = { error: 'bad', warning: 'warn', info: 'info' } as const;

/**
 * One file's diff (V60; V119): its strip, its rows folded to the changes, edge to edge, the comments
 * under their lines and its findings on them.
 */
export function FileView({
  graph,
  head,
  file,
  position,
  viewed,
  onToggleViewed,
  served,
  canOpen,
  opener,
  findings,
  comments,
  focus,
  line,
  onLine,
  broken,
}: {
  /** Absent while the pair is analyzed: git's files and diffs only (V90). */
  graph: Graph | undefined;
  /** The commit reviewed. */
  head: string;
  file: ReviewFile;
  /** Its place in the list: "2 of 5". */
  position: { at: number; of: number };
  viewed: boolean;
  /** Marks it viewed, or not; absent where the page takes no review. */
  onToggleViewed: (() => void) | undefined;
  /** `./api/file` gives its diff. */
  served: boolean;
  /** The server opens files in VS Code (`/api/open`). */
  canOpen: boolean;
  /** Takes what opens the file at its first change: the toolbar's button and `o` do. */
  opener: RefObject<(() => void) | null>;
  /** The review's listed findings. */
  findings: readonly Finding[];
  comments: FileComments | undefined;
  /** What to show: a comment's line, or a picked symbol's first changed row (V104). */
  focus: FileFocus | null;
  /** The line last clicked or commented on (V104): `g` picks the symbol holding it. */
  line: Anchor | null;
  onLine: ((anchor: Anchor) => void) | undefined;
  /** The code of it that Symbiote broke with no test failing (V120): by head line, its columns. */
  broken: ReturnType<typeof marksOn> | undefined;
}) {
  const state = useFileDiff(head, file.path, served);
  const rows = useMemo(
    () => (state.status === 'ready' && state.diff.kind === 'rows' ? state.diff.rows : []),
    [state],
  );
  // Its syntax colours (V93, decision 889).
  const tokens = useTokens(rows, file.path);
  /** Folds opened, by where they start. */
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set());
  const [all, setAll] = useState(false);
  /** The line a comment is being written on (`editing`: a draft written again), and its text. */
  const [writing, setWriting] = useState<{
    key: string;
    anchor: Anchor;
    editing?: string;
  } | null>(null);
  const [text, setText] = useState('');
  const { open, note } = useOpenNote();
  const byLine = useMemo(
    () => draftsByLine(comments?.drafts ?? [], file),
    [comments?.drafts, file],
  );
  // The row asked for: a comment's, or a symbol's first changed one once the rows are read (V104).
  const asked = useMemo(
    () => (!focus ? null : 'key' in focus ? focus.key : firstChangedRow(rows, focus.symbol)),
    [focus, rows],
  );
  // The line last clicked, which `g` takes to the graph (V104).
  const clicked = line ? anchorKey(file, line) : null;
  // Rows with comments, the one written on and the one asked for are drawn, folds or not.
  const pinned = useMemo(() => {
    const keys = new Set([...byLine.keys(), writing?.key, asked]);
    return new Set(rows.flatMap((row, i) => (keys.has(rowKey(row)) ? [i] : [])));
  }, [rows, byLine, writing, asked]);
  const folds = useMemo(() => foldRows(rows, opened, undefined, pinned), [rows, opened, pinned]);
  // The first MAX_ROWS rows, with their folds, until Show all.
  const drawn = useMemo(
    () => (all ? folds : foldsDrawn(folds, MAX_ROWS, asked)),
    [folds, all, asked],
  );
  const cutOff = drawn.length < folds.length;
  const issues = useMemo(
    () => (graph ? findingsByRow(rows, file, graph, findings) : null),
    [rows, file, graph, findings],
  );
  // A line number of five digits has the room of five.
  const last = rows.at(-1);
  const digits = String(Math.max(last?.base ?? 0, last?.head ?? 0)).length;

  const code = useRef<HTMLDivElement>(null);
  // The row asked for: in view once its rows are drawn, and each time it is asked for.
  useEffect(() => {
    if (!asked || rows.length === 0) return;
    code.current?.querySelector(`[data-key="${asked}"]`)?.scrollIntoView({ block: 'center' });
  }, [asked, rows, focus]);

  useEffect(() => {
    opener.current = canOpen ? () => open(firstChange(file, rows)) : null;
    return () => {
      opener.current = null;
    };
  }, [opener, canOpen, open, file, rows]);
  const add = () => {
    if (!writing || !comments || !text.trim()) return;
    if (writing.editing) comments.onEdit(writing.editing, text);
    else comments.onAdd(writing.anchor, text);
    setText('');
    setWriting(null);
  };
  const empty = noRows(file, state);
  const nodes = new Map(graph?.nodes.map((n) => [n.id, n]));

  const row = (fold: Fold & { kind: 'row' }) => {
    const { row } = fold;
    const key = rowKey(row);
    const anchor = comments ? lineAnchor(file, row, comments.unchanged) : null;
    const onClick = (event: MouseEvent) => {
      if (canOpen && (event.ctrlKey || event.metaKey)) return open(rowOpen(file, row));
      const at = lineAnchor(file, row, true);
      if (onLine && at) onLine(at);
      if (anchor && writing?.key !== key) {
        setWriting({ key, anchor });
        setText('');
      }
    };
    const drafts = byLine.get(key) ?? [];
    const here = writing?.key === key;
    const hang = hangOf(row.text);
    return (
      <Fragment key={fold.index}>
        <div
          className={`row row-${row.type}${anchor ? ' pickable' : ''}${here || asked === key || clicked === key ? ' anchored' : ''}`}
          role="row"
          data-key={key}
          {...(hang ? { style: { '--hang': `${hang}ch` } as CSSProperties } : {})}
          {...(anchor || canOpen || onLine ? { onClick } : {})}
        >
          <LineNumber
            row={row}
            side="base"
            onOpen={canOpen ? (r, side) => open(rowOpen(file, r, side)) : undefined}
          />
          <LineNumber
            row={row}
            side="head"
            onOpen={canOpen ? (r, side) => open(rowOpen(file, r, side)) : undefined}
          />
          <span className="mark">{row.type === 'add' ? '+' : row.type === 'del' ? '−' : ' '}</span>
          <CodeText
            text={row.text}
            tokens={tokens?.get(row)}
            marks={row.head === undefined ? undefined : broken?.get(row.head)}
          />
          <LineFindings findings={issues?.get(key) ?? []} />
        </div>
        {(drafts.length > 0 || here) && (
          <div className="file-comments">
            {drafts.map((draft) => {
              if (writing?.editing === draft.id) return null;
              const node = draft.symbol === undefined ? undefined : nodes.get(draft.symbol);
              return (
                <DraftNote
                  key={draft.id}
                  draft={draft}
                  on={node ? `on ${label(node)}` : 'on this line'}
                  onEdit={() => {
                    if (!draft.anchor) return;
                    onLine?.(draft.anchor);
                    setWriting({ key, anchor: draft.anchor, editing: draft.id });
                    setText(draft.body);
                  }}
                  onRemove={() => comments?.onRemove(draft.id)}
                />
              );
            })}
            {here && writing && (
              <CommentForm
                text={text}
                onText={setText}
                placeholder="A comment, sent with the review"
                where={describeAnchor(writing.anchor)}
                editing={writing.editing !== undefined}
                onCancel={() => setWriting(null)}
                onAdd={add}
              />
            )}
          </div>
        )}
      </Fragment>
    );
  };

  return (
    <section className="pane file-view" aria-label={`Changes to ${file.path}`}>
      <header className="card-head file-head">
        <FilePath path={file.path} />
        <span className="file-words">{capital(changeWords(file))}</span>
        {file.added !== undefined && file.removed !== undefined && (
          <Lines added={file.added} removed={file.removed} />
        )}
        <span className="end">
          {canOpen && note && (
            <span className={`open-note${note.error ? ' open-error' : ''}`} role="status">
              {note.text}
            </span>
          )}
          <span className="file-position">
            {position.at} of {position.of}
          </span>
          {onToggleViewed && (
            <label
              className="file-viewed"
              {...tip(
                file.blob
                  ? viewed
                    ? 'Viewed: mark it not viewed'
                    : 'Mark it viewed; a change to it since shows it not viewed again'
                  : 'Git gave no version of it to mark',
                { keys: 'v' },
              )}
            >
              <input
                type="checkbox"
                checked={viewed}
                disabled={!file.blob}
                onChange={onToggleViewed}
              />
              Viewed
            </label>
          )}
        </span>
      </header>
      {empty ?? (
        <div className="file-scroll">
          <div
            className="code file-code"
            role="table"
            aria-label={`Diff of ${file.path}`}
            ref={code}
            {...(digits > 4 ? { style: { '--digits': digits } as CSSProperties } : {})}
          >
            {drawn.map((fold) =>
              fold.kind === 'row' ? (
                row(fold)
              ) : (
                <button
                  key={`gap-${fold.start}`}
                  type="button"
                  className="fold"
                  onClick={() => setOpened((current) => new Set(current).add(fold.start))}
                >
                  <span>{plural(fold.end - fold.start, 'unchanged line')}</span>
                </button>
              ),
            )}
            {cutOff && (
              <button type="button" className="more" onClick={() => setAll(true)}>
                Show all {rows.length} lines
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/** The Files page's keys, in its help: `c` with a review, `o` where VS Code opens. */
export function FilesKeys({ review, canOpen }: { review: boolean; canOpen: boolean }) {
  return (
    <Keys
      keys={[
        [['j', 'k'], 'next/previous file'],
        ...(review
          ? ([
              [['v'], 'viewed or not'],
              [['c'], 'comment'],
            ] as [string[], string][])
          : []),
        ...(canOpen ? ([[['o'], 'VS Code']] as [string[], string][]) : []),
        [['/'], 'find a change'],
        [['g'], 'graph'],
      ]}
    />
  );
}
