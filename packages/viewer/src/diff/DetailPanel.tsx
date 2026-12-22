// The picked symbol's details, in the review's inspector (V119, decision 1254): what it is and what
// was found in it, its code first (V118, decision 1252), the comment box, what it is linked to.
import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import type { Finding, Graph, GraphNode, Project } from '@symbiote/core';
import {
  anchorLine,
  anchorFor,
  defaultAnchor,
  describeAnchor,
  describeDraft,
  type Anchor,
  type Draft,
  type Side,
} from './comments.js';
import {
  diffRows,
  excerpt,
  foldSignature,
  hangOf,
  linkVerb,
  neighbourGroups,
  outsideCode,
  signatureDiff,
  symbolDetail,
  type DiffRow,
  type NeighbourGroup,
  type OutsideCode,
  type SignatureRun,
} from './detail.js';
import { capital } from './file-diff.js';
import { FindingWords } from './FindingWords.js';
import { aboutIt } from './review-list.js';
import { SymbolWord } from '../graph/ChangeWord.js';
import { groupOf, kindMark, kindWord, label, settled, tone, type Tone } from '../graph/flow.js';
import {
  anchorTarget,
  describeOpen,
  openInEditor,
  rowTarget,
  symbolTarget,
  type OpenTarget,
} from './open.js';
import { pathInProject, projectOf } from '../graph/projects.js';
import { SeveritySign } from '../graph/SeveritySign.js';
import {
  BackIcon,
  DoneIcon,
  EditorIcon,
  EyeOffIcon,
  FailedIcon,
  WaitingIcon,
} from '../ui/icons.js';
import { CodeText, useTokens } from '../ui/CodeText.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';
import { Loading } from '../ui/Loading.js';
import { splitPath } from '../workspaces/changes.js';

const sources = new Map<string, Promise<string>>();

/** How long "Opened in VS Code …" stays; an error stays until the next open. */
const NOTE_MS = 8000;
/** The key that opens a row in VS Code with a click. */
const MOD = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl';

/** Fetches a file once per side, again after a failed read: `symbiote view` serves them. */
function fetchSource(side: 'base' | 'head', file: string): Promise<string> {
  const key = `${side}:${file}`;
  let source = sources.get(key);
  if (!source) {
    source = fetch(`./api/source?side=${side}&file=${encodeURIComponent(file)}`).then((r) =>
      r.ok ? r.text() : Promise.reject(new Error(`${r.status}`)),
    );
    source.catch(() => sources.delete(key));
    sources.set(key, source);
  }
  return source;
}

type SourceState =
  | { status: 'loading' }
  /** No server to read it from: a graph opened from a file. */
  | { status: 'none' }
  | { status: 'failed' }
  | { status: 'ready'; rows: DiffRow[] };

function useSymbolDiff(node: GraphNode | undefined, enabled: boolean): SourceState {
  const [state, setState] = useState<SourceState>({ status: 'loading' });
  useEffect(() => {
    if (!node || !enabled || (!node.base && !node.head)) {
      setState({ status: 'none' });
      return;
    }
    let live = true;
    setState({ status: 'loading' });
    const side = async (which: 'base' | 'head') => {
      const decl = node[which];
      return decl ? excerpt(await fetchSource(which, decl.file), decl.range) : undefined;
    };
    Promise.all([side('base'), side('head')])
      .then(([base, head]) => live && setState({ status: 'ready', rows: diffRows(base, head) }))
      .catch(() => live && setState({ status: 'failed' }));
    return () => {
      live = false;
    };
  }, [node, enabled]);
  return state;
}

