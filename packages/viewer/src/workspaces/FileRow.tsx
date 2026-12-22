// A changed file's row, wherever a list of them stands (V29d, V43; V119): the inspector, Git, a review,
// a merge. Its style: `ui/lists.css`.
import type { ReactNode } from 'react';
import type { WorkspaceFileChange } from '@symbiote/core';
import { FileIcon, SpinIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import { fileEnd, splitPath } from './changes.js';

/** Lines added and removed, in their colours; a count of none muted. */
export function Lines({ added, removed }: { added: number; removed: number }) {
  return (
    <span className="changes-lines">
      <span className={added === 0 ? 'none' : 'changes-added'}>+{added}</span>{' '}
      <span className={removed === 0 ? 'none' : 'changes-removed'}>−{removed}</span>
    </span>
  );
}

/**
 * A file's row: its name, its folder, then `after` (a review's comments, V60) and its lines or a word
 * ("New"); a click does what `label` says. A workspace's opens its diff in VS Code; a review's Files
 * page shows it (`current` the one shown).
 */
export function FileRow<File extends WorkspaceFileChange>({
  file,
  label,
  hover,
  current,
  editing = false,
  sign,
  after,
  onOpen,
}: {
  file: File;
  label: string;
  hover: string;
  current?: boolean;
  /** Its agent edits it now (V89): the wheel in its icon's place. */
  editing?: boolean;
  /** A state in its icon's place: a review's file viewed. */
  sign?: ReactNode;
  after?: ReactNode;
  onOpen: (file: File) => void;
}) {
  const { name, folder } = splitPath(file.path);
  const end = fileEnd(file);
  return (
    <button
      type="button"
      className="changes-file"
      aria-label={label}
      {...(current ? { 'aria-current': true } : {})}
      {...tip(hover)}
      onClick={() => onOpen(file)}
    >
      {editing ? <SpinIcon /> : (sign ?? <FileIcon />)}
      <span className="changes-name">{name}</span>
      <span className="changes-folder">{folder}</span>
      {after}
      {'word' in end ? (
        <span className={end.tone ? `changes-lines changes-${end.tone}` : 'changes-lines'}>
          {end.word}
        </span>
      ) : (
        <Lines {...end} />
      )}
    </button>
  );
}
