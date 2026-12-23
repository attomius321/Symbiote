// To Check's list, in the sidebar's place (V120): what waits for the person, file by file, a line
// each; then what older tests expect now, and the new tests.
import type { ReactNode } from 'react';
import { PageSidebar } from '../shell/PageSidebar.js';
import { CommentIcon, DoneIcon, WaitingIcon } from '../ui/icons.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';
import { byFile, linesOf, MANY_PLACES, type CheckAnswer } from './to-check.js';
import { PLACE_MARK } from './review.js';
import type { CheckReview } from './useCheckReview.js';

/** An item's answer: its sign, and its words for a screen reader. */
const SIGNS: Record<CheckAnswer | 'waits', [() => ReactNode, string]> = {
  waits: [WaitingIcon, 'to check'],
  right: [DoneIcon, 'right'],
  test: [CommentIcon, 'a test asked for'],
  said: [CommentIcon, 'your comment on it'],
};

export function CheckList({ check }: { check: CheckReview }) {
  const { result, items, answers, at, show } = check;
  if (!result) return null;
  const files = byFile(result.places);
  const row = (
    key: string,
    name: string,
    end: string | number,
    { words = name, code = false } = {},
  ) => {
    const [Sign, state] = SIGNS[answers.get(key) ?? 'waits'];
    return (
      <li key={key}>
        <button
          type="button"
          className="list-row check-row"
          aria-label={`${words}, ${state}`}
          {...(at === key ? { 'aria-current': 'step' as const } : {})}
          onClick={() => show(key)}
        >
          <Sign />
          <span className={`list-name${code ? ' mono' : ''}`}>{name}</span>
          <span className="list-end">{end}</span>
        </button>
      </li>
    );
  };
  /** Many places: a file's row, with how many wait in it; it opens the first of them. */
  const fileRow = ({ path, name, places }: (typeof files)[number]) => {
    const keys = places.map(({ id }) => `${PLACE_MARK}${id}`);
    const left = keys.filter((key) => !answers.has(key));
    const answer = keys.every((key) => answers.get(key) === 'right') ? 'right' : 'test';
    const [Sign] = SIGNS[left.length > 0 ? 'waits' : answer];
    return (
      <li key={path}>
        <button
          type="button"
          className="list-row check-row"
          aria-label={`${name}, ${left.length > 0 ? `${plural(left.length, 'place')} to check` : 'nothing left'}`}
          {...(at !== null && keys.includes(at) ? { 'aria-current': 'step' as const } : {})}
          {...tip(path, { code: true, side: 'right' })}
          onClick={() => show(left[0] ?? keys[0] ?? at ?? '')}
        >
          <Sign />
          <span className="list-name">{name}</span>
          <span className="list-end">{left.length || ''}</span>
        </button>
      </li>
    );
  };
  return (
    <PageSidebar label="To Check">
      {files.length > 0 && result.places.length > MANY_PLACES ? (
        <ul className="check-list" aria-label="Files with places to check">
          {files.map(fileRow)}
        </ul>
      ) : (
        files.map(({ path, name, places }) => (
          <section key={path} className="check-file">
            <h2 className="list-group" {...tip(path, { code: true, side: 'right' })}>
              {name}
            </h2>
            <ul className="check-list" aria-label={name}>
              {places.map((place) => {
                const lines = linesOf(place);
                const words = `${place.name ?? name}: ${place.gist}, line ${lines}`;
                // Of a whole file it says that no test runs it, in words.
                const face = { words, code: !place.file };
                return row(`${PLACE_MARK}${place.id}`, place.gist, lines, face);
              })}
            </ul>
          </section>
        ))
      )}
      {items.some((item) => item.kind !== 'place') && (
        <ul
          className={files.length > 0 ? 'check-list check-tests' : 'check-list'}
          aria-label="Tests"
        >
          {result.expectations.length > 0 &&
            row('older', 'Older tests, changed', result.expectations.length)}
          {result.tests.length > 0 && (
            <li>
              <button
                type="button"
                className="list-row check-row"
                {...(at === 'new' ? { 'aria-current': 'step' as const } : {})}
                onClick={() => show('new')}
              >
                {/* Nothing is asked of the person there: no sign, its room kept. */}
                <span className="icon" />
                <span className="list-name">New tests</span>
                <span className="list-end">{result.tests.length}</span>
              </button>
            </li>
          )}
        </ul>
      )}
    </PageSidebar>
  );
}
