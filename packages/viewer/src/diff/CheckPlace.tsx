// One place no test holds (V120, decision 1304): its code with what Symbiote broke marked in it, what
// was broken and how many tests ran on it. The person's answer goes under it (`CheckAnswers`).
import { useMemo, type CSSProperties, type ReactNode } from 'react';
import type { CheckPlace, ReviewFile, ToCheckResult } from '@symbiote/core';
import { CodeText, useTokens } from '../ui/CodeText.js';
import { Loading } from '../ui/Loading.js';
import type { Anchor } from './comments.js';
import { LineNumber } from './DetailPanel.js';
import { hangOf, type DiffRow } from './detail.js';
import { foldRows, rowKey } from './file-diff.js';
import { rowOpen, type OpenTarget } from './open.js';
import { firstBroken, heading, itemPlace, marksOn, rowsRound } from './to-check.js';
import { useFileDiff } from './useFileDiff.js';

/** The most rows of a file nobody tests: the whole of it is on Files. */
const MOST_ROWS = 60;

/** Shows a line of the change on Files. */
export type ShowLine = (at: Pick<Anchor, 'side' | 'path' | 'line'>) => void;

/** What a place's code is read with. */
export interface CodeReading {
  /** The commit reviewed. */
  head: string;
  files: readonly ReviewFile[];
  /** `./api/file` gives its diff. */
  served: boolean;
  /** Opens a line in VS Code; absent where the server opens none. */
  open: ((target: OpenTarget | null) => void) | undefined;
  onShow: ShowLine;
}

export function PlaceView({
  place,
  result,
  position,
  reading,
  children,
}: {
  place: CheckPlace;
  result: ToCheckResult;
  /** "2 of 5" in its file, where the list names files. */
  position: string | null;
  reading: CodeReading;
  /** The person's answer. */
  children: ReactNode;
}) {
  const { name, where } = itemPlace(place);
  const { onShow } = reading;
  // Where no test runs any of it, how it was broken says no more.
  const tries = place.tries.some((t) => t.tests > 0) ? place.tries : [];
  return (
    <>
      <header className="check-place">
        <h2 className="mono">{name}</h2>
        <span>{position === null ? where : `${where}, ${position}`}</span>
        <button
          type="button"
          className="link"
          onClick={() => onShow({ side: 'head', path: place.path, line: firstBroken(place) })}
        >
          Show in Files
        </button>
      </header>
      <PlaceCode place={place} reading={reading} />
      <div className="check-read">
        <h3>{heading(place, result)}</h3>
        {tries.length > 0 && (
          <table className="check-tries">
            <thead>
              <tr>
                <th>What it broke</th>
                <th>Tests that ran</th>
              </tr>
            </thead>
            <tbody>
              {tries.map(({ code, said, tests }) => (
                <tr key={`${code} ${said}`}>
                  <td>
                    <code>{code}</code> {said}
                  </td>
                  <td>{tests === 0 ? 'none' : tests.toLocaleString('en-US')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {place.asked && (
          <p className="check-reason">
            {place.reason ? (
              <>
                <b>The agent:</b> {place.reason}
              </>
            ) : (
              'The agent was asked for a test here, and did not say why not.'
            )}
          </p>
        )}
        {children}
      </div>
    </>
  );
}

/** Its rows of the file's diff, as on Files, what Symbiote broke marked in them. */
function PlaceCode({ place, reading }: { place: CheckPlace; reading: CodeReading }) {
  const { path, around, from, to } = place;
  const { head, files, served, open, onShow } = reading;
  const state = useFileDiff(head, path, served);
  const rows = state.status === 'ready' && state.diff.kind === 'rows' ? state.diff.rows : NO_ROWS;
  const tokens = useTokens(rows, path);
  const marks = useMemo(() => marksOn([place], path), [place, path]);
  // A place shows all of its lines; a whole file, its changes.
  const drawn = useMemo(() => {
    const near = rowsRound(rows, around);
    const all = foldRows(near, new Set(), place.file ? undefined : near.length);
    return { rows: all.slice(0, MOST_ROWS), more: all.length > MOST_ROWS };
  }, [rows, around, place.file]);
  const file = files.find((f) => f.path === path) ?? { path, status: 'modified' as const };
  const digits = Math.max(3, String(around[1]).length);
  const label = `${path}, ${from === to ? `line ${from}` : `lines ${from} to ${to}`}`;
  if (state.status === 'loading')
    return (
      <div className="check-code">
        <Loading>Reading its code…</Loading>
      </div>
    );
  if (drawn.rows.length === 0)
    return (
      <div className="check-code">
        <p>
          {state.status === 'failed' ? state.error : 'Its lines are not in the diff.'} It is {label}
          .
        </p>
      </div>
    );
  const onOpen = open && ((row: DiffRow, side?: 'base' | 'head') => open(rowOpen(file, row, side)));
  return (
    <div
      className="code file-code check-rows"
      role="table"
      aria-label={label}
      style={{ '--digits': digits } as CSSProperties}
    >
      {drawn.rows.map((fold) => {
        if (fold.kind === 'gap')
          return <div key={`gap-${fold.start}`} className="check-gap" aria-hidden="true" />;
        const { row } = fold;
        const hang = hangOf(row.text);
        return (
          <div
            key={fold.index}
            className={`row row-${row.type}`}
            role="row"
            data-key={rowKey(row)}
            {...(hang ? { style: { '--hang': `${hang}ch` } as CSSProperties } : {})}
          >
            <LineNumber row={row} side="base" onOpen={onOpen} />
            <LineNumber row={row} side="head" onOpen={onOpen} />
            <span className="mark">
              {row.type === 'add' ? '+' : row.type === 'del' ? '−' : ' '}
            </span>
            <CodeText
              text={row.text}
              tokens={tokens?.get(row)}
              marks={row.head === undefined ? undefined : marks.get(row.head)}
            />
          </div>
        );
      })}
      {drawn.more && (
        <button
          type="button"
          className="more"
          onClick={() => onShow({ side: 'head', path, line: from })}
        >
          Show the rest in Files
        </button>
      )}
    </div>
  );
}

const NO_ROWS: readonly DiffRow[] = [];
