// The Changes side of a review's list (V119, decision 1254): every changed symbol by file, by project
// where the change spans several, each with its box to mark it reviewed.
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { GraphNode, Project } from '@symbiote/core';
import { CHANGE_WORDS, cardId, cardNoun, kindMark, label, tone } from '../graph/flow.js';
import type { CardKind, ChangeKind } from '../graph/flow.js';
import { ChangeWord, SymbolWord } from '../graph/ChangeWord.js';
import { pathInProject } from '../graph/projects.js';
import { ChevronIcon, CommentIcon, ForwardIcon, WaitingIcon } from '../ui/icons.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';
import { byProject, reviewItems, reviewProgress, type FileChanges } from './review.js';

const STALE = 'Changed since you reviewed it';

/** Reviewed before, changed since: unread again, so an unread message's dot. */
const StaleMark = () => (
  <span className="stale-mark" role="img" aria-label={STALE} {...tip(STALE)}>
    <WaitingIcon />
  </span>
);

const Commented = ({ count }: { count: number }) => (
  <span className="commented" {...tip(plural(count, 'comment'))}>
    <CommentIcon />
    {count}
  </span>
);

/** Keeps the current row in view: j and k walk past the list's edge. */
function useInView(current: boolean) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (current) row.current?.scrollIntoView({ block: 'nearest' });
  }, [current]);
  return row;
}

const rowClass = (own: string, at: { current: boolean; reviewed: boolean; stale: boolean }) =>
  ['list-item', own, at.current && 'current', at.reviewed && 'done', at.stale && 'stale']
    .filter(Boolean)
    .join(' ');

interface RowProps {
  current: boolean;
  reviewed: boolean;
  stale: boolean;
  comments: number;
  onSelect: (id: string) => void;
  onToggleReviewed: (id: string) => void;
}

/**
 * A changed symbol: its box, its name, its kind of change. One shown under its stylesheet's row
 * (`part`, V105) has no box: the stylesheet's marks them all.
 */
const ChangeItem = memo(function ChangeItem({
  node,
  part,
  comments,
  onSelect,
  onToggleReviewed,
  ...at
}: RowProps & { node: GraphNode; part: boolean }) {
  const row = useInView(at.current);
  return (
    <div
      ref={row}
      className={rowClass(`tone-${tone(node)}${part ? ' list-part' : ''}`, at)}
      {...(at.current ? { 'aria-current': true } : {})}
    >
      {!part && (
        <input
          type="checkbox"
          checked={at.reviewed}
          onChange={() => onToggleReviewed(node.id)}
          aria-label={`Mark ${label(node)} reviewed`}
        />
      )}
      <button type="button" className="list-link" onClick={() => onSelect(node.id)}>
        {label(node)}
      </button>
      {at.stale && <StaleMark />}
      {comments > 0 && <Commented count={comments} />}
      <SymbolWord node={node} />
    </div>
  );
});

const CHANGE_KINDS: readonly ChangeKind[] = ['added', 'modified', 'removed', 'moved'];

/**
 * A stylesheet of changed rules, or a test file, as one row (V105, decision 980; V118, 1250): one box
 * marks them all, its name picks its first (its card on the canvas), the chevron shows them under it.
 */
