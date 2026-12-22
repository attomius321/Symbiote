// Git's search (V66f): a commit by its message, author or SHA. Enter and Shift+Enter step through
// the rows found; Escape clears the field.
import type { RefObject } from 'react';
import { tip } from '../ui/tip.js';
import { FindField } from '../ui/Nothing.js';
import { SpinIcon } from '../ui/icons.js';

export function FindBox({
  inputRef,
  query,
  matches,
  at,
  onQuery,
  onStep,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  /** The rows found; null while finding, or with no words. */
  matches: readonly number[] | null;
  /** Which match the cursor is on (0-based), or -1. */
  at: number;
  onQuery: (query: string) => void;
  onStep: (forward: boolean) => void;
}) {
  const count =
    query.trim() === '' ? null : matches === null ? (
      <span role="img" aria-label="Finding…">
        <SpinIcon />
      </span>
    ) : matches.length === 0 ? (
      'None'
    ) : at >= 0 ? (
      `${at + 1} of ${matches.length}`
    ) : (
      `${matches.length} found`
    );
  return (
    <FindField>
      <input
        ref={inputRef}
        type="search"
        className={count ? 'search-input git-find counted' : 'search-input git-find'}
        aria-label="Find a commit"
        aria-keyshortcuts="f"
        placeholder="Find a commit"
        spellCheck={false}
        value={query}
        {...tip('Find a commit\nBy its message, author or SHA', { keys: 'f', side: 'bottom' })}
        onChange={(event) => onQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            onStep(!event.shiftKey);
          } else if (event.key === 'Escape') {
            event.preventDefault();
            onQuery('');
            event.currentTarget.blur();
          }
        }}
      />
      {count && (
        <span className="git-find-count" role="status">
          {count}
        </span>
      )}
    </FindField>
  );
}