interface Props {
  graph: Graph;
  id: string;
  /** The graph's projects, when the change spans two or more: the file line names its project. */
  projects?: readonly Project[];
  /** Whether `/api/source` exists (opened with `symbiote view`). */
  sources: boolean;
  /** Whether the server opens files in VS Code (`/api/open`). */
  canOpen: boolean;
  /** Whether the reviewer marked it reviewed; only changed symbols can be. */
  reviewed: boolean;
  /** Reviewed before, but changed since. */
  stale: boolean;
  onToggleReviewed: () => void;
  /** Picks a symbol the panel names: a neighbour, a member, a finding's (V107: onto the trail). */
  onSelect: (id: string) => void;
  /** The pick a link was followed from, and going back to it (V107, decision 982). */
  back?: { to: string; go: () => void } | undefined;
  /** Takes what opens it in VS Code: the toolbar's button and `o` do (V119). */
  opener: RefObject<(() => void) | null>;
  /**
   * The symbols on the canvas (V101, decision 972): a neighbour that is not is marked. `focusShows`:
   * Focus would draw every one of them, so the panel says to press `f`.
   */
  canvas?: { shown: ReadonlySet<string>; focusShows: boolean } | undefined;
  /** Present when the review can be posted to the forge (`symbiote pr`). */
  comments?: Comments | undefined;
  /** Shows its lines on the Files page, as `g` does (V104, decision 978); absent where none is. */
  onShowLines?: (() => void) | undefined;
}

export interface Comments {
  /** This symbol's drafts. */
  drafts: Draft[];
  onAdd: (anchor: Anchor | null, body: string) => void;
  onRemove: (id: string) => void;
}

/** The panel is keyed by symbol, so its state (picked line, comment text) starts fresh per symbol.
 * */