const CardItem = memo(function CardItem({
  file,
  kind,
  symbols,
  open,
  comments,
  onSelect,
  onToggleReviewed,
  onToggleOpen,
  ...at
}: RowProps & {
  file: string;
  kind: CardKind;
  symbols: GraphNode[];
  open: boolean;
  onToggleOpen: (file: string) => void;
}) {
  const row = useInView(at.current);
  const name = file.slice(file.lastIndexOf('/') + 1);
  const noun = cardNoun(kind, symbols);
  const count = (of: ChangeKind) => symbols.filter((node) => tone(node) === of).length;
  const kinds = CHANGE_KINDS.filter((of) => count(of) > 0);
  const first = symbols[0];
  return (
    <div
      ref={row}
      className={rowClass('list-sheet', at)}
      {...(at.current ? { 'aria-current': true } : {})}
    >
      <input
        type="checkbox"
        checked={at.reviewed}
        onChange={() => onToggleReviewed(cardId(file))}
        aria-label={`Mark ${name} reviewed`}
      />
      <button type="button" className="list-link" onClick={() => first && onSelect(first.id)}>
        {plural(symbols.length, noun)}
      </button>
      <button
        type="button"
        className="list-sheet-toggle"
        aria-expanded={open}
        aria-label={`${open ? 'Hide' : 'Show'} the ${noun}s of ${name}`}
        onClick={() => onToggleOpen(file)}
      >
        <ChevronIcon open={open} />
      </button>
      {at.stale && <StaleMark />}
      {comments > 0 && <Commented count={comments} />}
      <span className="list-sheet-marks">
        {/* All of one kind: its word, as a symbol's row has it. */}
        {kinds.length === 1 && kinds[0] ? (
          <ChangeWord kind={kinds[0]} />
        ) : (
          kinds.map((of) => (
            <span
              key={of}
              className={`list-sheet-mark mark-${of}`}
              role="img"
              aria-label={`${count(of)} ${CHANGE_WORDS[of]}`}
              {...tip(`${count(of)} ${CHANGE_WORDS[of]}`)}
            >
              {kindMark(of)?.glyph ?? <ForwardIcon />}
              {count(of)}
            </span>
          ))
        )}
      </span>
    </div>
  );
});

