import { useEffect, useState } from 'react';
import type { LibraryChange, LibraryState } from '@symbiote/core';
import { Help } from '../ui/Help.js';
import { FileIcon, FolderIcon } from '../ui/icons.js';
import { Nothing } from '../ui/Nothing.js';
import { commitMessage, libraryGitText, libraryName, librarySync } from './library.js';

const STATES: Record<LibraryChange['state'], string> = {
  new: 'New',
  changed: 'Changed',
  deleted: 'Deleted',
};

/**
 * The skill library's pane (SK1; V119): where it is, its git and its changes; Commit, Push and Pull
 * as Settings allow (decision 428): none of them when git is left to the person.
 */
export function LibraryPane({
  library,
  skills,
  busy,
  onCommit,
  onPush,
  onPull,
  onSettings,
}: {
  library: LibraryState;
  /** How many skills it holds. */
  skills: number;
  busy: boolean;
  onCommit: (message: string) => void;
  onPush: () => void;
  onPull: () => void;
  onSettings: () => void;
}) {
  const { git } = library;
  const changes = git?.changes ?? [];
  const suggested = commitMessage(changes);
  const [message, setMessage] = useState(suggested);
  const [typed, setTyped] = useState(false);
  // Other changes, another first message: until the person writes their own.
  useEffect(() => {
    if (!typed) setMessage(suggested);
  }, [suggested, typed]);
  const pushes = library.commits === 'push';
  const sync = git ? librarySync(git) : '';
  /** Symbiote commits here: Pull and Push, and with something to commit, its message and Commit. */
  const commits = git && library.commits !== 'none' ? git : null;
  const pulls = pushes && commits?.upstream !== undefined;
  const ahead = pushes && (commits?.ahead ?? 0) > 0;

  const settings = (kind: 'link' | 'button secondary') => (
    <button type="button" className={kind} onClick={onSettings}>
      Change in Settings
    </button>
  );
  if (!library.exists) {
    return (
      <section className="pane skills-pane skills-library" aria-label="Skill library">
        <Nothing
          icon={<FolderIcon />}
          title="The library’s folder is not there"
          action={settings('button secondary')}
        >
          <p>{library.folder}</p>
        </Nothing>
      </section>
    );
  }

  return (
    <section className="pane skills-pane skills-library" aria-label="Skill library">
      <h2>{libraryName(library)}</h2>
      <p className="skills-where">
        {!git && `${library.folder}. `}
        {libraryGitText(library)}
        {sync && ` ${sync}.`} {settings('link')}
      </p>
      {library.checkout && (
        <p className="skills-where">
          This is the checkout&apos;s own {library.checkout}: its skills are listed with the
          checkout&apos;s.
        </p>
      )}
      {!library.checkout && skills === 0 && (
        <p className="skills-where">
          No skills in it yet: a new skill can be made here, or ask Scribe for one.
        </p>
      )}
      {git && (
        <>
          <h3>Changes {changes.length > 0 && <span className="count">{changes.length}</span>}</h3>
          {changes.length > 0 ? (
            <ul className="changes-list" aria-label="Changes">
              {changes.map((change) => (
                <li key={change.path} className="changes-file">
                  <FileIcon />
                  <span className="changes-name">{change.path}</span>
                  <span className="skills-change">{STATES[change.state]}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing to commit.</p>
          )}
        </>
      )}
      {commits && changes.length > 0 && (
        <form
          id="library-commit"
          aria-label="Commit"
          onSubmit={(event) => {
            event.preventDefault();
            if (busy || message.trim() === '') return;
            onCommit(message.trim());
            setTyped(false);
          }}
        >
          <div className="skills-field">
            <span className="field-label">
              <label htmlFor="library-message">Message</label>
              <Help label="About the commit">
                Commits only the library&apos;s folder, on {commits.branch ?? 'no branch'}: anything
                else staged in that repository stays staged.
                {pushes && ' Then pushes to its upstream, else to origin.'}
              </Help>
            </span>
            <input
              id="library-message"
              value={message}
              autoComplete="off"
              onChange={(event) => {
                setMessage(event.target.value);
                setTyped(true);
              }}
            />
          </div>
        </form>
      )}
      {git && !commits && (
        <p className="library-git-note">
          Symbiote leaves this git to you: commit in <code>{git.root}</code>.{' '}
          <button type="button" className="link" onClick={onSettings}>
            Let Symbiote commit
          </button>
        </p>
      )}
      {commits && (pulls || ahead || changes.length > 0) && (
        <div className="skills-actions">
          {pulls && (
            <button type="button" className="button secondary" disabled={busy} onClick={onPull}>
              Pull
            </button>
          )}
          {ahead && (
            <button type="button" className="button secondary" disabled={busy} onClick={onPush}>
              Push
            </button>
          )}
          {changes.length > 0 && (
            <button
              type="submit"
              form="library-commit"
              className="button"
              disabled={busy || message.trim() === '' || !commits.branch}
            >
              {pushes ? 'Commit and Push' : 'Commit'}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