export function DetailPanel({
  graph,
  id,
  projects,
  sources: hasSources,
  canOpen,
  reviewed,
  stale,
  onToggleReviewed,
  onSelect,
  back,
  opener,
  canvas,
  comments,
  onShowLines,
}: Props) {
  const detail = useMemo(() => symbolDetail(graph, id), [graph, id]);
  const shown = detail?.node;
  // A class's members are symbols of their own: its code would repeat them.
  const showsCode =
    !!shown && !!(shown.base || shown.head) && shown.kind !== 'class' && shown.kind !== 'namespace';
  const diff = useSymbolDiff(shown, hasSources && showsCode);
  /** The line picked for the next comment; undefined: the first changed line. */
  const [picked, setPicked] = useState<Anchor | null>();
  /** What the last open in VS Code said. */
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  useEffect(() => {
    if (!note || note.error) return;
    const timer = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(timer);
  }, [note]);
  const open = (target: OpenTarget | null) => {
    if (!target) return;
    void openInEditor(target).then((answer) =>
      setNote({ text: describeOpen(target, answer), error: !answer.ok }),
    );
  };
  // `o` and the toolbar's button: the line picked for a comment, else the symbol's first line.
  const openTarget =
    !canOpen || !shown ? null : picked ? anchorTarget(picked) : symbolTarget(shown);
  useEffect(() => {
    opener.current = openTarget ? () => open(openTarget) : null;
    return () => {
      opener.current = null;
    };
  }, [opener, openTarget]);
  if (!detail) return null;
  const { node, findings, mentions } = detail;
  const groups = neighbourGroups(detail);
  const outside = outsideCode(detail);
  const saysOutside = outside.now.length + outside.noLonger.length + outside.untraced.length > 0;
  const away = new Set(
    canvas
      ? groups
          .flatMap((g) => g.items.filter((i) => i.node && !canvas.shown.has(i.id)))
          .map((i) => i.id)
      : [],
  );
  const rows = diff.status === 'ready' ? diff.rows : [];
  const anchor = picked !== undefined ? picked : defaultAnchor(graph, node, rows);
  const members = graph.nodes.filter((n) => n.container === node.id && n.status !== 'unchanged');
  const signatures = [node.base?.signature, node.head?.signature].filter(Boolean);
  // The code is drawn where a source is served; otherwise its signature and members lead.
  const codeDrawn = showsCode && hasSources;
  // What the review lists of it is said under its name (V119); a settled signature change (V118,
  // decision 1251) and what was found in others that names it, under its code.
  const listed = findings.filter((f) => !settled(f));
  const quiet = findings.filter(settled);

  const signature = signatures.length > 0 && (
    <section className="inspector-section">
      <h3 className="section-head">Signature</h3>
      <Signature before={node.base?.signature} after={node.head?.signature} />
    </section>
  );
  const changedMembers = members.length > 0 && (
    <section className="inspector-section">
      <h3 className="section-head">
        Changed members <span className="count">{members.length}</span>
      </h3>
      <ul className="neighbours">
        {members.map((member) => (
          <li key={member.id}>
            <button
              type="button"
              className="neighbour"
              {...tip(nameTip(label(member), place(member)), { code: true })}
              onClick={() => onSelect(member.id)}
            >
              <span className="neighbour-name">{label(member)}</span>
            </button>
            <SymbolWord node={member} />
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <>
      <header className="panel-head">
        <h2 className="panel-title">{label(node)}</h2>
        {kindMark(tone(node)) ? (
          <SymbolWord node={node} />
        ) : (
          <span className="symbol-mark">{UNCHANGED_WORDS[tone(node)] ?? 'Not changed'}</span>
        )}
      </header>
      <section className="inspector-section panel-about">
        <p className="panel-where">
          <Where node={node} projects={projects} graph={graph} />
        </p>
        <Changed node={node} since={graph.since?.sha} />
        {stale && (
          <p className="stale-note">
            <WaitingIcon /> Changed since you reviewed it
          </p>
        )}
        {listed.map((finding) => (
          <FindingItem key={finding.id} finding={finding} message={aboutIt(finding)} />
        ))}
        {canOpen && (
          <p className={`open-note${note?.error ? ' open-error' : ''}`} role="status">
            {note?.text}
          </p>
        )}
        {back && (
          <button
            type="button"
            className="link panel-back"
            {...tip('Back to the symbol you came from', { keys: 'Alt+←' })}
            onClick={back.go}
          >
            <BackIcon /> Back to {backName(graph, back.to)}
          </button>
        )}
      </section>
      {/* Its change first (V118, decision 1252, supersedes 841): its code, or where none is
          drawn its signature and changed members, which are then what changed. */}
      {codeDrawn ? (
        <section className="inspector-section">
          <h3 className="section-head">
            Its code
            {/* Its lines in its file's diff, the reviewer's next read (V104). */}
            {onShowLines && (
              <span className="end">
                <button
                  type="button"
                  className="link"
                  {...tip('Its first changed line, on the Files page', { keys: 'g' })}
                  onClick={onShowLines}
                >
                  Show in the file
                </button>
              </span>
            )}
          </h3>
          <SymbolDiff
            state={diff}
            path={(node.head ?? node.base)?.file}
            anchor={comments ? anchor : null}
            picked={picked !== undefined}
            {...(comments
              ? { onPick: (row: DiffRow) => setPicked(anchorFor(graph, node, row)) }
              : {})}
            {...(canOpen
              ? { onOpen: (row: DiffRow, side?: Side) => open(rowTarget(node, row, side)) }
              : {})}
          />
        </section>
      ) : (
        <>
          {signature}
          {changedMembers}
        </>
      )}
      {showsCode && !hasSources && (
        <p className="inspector-section panel-no-code">
          Its code shows when the graph is opened with symbiote view.
        </p>
      )}
      {quiet.length + mentions.length > 0 && (
        <section className="inspector-section">
          <h3 className="section-head">Also found</h3>
          {quiet.map((finding) => (
            <FindingItem key={finding.id} finding={finding} message={aboutIt(finding)} />
          ))}
          {mentions.map((finding) => (
            <FindingItem key={finding.id} finding={finding} onSelect={onSelect} />
          ))}
        </section>
      )}
      {(comments ?? node.status !== 'unchanged') && (
        <CommentBox
          comments={comments}
          anchor={anchor}
          name={label(node)}
          ready={!showsCode || !hasSources || diff.status !== 'loading'}
          pickable={rows.some((r) => r.type !== 'same')}
        >
          {node.status !== 'unchanged' && (
            <label
              className="mark-reviewed"
              {...tip(reviewed ? 'Mark it not reviewed' : 'Mark it reviewed', { keys: 'r' })}
            >
              <input type="checkbox" checked={reviewed} onChange={onToggleReviewed} />
              Reviewed
            </label>
          )}
        </CommentBox>
      )}
      {groups.map((group, i) => (
        <Neighbours
          key={group.title}
          group={group}
          away={away}
          onSelect={onSelect}
          {...(canOpen ? { onOpen: (target: OpenTarget | null) => open(target) } : {})}
        >
          {i === groups.length - 1 && away.size > 0 && canvas?.focusShows && (
            <p className="neighbours-hint">
              {away.size === 1 ? '1 is' : `${away.size} are`} not drawn: press <kbd>f</kbd>.
            </p>
          )}
        </Neighbours>
      ))}
      {saysOutside && <Outside outside={outside} />}
      {codeDrawn && (
        <>
          {signature}
          {changedMembers}
        </>
      )}
    </>
  );
}

/** What stands in the place of a kind of change where there is none (V118, decision 1248). */
const UNCHANGED_WORDS: Partial<Record<Tone, string>> = { external: 'Package', unknown: 'Untraced' };

/**
 * A symbol's signature (V103, decision 976): one, its removed words struck and its added words
 * marked when it changed; the two whole when more than half of it differs. A long one is folded
 * to the words around its changes until "Show the whole signature".
 */
function Signature({ before, after }: { before?: string | undefined; after?: string | undefined }) {
  const [whole, setWhole] = useState(false);
  const blocks = useMemo((): { className: string; runs: SignatureRun[] }[] => {
    const as = (text: string): SignatureRun[] => [{ type: 'same', text }];
    if (before === undefined || after === undefined) {
      return [{ className: 'sig', runs: as(after ?? before ?? '') }];
    }
    const runs = signatureDiff(before, after);
    if (runs) return [{ className: 'sig', runs }];
    return [
      { className: 'sig sig-del', runs: as(before) },
      { className: 'sig sig-add', runs: as(after) },
    ];
  }, [before, after]);
  const drawn = whole
    ? blocks
    : blocks.map((block) => ({ ...block, runs: foldSignature(block.runs) }));
  const folded = drawn.some((block) => block.runs.some((run) => run.type === 'gap'));
  return (
    <>
      {drawn.map((block, i) => (
        <code key={i} className={block.className}>
          {block.runs.map((run, j) =>
            run.type === 'del' ? (
              <del key={j}>{run.text}</del>
            ) : run.type === 'add' ? (
              <ins key={j}>{run.text}</ins>
            ) : run.type === 'gap' ? (
              // The kept words after a gap start without their space: "history … in view".
              <span key={j} className="sig-gap">
                {'… '}
              </span>
            ) : (
              run.text
            ),
          )}
        </code>
      ))}
      {folded && (
        <button type="button" className="link sig-whole" onClick={() => setWhole(true)}>
          Show the whole signature
        </button>
      )}
    </>
  );
}

/**
 * Long symbols show this many rows until expanded: 93 % of changed symbols whole (V118, decision
 * 1252; 300 before, when the code was last).
 */
const MAX_ROWS = 80;

interface SymbolDiffProps {
  state: SourceState;
  /** Its file: the language its colours are read in (V93). */
  path?: string | undefined;
  /** The line the next comment goes on: ringed once `picked`, or while the comment is written. */
  anchor: Anchor | null;
  picked: boolean;
  /** Picks a changed line for the next comment. */
  onPick?: (row: DiffRow) => void;
  /** Opens a row in VS Code: Ctrl/⌘+click, or its line number (that side). */
  onOpen?: (row: DiffRow, side?: Side) => void;
}

const NO_ROWS: DiffRow[] = [];

function SymbolDiff({ state, anchor, picked, onPick, onOpen, path }: SymbolDiffProps) {
  const [all, setAll] = useState(false);
  const tokens = useTokens(state.status === 'ready' ? state.rows : NO_ROWS, path);
  if (state.status === 'loading') return <Loading className="muted">Reading its code…</Loading>;
  if (state.status === 'failed') return <p className="muted">Its code cannot be read.</p>;
  if (state.status === 'none') {
    return <p className="muted">Its code shows when the graph is opened with symbiote view.</p>;
  }
  const rows = all ? state.rows : state.rows.slice(0, MAX_ROWS);
  // Added or removed whole: only one side has line numbers.
  const sides = (['base', 'head'] as const).filter((side) =>
    state.rows.some((row) => row[side] !== undefined),
  );
  return (
    <div
      className={`code symbol-code${sides.length === 1 ? ' one-side' : ''}${picked ? ' line-picked' : ''}`}
      role="table"
    >
      {rows.map((row, i) => {
        const pick = onPick && row.type !== 'same' ? () => onPick(row) : undefined;
        const title = [pick && 'Comment on this line', onOpen && `${MOD}+click opens it in VS Code`]
          .filter(Boolean)
          .join('\n');
        const onClick = (event: MouseEvent) => {
          if (onOpen && (event.ctrlKey || event.metaKey)) onOpen(row);
          else pick?.();
        };
        // A wrapped line goes on under its own code (V103, decision 975).
        const hang = hangOf(row.text);
        return (
          <div
            key={i}
            className={`row row-${row.type}${pick ? ' pickable' : ''}${isAnchor(row, anchor) ? ' anchored' : ''}`}
            role="row"
            {...(hang ? { style: { '--hang': `${hang}ch` } as CSSProperties } : {})}
            {...(pick || onOpen ? { onClick, ...tip(title) } : {})}
          >
            {sides.map((side) => (
              <LineNumber key={side} row={row} side={side} onOpen={onOpen} />
            ))}
            <span className="mark">
              {row.type === 'add' ? '+' : row.type === 'del' ? '−' : ' '}
            </span>
            <CodeText text={row.text} tokens={tokens?.get(row)} />
          </div>
        );
      })}
      {rows.length < state.rows.length && (
        <button type="button" className="more" onClick={() => setAll(true)}>
          Show all {state.rows.length} lines
        </button>
      )}
    </div>
  );
}

/** A row's line number on one side; a button that opens that line when the server can. */
export function LineNumber({
  row,
  side,
  onOpen,
}: {
  row: DiffRow;
  side: Side;
  onOpen: ((row: DiffRow, side?: Side) => void) | undefined;
}) {
  const line = row[side];
  if (line === undefined || !onOpen) return <span className="ln">{line ?? ''}</span>;
  return (
    <button
      type="button"
      className="ln ln-open"
      {...tip(`Open line ${line} of ${side} in VS Code`)}
      onClick={(event) => {
        event.stopPropagation();
        onOpen(row, side);
      }}
    >
      {line}
    </button>
  );
}

function isAnchor(row: DiffRow, anchor: Anchor | null): boolean {
  if (!anchor) return false;
  return anchor.side === 'head'
    ? row.type === 'add' && row.head === anchor.line
    : row.type === 'del' && row.base === anchor.line;
}

/** The comments on it and the box for one more, with what marks it reviewed (`children`). */
function CommentBox({
  comments,
  anchor,
  name,
  ready,
  pickable,
  children,
}: {
  /** Absent where the page takes no review: only the mark. */
  comments: Comments | undefined;
  anchor: Anchor | null;
  /** The symbol's name, in the box's placeholder. */
  name: string;
  /** False while the code (and so the default line) is loading. */
  ready: boolean;
  pickable: boolean;
  children: ReactNode;
}) {
  const [text, setText] = useState('');
  if (!comments) return <section className="inspector-section comments">{children}</section>;
  const add = () => {
    if (!ready || !text.trim()) return;
    comments.onAdd(anchor, text);
    setText('');
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      add();
    }
  };
  return (
    <section className="inspector-section comments">
      <h3 className="section-head">
        {comments.drafts.length > 0 ? 'Comments' : 'Comment'}
        {comments.drafts.length > 0 && <span className="count">{comments.drafts.length}</span>}
        {/* Where the comment goes, the line outlined in its code. */}
        <span
          className="end comment-on"
          {...tip(
            `${describeAnchor(anchor)}${pickable ? '\nClick a changed line to move it' : ''}`,
          )}
        >
          {anchor ? anchorLine(anchor) : 'in the summary'}
        </span>
      </h3>
      {comments.drafts.map((draft) => (
        <div key={draft.id} className="draft">
          <p className="draft-body">{draft.body}</p>
          <div className="draft-where">
            <span>{describeDraft(draft)}</span>
            <button type="button" className="link" onClick={() => comments.onRemove(draft.id)}>
              Delete
            </button>
          </div>
        </div>
      ))}
      <textarea
        id="comment-input"
        className="comment-input"
        aria-label="Comment"
        placeholder={`Comment on ${name}`}
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <div className="comment-actions">
        {children}
        <button
          type="button"
          className="button secondary"
          onClick={add}
          disabled={!ready || !text.trim()}
          {...tip('Add the comment, sent with the review', { keys: 'Ctrl+Enter' })}
        >
          Add Comment
        </button>
      </div>
    </section>
  );
}

/**
 * A finding as a sentence with its severity's sign (V119, decision 1257), its rule in the tip; one
 * found in another symbol (`onSelect`) names it, a link to it.
 */
function FindingItem({
  finding,
  message = finding.message,
  onSelect,
}: {
  finding: Finding;
  message?: string;
  onSelect?: (id: string) => void;
}) {
  const other = finding.symbol.slice(finding.symbol.indexOf('#') + 1);
  return (
    <div className={`finding finding-${finding.severity}`}>
      <SeveritySign severity={finding.severity} />
      <p className="finding-message" {...tip(`Found by ${finding.rule}`, { side: 'bottom' })}>
        <FindingWords finding={finding} message={message} />
        {onSelect && (
          <>
            {' '}
            <button type="button" className="link" onClick={() => onSelect(finding.symbol)}>
              Show {other}
            </button>
          </>
        )}
      </p>
    </div>
  );
}

/**
 * A group of neighbours (V90, decision 841; its words V118's, 1248): what still calls it (an error's
 * sign), what no longer does (a check), what calls it, what it calls or uses; each its name, its file
 * and line, its link's verb, and whether it is not drawn (V101).
 */
function Neighbours({
  group,
  away,
  onSelect,
  onOpen,
  children,
}: {
  group: NeighbourGroup;
  /** Those not on the canvas (V101). */
  away: ReadonlySet<string>;
  onSelect: (id: string) => void;
  /** Opens a use in VS Code (V93, decision 888). */
  onOpen?: (target: OpenTarget | null) => void;
  /** Under the last group: what draws those that are not. */
  children?: ReactNode;
}) {
  const { title, tone: groupTone, items } = group;
  return (
    <section
      className={`inspector-section neighbours-group${groupTone ? ` group-${groupTone}` : ''}`}
    >
      <h3 className="section-head">
        {title} <span className="count">{items.length}</span>
      </h3>
      <ul className="neighbours">
        {items.map((item) => {
          const decl = item.node && (item.node.head ?? item.node.base);
          const path = decl && splitPath(decl.file);
          const name = item.node ? label(item.node) : item.id;
          const verb = linkVerb(item.kind);
          return (
            <li key={`${item.id}|${item.kind}`}>
              {groupTone && (
                <span className="neighbour-icon" aria-hidden="true">
                  {groupTone === 'error' ? <FailedIcon /> : <DoneIcon />}
                </span>
              )}
              <button
                type="button"
                className="neighbour"
                {...tip(nameTip(name, item.node && place(item.node)), { code: true })}
                onClick={() => onSelect(item.id)}
                disabled={!item.node}
              >
                <span className="neighbour-name">{name}</span>
              </button>
              {away.has(item.id) && (
                // In a narrow panel only its icon (decision 999): the words are its tip.
                <span className="neighbour-away" {...tip('not drawn')}>
                  <EyeOffIcon />
                  <span className="neighbour-away-words">not drawn</span>
                </span>
              )}
              <span className="neighbour-where">
                {/* Where it is, then its link's verb when not a call (V118, decision 1248). Its
                    folder gives way first: the file and the line say more. */}
                {path?.folder && <span className="neighbour-folder">{path.folder}/</span>}
                <span className="neighbour-at">
                  {[
                    decl ? `${path?.name}:${decl.range.start.line}` : (verb ?? 'calls'),
                    decl && verb,
                    item.side === 'head' && 'added here',
                    item.possible && 'possible',
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </span>
              {onOpen && item.node && symbolTarget(item.node) && (
                <button
                  type="button"
                  className="icon-button neighbour-open"
                  aria-label={`Open ${label(item.node)} in VS Code`}
                  {...tip(`Open ${label(item.node)} in VS Code`)}
                  onClick={() => item.node && onOpen(symbolTarget(item.node))}
                >
                  <EditorIcon />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {children}
    </section>
  );
}

/**
 * What it calls outside the repository's code, never drawn (V118, decision 1249): the package
 * calls the branch added or dropped, by name with their package in the tip, and how many calls
 * Symbiote cannot trace, named in its tip.
 */
function Outside({ outside }: { outside: OutsideCode }) {
  const names = (ids: string[]) =>
    ids.map((id, i) => {
      const at = id.indexOf('#');
      return (
        <span key={id}>
          {i > 0 && ', '}
          <code {...tip(`from the package ${id.slice(0, at)}`)}>{id.slice(at + 1)}</code>
        </span>
      );
    });
  return (
    <section className="inspector-section outside-code">
      <h3 className="section-head">Outside this repository</h3>
      {outside.now.length > 0 && <p>Now calls {names(outside.now)}</p>}
      {outside.noLonger.length > 0 && <p>No longer calls {names(outside.noLonger)}</p>}
      {outside.untraced.length > 0 && (
        <p className="muted" {...tip(outside.untraced.join('\n'), { code: true })}>
          {plural(outside.untraced.length, 'call')} Symbiote cannot trace
        </p>
      )}
    </section>
  );
}

/** A symbol's name for Back's tip: the trail's ids are the graph's. */
function backName(graph: Graph, id: string): string {
  const node = graph.nodes.find((n) => n.id === id);
  return node ? label(node) : id.slice(id.indexOf('#') + 1);
}

/** Where a symbol is declared, `file:line`; undefined when it has no declaration. */
function place(node: GraphNode): string | undefined {
  const decl = node.head ?? node.base;
  return decl ? `${decl.file}:${decl.range.start.line}` : undefined;
}

/**
 * A row's name tip (V107, decision 999): the name whole and, under it, where it is, which a narrow
 * row cuts first.
 */
function nameTip(name: string, where: string | undefined): string {
  return where ? `${name}\n${where}` : name;
}

/**
 * What it is and where: "Function in src/pricing/rules.ts, line 6 at befde3a"; when the change spans
 * projects, `web › src/app/foo.ts`.
 */
function Where({
  node,
  projects,
  graph,
}: {
  node: GraphNode;
  projects: readonly Project[] | undefined;
  graph: Graph;
}) {
  const decl = node.head ?? node.base;
  const file = decl?.file ?? node.id;
  // Packages and dynamic calls are in no project.
  const project = projects && groupOf(node).file ? projectOf(file, projects) : undefined;
  const sha = node.head ? graph.revisions.head.sha : graph.revisions.base.sha;
  return (
    <>
      <span className="panel-kind">{capital(kindWord(node))}</span> in{' '}
      <span className="panel-file" {...(project ? tip(file, { code: true }) : {})}>
        {project ? `${project.name} › ${pathInProject(file, project)}` : file}
      </span>
      {decl && (
        <span className="panel-at">
          , line {decl.range.start.line}
          {sha ? ` at ${sha.slice(0, 7)}` : ''}
        </span>
      )}
    </>
  );
}

/** What changed in it, in a sentence: "Its signature and body changed. It moved from …". */
function Changed({ node, since }: { node: GraphNode; since: string | undefined }) {
  const { delta, previousId } = node;
  const parts = delta ? (['signature', 'body'] as const).filter((part) => delta[part]) : [];
  const earlier = node.since === 'new' || node.since === 'updated' ? node.since : null;
  if (!earlier && parts.length === 0 && !delta?.moved) return null;
  return (
    <p className="panel-changed">
      {parts.length > 0 && <>Its {parts.join(' and ')} changed. </>}
      {delta?.moved && <>It moved{previousId ? ` from ${previousId}` : ''}. </>}
      {earlier &&
        (earlier === 'new'
          ? `New since ${since?.slice(0, 7) ?? 'the last version'}.`
          : `Updated since ${since?.slice(0, 7) ?? 'the last version'}.`)}
    </p>
  );
}