export function ChangeList({
  changes,
  shown,
  search,
  reviewed,
  stale,
  selected,
  commented,
  since,
  onEverything,
  project,
  onProject,
  collapsed,
  onCollapse,
  onSelect,
  onToggleReviewed,
}: {
  changes: FileChanges[];
  /** The changes the search and the one project shown leave. */
  shown: FileChanges[];
  search: string;
  reviewed: ReadonlySet<string>;
  /** Reviewed before, but changed since (a new push). */
  stale: ReadonlySet<string>;
  selected: string | null;
  /** How many comments each symbol has. */
  commented: ReadonlyMap<string, number>;
  /** The earlier head only the changes since which are listed (`--since`), or null for all. */
  since: string | null;
  onEverything: () => void;
  /** The one project shown (by folder), or null for all. */
  project: string | null;
  onProject: (folder: string | null) => void;
  /** Projects (by folder) folded in the list. */
  collapsed: ReadonlySet<string>;
  onCollapse: (folder: string) => void;
  onSelect: (id: string) => void;
  onToggleReviewed: (id: string) => void;
}) {
  /** The stylesheets whose rules are shown under their row (V105), by file. */
  const [openCards, setOpenCards] = useState<ReadonlySet<string>>(new Set());
  const [toggleCard] = useState(
    () => (file: string) =>
      setOpenCards((now) => {
        const next = new Set(now);
        if (!next.delete(file)) next.add(file);
        return next;
      }),
  );
  // By project only when the changes span two or more.
  const grouped = changes.some((f) => f.project);
  const progress = useMemo(() => {
    const done = new Map<string, { done: number; total: number }>();
    for (const file of changes) {
      if (!file.project) continue;
      const entry = done.get(file.project.folder) ?? { done: 0, total: 0 };
      const own = reviewProgress([file], reviewed);
      done.set(file.project.folder, {
        done: entry.done + own.done,
        total: entry.total + own.total,
      });
    }
    return done;
  }, [changes, reviewed]);
  const only =
    project === null ? undefined : changes.find((f) => f.project?.folder === project)?.project;
  const searching = search.trim() !== '';

  const item = (node: GraphNode, part = false) => (
    <ChangeItem
      key={node.id}
      node={node}
      part={part}
      current={node.id === selected}
      reviewed={reviewed.has(node.id)}
      stale={stale.has(node.id)}
      comments={commented.get(node.id) ?? 0}
      onSelect={onSelect}
      onToggleReviewed={onToggleReviewed}
    />
  );
  const fileList = (files: FileChanges[], of?: Project) =>
    files.map(({ file, card, symbols }) => {
      // While searching, a card's row shows the symbols that match.
      const open = openCards.has(file) || searching;
      return (
        <div key={file} className="list-file">
          <div className="list-file-name" {...tip(file, { code: true })}>
            {of ? pathInProject(file, of) : file}
          </div>
          {card ? (
            <>
              <CardItem
                file={file}
                kind={card}
                symbols={symbols}
                open={open}
                // The pick's own row is current once its rules are shown.
                current={!open && symbols.some((s) => s.id === selected)}
                reviewed={symbols.every((s) => reviewed.has(s.id))}
                stale={symbols.some((s) => stale.has(s.id))}
                comments={symbols.reduce((n, s) => n + (commented.get(s.id) ?? 0), 0)}
                onSelect={onSelect}
                onToggleReviewed={onToggleReviewed}
                onToggleOpen={toggleCard}
              />
              {open && symbols.map((node) => item(node, true))}
            </>
          ) : (
            symbols.map((node) => item(node))
          )}
        </div>
      );
    });

  return (
    <>
      {stale.size > 0 && (
        <p className="stale-note">
          <WaitingIcon />
          <span>
            {plural(stale.size, 'symbol')} changed since you reviewed{' '}
            {stale.size === 1 ? 'it' : 'them'}
          </span>
        </p>
      )}
      {since !== null && (
        <p className="since-note">
          <span>Only what changed since {since.slice(0, 7)}</span>{' '}
          <button type="button" className="link" onClick={onEverything}>
            Show everything
          </button>
        </p>
      )}
      {only && (
        <p className="project-note">
          <span>
            Only <strong>{only.name}</strong> and what it is linked to
          </span>
          <button type="button" className="link" onClick={() => onProject(null)}>
            Show all projects
          </button>
        </p>
      )}
      {grouped
        ? byProject(shown).map(({ project: of, files }) => {
            if (!of) return fileList(files);
            const folded = collapsed.has(of.folder);
            const { done = 0, total = 0 } = progress.get(of.folder) ?? {};
            return (
              <section key={of.folder} className="list-project" aria-label={of.name}>
                <div className="list-project-head">
                  <button
                    type="button"
                    className="list-project-toggle"
                    aria-expanded={!folded}
                    onClick={() => onCollapse(of.folder)}
                    {...tip(of.folder === '' ? 'Repository root' : of.folder, {
                      code: of.folder !== '',
                    })}
                  >
                    <ChevronIcon open={!folded} />
                    <span className="list-project-name">{of.name}</span>
                    {of.kind && (
                      <span className="project-kind">
                        {of.kind === 'application' ? 'app' : 'lib'}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    className="list-project-only"
                    aria-pressed={project === of.folder}
                    onClick={() => onProject(project === of.folder ? null : of.folder)}
                    {...tip(
                      project === of.folder
                        ? 'Show all projects'
                        : `Show only ${of.name} and what it is linked to`,
                      { keys: 'p' },
                    )}
                  >
                    Only
                  </button>
                  <span
                    className="list-project-progress"
                    {...tip(`${done} of ${total} reviewed`, {
                      tone: done === total ? 'ok' : undefined,
                    })}
                  >
                    {done}/{total}
                  </span>
                </div>
                {!folded && fileList(files, of)}
              </section>
            );
          })
        : fileList(shown)}
      {reviewItems(changes).length === 0 && <p className="list-none">No symbol changed.</p>}
      {changes.length > 0 && shown.length === 0 && (
        <p className="list-none">No changed file or symbol matches “{search.trim()}”.</p>
      )}
    </>
  );
}
