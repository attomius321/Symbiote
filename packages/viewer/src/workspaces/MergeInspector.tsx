// A merge's inspector (V119): where it is in the queue or how it landed, what conflicted, the commits and
// files it brings, and what happens when it conflicts or its check fails.
import { Fragment, type ReactNode } from 'react';
import type { MergeEntry, WorkspaceChanges } from '@symbiote/core';
import { AlertIcon, WaitingIcon } from '../ui/icons.js';
import { Inspector, type InspectorState } from '../ui/Inspector.js';
import { Loading } from '../ui/Loading.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';
import { splitPath } from './changes.js';
import { ChangesSections } from './ChangesPanel.js';
import { FLAG_SIGNS } from './MergeConflicts.js';
import { ifItFails, type MergePageWords } from './merge-steps.js';
import type { ResolutionFile } from './merges.js';

/** A conflicting file: what its resolution did, or why it has none. */
function ConflictRow({ file, onOpen }: { file: ResolutionFile; onOpen: () => void }) {
  const { name, folder } = splitPath(file.path);
  const count = file.regions.length + file.asked.length;
  const signs: Record<ResolutionFile['tone'], () => ReactNode> = {
    ...FLAG_SIGNS,
    asked: WaitingIcon,
    none: AlertIcon,
  };
  const Sign = signs[file.tone];
  return (
    <button
      type="button"
      className={`conflict-row is-${file.tone}`}
      {...tip(file.path, { code: true })}
      onClick={onOpen}
    >
      <Sign />
      <span className="changes-name">{name}</span>
      <span className="changes-folder">{folder}</span>
      {count > 0 && <span className="changes-lines">{plural(count, 'region')}</span>}
      <span className="conflict-what">
        {file.resolving ? (
          <Loading inline>{file.why}</Loading>
        ) : (
          (file.why ?? file.flags.map((flag) => flag.text).join(', '))
        )}
      </span>
    </button>
  );
}

export function MergeInspector({
  state,
  entry,
  page,
  files,
  changes,
  send,
  held,
  elsewhere,
  onFile,
  onSaid,
}: {
  state: InspectorState;
  entry: MergeEntry;
  page: MergePageWords;
  files: readonly ResolutionFile[];
  /** Its workspace's branch, as read; undefined without a workspace. */
  changes: WorkspaceChanges | string | null | undefined;
  /** A failed check can be sent to its branch's agent. */
  send: boolean;
  /** What holds it in the queue (`heldBy`). */
  held: string | null;
  /** Another Symbiote merges it. */
  elsewhere: boolean;
  /** Shows a conflicting file. */
  onFile: (path: string) => void;
  onSaid: (words: string, error?: boolean) => void;
}) {
  const fails = ifItFails(entry, send);
  // Hive's own conflicts go back to its writer: no merger agent (decision 769).
  const conflicts = entry.by !== 'hive' && ['queued', 'merging'].includes(entry.state);
  return (
    <Inspector state={state} label="Inspector" className="merge-inspector" room={480}>
      <section className="inspector-section" aria-label={page.facts.title}>
        <h2 className="section-head">{page.facts.title}</h2>
        <dl className="fact-list">
          {page.facts.rows.map(({ name, value, about }) => (
            <Fragment key={name}>
              <dt>{name}</dt>
              <dd {...tip(about)}>{value}</dd>
            </Fragment>
          ))}
        </dl>
        {held && <p className="inspector-words">{held}</p>}
        {elsewhere && (
          <p className="inspector-words">Another Symbiote in this repository merges it.</p>
        )}
      </section>
      {files.length > 0 && (
        <section className="inspector-section" aria-label="Conflicts">
          <h2 className="section-head">
            Conflicts
            <span className="count">{files.length}</span>
          </h2>
          <ul className="changes-list" aria-label="Its files">
            {files.map((file) => (
              <li key={file.path}>
                <ConflictRow file={file} onOpen={() => onFile(file.path)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {changes !== undefined && (
        <ChangesSections
          branch={entry.branch}
          changes={changes}
          finished
          onPicked={() => {}}
          onSaid={onSaid}
        />
      )}
      {conflicts && (
        <section className="inspector-section" aria-label="If it conflicts">
          <h2 className="section-head">If it conflicts</h2>
          <p className="inspector-words muted">
            The merger agent answers each region, by <code>symbiote/merge.md</code>. You review what
            it wrote before {entry.into} moves.
          </p>
        </section>
      )}
      {fails && (
        <section className="inspector-section" aria-label="If the check fails">
          <h2 className="section-head">If the check fails</h2>
          <p className="inspector-words muted">{fails}</p>
        </section>
      )}
    </Inspector>
  );
}
