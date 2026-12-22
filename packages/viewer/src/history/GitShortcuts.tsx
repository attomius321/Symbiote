// Git's keys in words (V29b's help behind a "?"; since V119 the ⋯ menu's Keyboard Shortcuts).
import { Fragment, useEffect, useRef } from 'react';
import { useDismiss } from '../ui/useDismiss.js';
import { useRimmed } from '../ui/useRimmed.js';

const KEYS: { title: string; keys: [keys: string[], does: string][] }[] = [
  {
    title: 'Commits',
    keys: [
      [['j', 'k'], 'The next and the previous commit'],
      [['f'], 'Find a commit'],
      [['c'], 'Check out what is at the commit'],
      [[']', 'd'], 'Hide or show the details'],
      [['/'], 'Filter the branches'],
    ],
  },
  {
    title: 'Comparing',
    keys: [
      [['x'], 'Pick the commit to compare; pick another, or one with its parent'],
      [['Enter'], 'Compare them'],
      [['Esc'], 'Stop comparing'],
    ],
  },
  {
    title: 'A file shown',
    keys: [
      [['j', 'k'], 'The next and the previous file'],
      [['o'], 'Open its changes in VS Code'],
      [['Esc'], 'Back to the commits'],
    ],
  },
];

/** The page's keys, and what a branch's row does with a double-click and a right-click. */
export function GitShortcuts({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDivElement | null>(null);
  const done = useRef<HTMLButtonElement>(null);
  const rimmed = useRimmed(box);
  useDismiss(box, true, onClose);
  useEffect(() => done.current?.focus(), []);
  return (
    <div className="dialog-backdrop">
      <div
        ref={rimmed}
        className="dialog over git-shortcuts"
        role="dialog"
        aria-modal="true"
        aria-labelledby="git-shortcuts-title"
      >
        <h2 id="git-shortcuts-title">Keyboard Shortcuts</h2>
        <div className="git-keys">
          {KEYS.map(({ title, keys }) => (
            <Fragment key={title}>
              <h3>{title}</h3>
              <dl>
                {keys.map(([names, does]) => (
                  <Fragment key={does}>
                    <dt>
                      {names.map((name) => (
                        <kbd key={name}>{name}</kbd>
                      ))}
                    </dt>
                    <dd>{does}</dd>
                  </Fragment>
                ))}
              </dl>
            </Fragment>
          ))}
        </div>
        <p className="dialog-note">
          A branch at the left: a double-click checks it out, a right-click has what else it does.
        </p>
        <div className="dialog-buttons">
          <button ref={done} type="button" className="button" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
